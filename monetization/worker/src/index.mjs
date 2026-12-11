import { acceptPaidActivation } from "./stripe-webhook.mjs";

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") {
      return json({ service: "godworld-paid-activation", mode: env.STRIPE_MODE ?? "unconfigured" });
    }
    if (request.method === "GET" && url.pathname.startsWith("/v1/activations/")) {
      if (!env.DB) return json({ error: "activation_store_unavailable" }, 503);
      let businessId;
      try { businessId = decodeURIComponent(url.pathname.slice("/v1/activations/".length)); }
      catch { return json({ error: "invalid_business_id" }, 400); }
      if (!businessId || businessId.length > 128 || businessId.includes("/")) {
        return json({ error: "invalid_business_id" }, 400);
      }
      const activation = await env.DB.prepare(`SELECT business_id, activation_plan, activated_at
        FROM business_activations WHERE business_id = ? ORDER BY activated_at DESC LIMIT 1`)
        .bind(businessId).first();
      return json({ business_id: businessId, activated: Boolean(activation), activation: activation ?? null });
    }
    if (request.method !== "POST" || url.pathname !== "/webhooks/stripe") {
      return json({ error: "not_found" }, 404);
    }
    try {
      return json(await acceptPaidActivation(request, env));
    } catch (error) {
      const message = error instanceof Error ? error.message : "invalid_webhook";
      const status = /signature|timestamp|live-mode|paid|amount|currency|metadata|event|checkout/i.test(message) ? 400 : 503;
      return json({ error: message }, status);
    }
  }
};
