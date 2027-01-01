const encoder = new TextEncoder();

function constantTimeEqual(left, right) {
  if (left.length !== right.length) return false;
  let mismatch = 0;
  for (let i = 0; i < left.length; i += 1) mismatch |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return mismatch === 0;
}

function parseStripeSignature(header) {
  const values = new Map();
  for (const part of header.split(",")) {
    const [key, value] = part.split("=", 2);
    if (!values.has(key)) values.set(key, []);
    values.get(key).push(value);
  }
  return { timestamp: values.get("t")?.[0], signatures: values.get("v1") ?? [] };
}

async function sign(secret, value) {
  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value)));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function verifyStripeSignature(rawBody, header, secret, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (!header || !secret) throw new Error("Stripe webhook signature is not configured");
  const { timestamp, signatures } = parseStripeSignature(header);
  const parsedTimestamp = Number(timestamp);
  if (!Number.isSafeInteger(parsedTimestamp) || Math.abs(nowSeconds - parsedTimestamp) > 300) {
    throw new Error("Stripe webhook timestamp is invalid or expired");
  }
  const expected = await sign(secret, `${timestamp}.${rawBody}`);
  if (!signatures.some((candidate) => constantTimeEqual(candidate, expected))) {
    throw new Error("Stripe webhook signature verification failed");
  }
  return true;
}

export async function acceptPaidActivation(request, env, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (env.STRIPE_MODE !== "test") throw new Error("Paid activation worker is locked to Stripe test mode");
  if (!env.DB || !env.STRIPE_WEBHOOK_SECRET || !env.GODWORLD_ACTIVATION_PRICE_CENTS) {
    throw new Error("Paid activation worker is not configured");
  }
  const expectedAmount = Number(env.GODWORLD_ACTIVATION_PRICE_CENTS);
  if (!Number.isSafeInteger(expectedAmount) || expectedAmount !== 10000) {
    throw new Error("Configured activation amount does not match the established $100 price");
  }

  const rawBody = await request.text();
  await verifyStripeSignature(rawBody, request.headers.get("stripe-signature"),
    env.STRIPE_WEBHOOK_SECRET, nowSeconds);
  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    throw new Error("Stripe webhook event JSON is invalid");
  }
  if (event.livemode !== false) throw new Error("Live-mode Stripe events are rejected by this test worker");
  if (!["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(event.type)) return { accepted: true, ignored: true };
  const session = event.data?.object;
  if (!session || session.object !== "checkout.session" || typeof session.id !== "string" || !session.id) {
    throw new Error("Stripe event does not contain a valid Checkout Session");
  }
  if (session.payment_status !== "paid") return { accepted: true, ignored: true, pending: true };
  if (typeof event.id !== "string" || !event.id ||
      typeof env.GODWORLD_ACTIVATION_PAYMENT_LINK_ID !== "string" || !env.GODWORLD_ACTIVATION_PAYMENT_LINK_ID) {
    throw new Error("Stripe event ID or configured activation Payment Link ID is missing");
  }
  if (session.payment_link !== env.GODWORLD_ACTIVATION_PAYMENT_LINK_ID) {
    throw new Error("Checkout Session did not originate from the configured activation Payment Link");
  }
  if (session.currency !== "usd" || session.amount_total !== expectedAmount) {
    throw new Error("Paid amount or currency does not match the configured activation price");
  }
  const businessId = session.metadata?.business_id;
  const activationPlan = session.metadata?.activation_plan;
  if (typeof businessId !== "string" || !businessId.trim() ||
      typeof activationPlan !== "string" || !activationPlan.trim()) {
    throw new Error("Checkout session is missing activation metadata");
  }

  const results = await env.DB.batch([
    env.DB.prepare(`INSERT OR IGNORE INTO stripe_webhook_events
      (stripe_event_id, event_type, checkout_session_id, livemode, amount_total, currency, received_at)
      VALUES (?, ?, ?, 0, ?, 'usd', ?)`)
      .bind(event.id, event.type, session.id, session.amount_total, nowSeconds),
    env.DB.prepare(`INSERT OR IGNORE INTO business_activations
      (business_id, checkout_session_id, stripe_event_id, activation_plan, amount_paid_cents, currency, activated_at)
      SELECT ?, ?, ?, ?, ?, 'usd', ?
      WHERE changes() = 1`)
      .bind(businessId, session.id, event.id, activationPlan, session.amount_total, nowSeconds)
  ]);
  const activation = await env.DB.prepare(`SELECT business_id, checkout_session_id, activation_plan,
    amount_paid_cents, currency, activated_at FROM business_activations WHERE checkout_session_id = ?`)
    .bind(session.id).first();
  if (!activation) throw new Error("Activation ledger write was not committed");
  return { accepted: true, duplicate: results[0]?.meta?.changes === 0, activation };
}