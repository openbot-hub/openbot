CREATE INDEX IF NOT EXISTS billing_subscriptions_lapsed
  ON billing_subscriptions(current_period_end, updated_at)
  WHERE status IN ('active', 'trialing', 'past_due', 'unpaid', 'paused');
CREATE INDEX IF NOT EXISTS licenses_lapsed
  ON licenses(current_period_end, updated_at)
  WHERE status IN ('active', 'trialing', 'past_due', 'unpaid', 'paused');
