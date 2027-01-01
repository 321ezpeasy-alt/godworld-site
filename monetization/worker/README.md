# godworld.org paid activation worker

This is a fresh Cloudflare Worker implementation for paid storefront activation. It is deliberately isolated from the existing static storefronts and does not deploy or charge customers.

## Safety boundary

- The worker accepts only Stripe test-mode webhook events.
- `STRIPE_MODE` must equal `test`; live-mode events are rejected.
- No checkout session creation, live payment, refund, or production deployment is performed by this worker.
- The activation price is supplied through `GODWORLD_ACTIVATION_PRICE_CENTS` and must match the completed Checkout Session exactly. Do not change the established commercial price by changing this configuration.
- `STRIPE_WEBHOOK_SECRET` is a Cloudflare secret, never a committed value.
- Each Stripe event and Checkout Session is recorded idempotently in D1. Storefronts can query `GET /v1/activations/{business_id}` for a minimal activation status response; it does not expose payment method or customer data.

## Cloudflare bindings

Configure a Cloudflare D1 database binding named `DB` and apply `migrations/0001_paid_activation.sql`. Configure Worker variables `STRIPE_MODE=test`, `GODWORLD_ACTIVATION_PRICE_CENTS`, and `GODWORLD_ACTIVATION_PAYMENT_LINK_ID` using the test-mode Payment Link created from the approved activation product/price; add `STRIPE_WEBHOOK_SECRET` as a secret. Do not use a live signing secret with this test worker.

## End-to-end test boundary

Before enabling a test webhook, connect a Stripe test-mode account and create a test Checkout Session using the already-approved product and price. Verify a signed `checkout.session.completed` event, duplicate delivery, amount mismatch, unsigned payload, and live-mode rejection. A successful activation is recorded only after Stripe signature verification and paid-session validation.

## Deployment

Production monetization deployments must target Cloudflare. This branch contains no production deployment workflow. Provisioning D1, configuring secrets, connecting a Stripe test account, and deployment require separate authorization and are intentionally not performed here.
