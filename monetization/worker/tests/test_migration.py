import sqlite3
import unittest
from pathlib import Path


MIGRATION = Path(__file__).resolve().parents[1] / "migrations" / "0001_paid_activation.sql"


class PaidActivationMigrationTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.execute("PRAGMA foreign_keys = ON")
        self.db.executescript(MIGRATION.read_text(encoding="utf-8"))

    def tearDown(self):
        self.db.close()

    def record_event(self, event_id, session_id):
        self.db.execute(
            """INSERT OR IGNORE INTO stripe_webhook_events
               (stripe_event_id, event_type, checkout_session_id, livemode,
                amount_total, currency, received_at)
               VALUES (?, 'checkout.session.completed', ?, 0, 10000, 'usd', 1800000000)""",
            (event_id, session_id),
        )
        self.db.execute(
            """INSERT OR IGNORE INTO business_activations
               (business_id, checkout_session_id, stripe_event_id, activation_plan,
                amount_paid_cents, currency, activated_at)
               SELECT 'business-001', ?, ?, 'interactive-avatar', 10000, 'usd', 1800000000
               WHERE changes() = 1""",
            (session_id, event_id),
        )
        self.db.commit()

    def test_migration_creates_expected_tables_and_index(self):
        names = {
            row[0] for row in self.db.execute(
                "SELECT name FROM sqlite_master WHERE type IN ('table', 'index')"
            )
        }
        self.assertIn("stripe_webhook_events", names)
        self.assertIn("business_activations", names)
        self.assertIn("business_activations_business_idx", names)

    def test_duplicate_event_delivery_is_idempotent(self):
        self.record_event("evt_1", "cs_1")
        self.record_event("evt_1", "cs_1")
        self.assertEqual(
            self.db.execute("SELECT COUNT(*) FROM stripe_webhook_events").fetchone()[0], 1
        )
        self.assertEqual(
            self.db.execute("SELECT COUNT(*) FROM business_activations").fetchone()[0], 1
        )

    def test_duplicate_checkout_session_cannot_create_second_activation(self):
        self.record_event("evt_1", "cs_1")
        self.record_event("evt_2", "cs_1")
        self.assertEqual(
            self.db.execute("SELECT COUNT(*) FROM stripe_webhook_events").fetchone()[0], 1
        )
        self.assertEqual(
            self.db.execute("SELECT COUNT(*) FROM business_activations").fetchone()[0], 1
        )

    def test_ledger_enforces_test_mode_amount_currency_and_foreign_key(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
                """INSERT INTO stripe_webhook_events
                   VALUES ('evt_live', 'checkout.session.completed', 'cs_live',
                           1, 10000, 'usd', 1800000000)"""
            )
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
                """INSERT INTO stripe_webhook_events
                   VALUES ('evt_bad_amount', 'checkout.session.completed', 'cs_bad',
                           0, 0, 'usd', 1800000000)"""
            )
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
                """INSERT INTO stripe_webhook_events
                   VALUES ('evt_bad_currency', 'checkout.session.completed', 'cs_eur',
                           0, 10000, 'eur', 1800000000)"""
            )
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
                """INSERT INTO business_activations
                   (business_id, checkout_session_id, stripe_event_id, activation_plan,
                    amount_paid_cents, currency, activated_at)
                   VALUES ('business-001', 'cs_orphan', 'evt_missing',
                           'interactive-avatar', 10000, 'usd', 1800000000)"""
            )


if __name__ == "__main__":
    unittest.main()
