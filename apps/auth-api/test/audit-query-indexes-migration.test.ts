import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

const AUTH_API_DIR = resolve(import.meta.dirname, "..");

function applyMigrations(database: DatabaseSync, folder: string, stopBefore?: string) {
  const dir = join(AUTH_API_DIR, folder);
  const files = readdirSync(dir)
    .filter((file) => file.endsWith(".sql"))
    .sort();
  for (const file of files) {
    if (stopBefore && file === stopBefore) break;
    database.exec(readFileSync(join(dir, file), "utf8"));
  }
}

function planDetails(database: DatabaseSync, sql: string, binds: readonly (string | number)[]): string[] {
  return database
    .prepare(`EXPLAIN QUERY PLAN ${sql}`)
    .all(...binds)
    .map((row) => String(row.detail));
}

describe("audit query index migrations", () => {
  it("indexes 5-minute cron scans on site_reports, billing_subscriptions, and licenses in main D1 while preserving rows", () => {
    const database = new DatabaseSync(":memory:");
    applyMigrations(database, "migrations", "0123_audit_query_indexes.sql");
    const now = Date.UTC(2026, 11, 20, 12, 0, 0);
    database
      .prepare(
        "INSERT INTO users(id, identity_key, email, name, created_at, updated_at) VALUES ('u1', 'email:u1@t.test', 'u1@t.test', 'U1', 1, 1)",
      )
      .run();
    database
      .prepare(
        "INSERT INTO site_reports(id, hostname, reason, source_ip_hash, status, created_at) VALUES ('r1', 'a.openbot.test', 'spam', 'h1', 'open', ?)",
      )
      .run(now - 10_000);
    database
      .prepare(
        `INSERT INTO billing_subscriptions(
           stripe_subscription_id, user_id, stripe_customer_id, plan, interval, currency, amount, status, current_period_end, updated_at
         ) VALUES ('sub_1', 'u1', 'cus_1', 'starter', 'month', 'eur', 500, 'active', ?, ?)`,
      )
      .run(now - 10_000, now - 10_000);
    database
      .prepare(
        `INSERT INTO licenses(
           stripe_subscription_id, user_id, stripe_customer_id, users, currency, status, current_period_end, updated_at
         ) VALUES ('lic_1', 'u1', 'cus_1', 3, 'eur', 'active', ?, ?)`,
      )
      .run(now - 10_000, now - 10_000);

    const reportsSql = "DELETE FROM site_reports WHERE created_at < ?";
    const subsSql =
      "SELECT stripe_subscription_id FROM billing_subscriptions WHERE status IN ('active', 'trialing', 'past_due', 'unpaid', 'paused') AND current_period_end < ? AND updated_at < ? ORDER BY updated_at LIMIT 20";
    const licensesSql =
      "SELECT stripe_subscription_id FROM licenses WHERE status IN ('active', 'trialing', 'past_due', 'unpaid', 'paused') AND current_period_end < ? AND updated_at < ? ORDER BY updated_at LIMIT 20";

    expect(planDetails(database, reportsSql, [now])).toEqual(["SCAN site_reports"]);
    expect(planDetails(database, subsSql, [now, now])).toContain("SCAN billing_subscriptions");
    expect(planDetails(database, licensesSql, [now, now])).toContain("SCAN licenses");

    const migrationSql = readFileSync(join(AUTH_API_DIR, "migrations", "0123_audit_query_indexes.sql"), "utf8");
    database.exec(migrationSql);
    database.exec(migrationSql);

    expect(planDetails(database, reportsSql, [now]).join("; ")).toContain(
      "USING COVERING INDEX site_reports_created_at",
    );
    expect(planDetails(database, subsSql, [now, now]).join("; ")).toContain("USING INDEX billing_subscriptions_lapsed");
    expect(planDetails(database, subsSql, [now, now]).join("; ")).not.toContain("TEMP B-TREE");
    expect(planDetails(database, licensesSql, [now, now]).join("; ")).toContain("USING INDEX licenses_lapsed");
    expect(planDetails(database, licensesSql, [now, now]).join("; ")).not.toContain("TEMP B-TREE");

    expect(database.prepare("SELECT COUNT(*) AS count FROM site_reports").get()?.count).toBe(1);
    expect(database.prepare("SELECT COUNT(*) AS count FROM billing_subscriptions").get()?.count).toBe(1);
    expect(database.prepare("SELECT COUNT(*) AS count FROM licenses").get()?.count).toBe(1);
    database.close();
  });

  it("indexes site_reports cleanup in migrations-apps while preserving rows", () => {
    const database = new DatabaseSync(":memory:");
    applyMigrations(database, "migrations-apps", "0006_audit_query_indexes.sql");
    const now = Date.UTC(2026, 11, 20, 12, 0, 0);
    database
      .prepare(
        "INSERT INTO site_reports(id, hostname, reason, source_ip_hash, status, created_at) VALUES ('r1', 'a.openbot.test', 'spam', 'h1', 'open', ?)",
      )
      .run(now - 10_000);

    const reportsSql = "DELETE FROM site_reports WHERE created_at < ?";
    expect(planDetails(database, reportsSql, [now])).toEqual(["SCAN site_reports"]);

    const migrationSql = readFileSync(join(AUTH_API_DIR, "migrations-apps", "0006_audit_query_indexes.sql"), "utf8");
    database.exec(migrationSql);
    database.exec(migrationSql);

    expect(planDetails(database, reportsSql, [now]).join("; ")).toContain(
      "USING COVERING INDEX site_reports_created_at",
    );
    expect(database.prepare("SELECT COUNT(*) AS count FROM site_reports").get()?.count).toBe(1);
    database.close();
  });
});
