const COMMAND_KEYS = new Set([
  "function", "version", "intent_id", "project_id", "executor", "action",
  "offer_id", "customer_reference", "currency", "allocation_profile", "authorization"
]);

/** Validate a normalized command and return a stable, immutable copy. */
export function validatePromptToRevenueCommand(command) {
  if (!command || typeof command !== "object" || Array.isArray(command)) {
    throw new TypeError("Command must be an object");
  }
  for (const key of Object.keys(command)) {
    if (!COMMAND_KEYS.has(key)) throw new TypeError("Unsupported command field: " + key);
  }

  for (const key of ["intent_id", "offer_id", "customer_reference"]) {
    if (typeof command[key] !== "string" || command[key].trim() === "" || command[key].length > 128) {
      throw new TypeError(key + " is required");
    }
  }

  if (command.function !== "prompt_to_revenue" ||
      command.version !== "1.0.0" ||
      command.project_id !== "godworld.org" ||
      command.executor !== "SIOS" ||
      command.action !== "create_checkout" ||
      command.currency !== "usd") {
    throw new TypeError("Unsupported Prompt-to-Revenue command identity or action");
  }

  if (command.allocation_profile !== undefined &&
      (typeof command.allocation_profile !== "string" || command.allocation_profile.trim() === "" || command.allocation_profile.length > 128)) {
    throw new TypeError("allocation_profile must be a non-empty configured profile reference");
  }

  const auth = command.authorization;
  if (!auth || typeof auth !== "object" || Array.isArray(auth) ||
      Object.keys(auth).length !== 2 ||
      auth.checkout_creation !== true ||
      auth.fund_transfer !== false) {
    throw new TypeError("Checkout creation must be explicitly authorized; fund transfer must remain unauthorized");
  }

  return Object.freeze({
    function: "prompt_to_revenue",
    version: "1.0.0",
    intent_id: command.intent_id,
    project_id: "godworld.org",
    executor: "SIOS",
    action: "create_checkout",
    offer_id: command.offer_id,
    customer_reference: command.customer_reference,
    currency: "usd",
    ...(command.allocation_profile === undefined ? {} : { allocation_profile: command.allocation_profile }),
    authorization: Object.freeze({ checkout_creation: true, fund_transfer: false })
  });
}

/**
 * Deterministic integer-cent allocation using largest remainders.
 * Weights must total 10,000 basis points. Remainder ties preserve profile order.
 * This calculation never initiates transfers.
 */
export function calculateAllocations(amountCents, allocations) {
  if (!Number.isSafeInteger(amountCents) || amountCents < 0) {
    throw new TypeError("amountCents must be a non-negative safe integer");
  }
  if (!Array.isArray(allocations) || allocations.length === 0) {
    throw new TypeError("At least one allocation bucket is required");
  }

  const seen = new Set();
  let totalWeight = 0;
  const rows = allocations.map((item, index) => {
    if (!item || typeof item.bucket !== "string" || item.bucket.trim() === "" ||
        !Number.isInteger(item.weight_bps) || item.weight_bps < 0 || item.weight_bps > 10000) {
      throw new TypeError("Each allocation requires a bucket and integer weight_bps from 0 to 10000");
    }
    if (seen.has(item.bucket)) throw new TypeError("Allocation bucket names must be unique");
    seen.add(item.bucket);
    totalWeight += item.weight_bps;
    const numerator = BigInt(amountCents) * BigInt(item.weight_bps);
    return {
      bucket: item.bucket,
      cents: Number(numerator / 10000n),
      remainder: numerator % 10000n,
      index
    };
  });

  if (totalWeight !== 10000) throw new TypeError("Allocation weights must total exactly 10000 basis points");

  const remaining = amountCents - rows.reduce((sum, row) => sum + row.cents, 0);
  const ranked = [...rows].sort((a, b) =>
    a.remainder === b.remainder ? a.index - b.index : (a.remainder > b.remainder ? -1 : 1)
  );
  for (let i = 0; i < remaining; i += 1) ranked[i].cents += 1;

  return Object.freeze(rows.map(({ bucket, cents }) => Object.freeze({ bucket, cents })));
}
