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
