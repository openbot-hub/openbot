CREATE INDEX IF NOT EXISTS site_reports_created_at
  ON site_reports(created_at);
CREATE INDEX IF NOT EXISTS billing_subscriptions_lapsed
  ON billing_subscriptions(updated_at, current_period_end)
  WHERE status IN ('active', 'trialing', 'past_due', 'unpaid', 'paused');
CREATE INDEX IF NOT EXISTS licenses_lapsed
  ON licenses(updated_at, current_period_end)
  WHERE status IN ('active', 'trialing', 'past_due', 'unpaid', 'paused');
