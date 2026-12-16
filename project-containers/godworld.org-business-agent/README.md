# godworld.org Business Agent — Prompt-to-Revenue

This is the godworld.org business-agent integration boundary. It is not a new project container, Stripe product, subscription, or pricing decision. The personal-avatar/business-avatar comparison is a relative capability/value analogy only; it must not be encoded as a literal entitlement or pricing rule here.

## Responsibility split

- **godworld.org** owns the storefront, business-agent experience, business identity, customer-facing consent, and entitlement decision.
- **SIOS** owns deterministic intent-to-command translation, validation, ordered execution, idempotency coordination, and completion reporting.
- **Stripe** handles configured checkout and payment processing. Resolve approved offer references server-side to an existing, verified Stripe Price ID; never accept an arbitrary model-generated amount or price ID.
- **Verified webhook ingress** validates Stripe signatures before domain processing. A browser redirect is not proof of payment.
- **Revenue ledger** records verified payment events idempotently. Payment confirmation, payout availability, payout completion, and allocation/transfer are distinct states.
- **Allocation profiles** are business-configured. No allocation percentages or destination accounts are imposed on every business.

## Prompt-to-Revenue flow

1. Interpret the user's natural-language request.
2. Normalize it into the versioned command schema in schemas/prompt-to-revenue-command.schema.json.
3. Validate the command, business authorization, offer reference, and operation scope.
4. Resolve the offer reference server-side and create checkout with a stable idempotency key.
5. Accept payment as verified only after signature-verified webhook processing, then validate the internal event envelope in schemas/verified-payment-event.schema.json. Enforce a durable unique constraint on the Stripe source event ID before ledger credit.
6. Record the event in a durable, idempotent revenue ledger.
7. Apply the business's configured allocation profile to eligible, verified amounts only.
8. Reconcile payment, balance, payout, and allocation states separately.
9. Report completion only for steps independently confirmed.

## Safety and execution rules

- Checkout creation authorization does not authorize transfers or payouts. fund_transfer remains false unless a separate, explicit authorization flow is implemented and approved.
- Do not infer Stripe payout destinations from a linked bank-data provider. A linked account is not a transfer authorization.
- Retry with the same operation/idempotency identity. Never duplicate a checkout, ledger credit, or allocation because a request was retried.
- Persist pending/unavailable states and resume on verified external events. Do not change the user's intent or block unrelated work.
- No mock payment confirmations, mock ledger credits, simulated payouts, or mock adapters in a production path.
- No credentials, webhook secrets, customer personal data, or live financial records in fixtures.
- Do not create a Stripe product or price as part of this contract. An existing configured offer must be independently resolved and verified before use.
- A successful contract test proves only the local domain contract, not a live Stripe integration or production deployment.

## Implementation boundary

The pure domain functions in src/domain.mjs validate normalized commands and calculate integer-cent allocations with safe integer arithmetic. They do not call Stripe, persist records, verify webhook signatures, move money, access credentials, or deploy code. Those integrations require separately reviewed production adapters and independent verification.
