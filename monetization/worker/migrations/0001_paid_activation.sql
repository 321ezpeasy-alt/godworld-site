PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS stripe_webhook_events (
  stripe_event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  checkout_session_id TEXT NOT NULL UNIQUE,
  livemode INTEGER NOT NULL CHECK (livemode = 0),
  amount_total INTEGER NOT NULL CHECK (amount_total > 0),
  currency TEXT NOT NULL CHECK (currency = 'usd'),
  received_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS business_activations (
  activation_id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id TEXT NOT NULL,
  checkout_session_id TEXT NOT NULL UNIQUE,
  stripe_event_id TEXT NOT NULL UNIQUE REFERENCES stripe_webhook_events(stripe_event_id),
  activation_plan TEXT NOT NULL,
  amount_paid_cents INTEGER NOT NULL CHECK (amount_paid_cents > 0),
  currency TEXT NOT NULL CHECK (currency = 'usd'),
  activated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS business_activations_business_idx
  ON business_activations(business_id);
