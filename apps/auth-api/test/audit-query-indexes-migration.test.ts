import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";

const AUTH_API_DIR = resolve(import.meta.dirname, "..");
const databases: DatabaseSync[] = [];

afterEach(() => {
  for (const database of databases.splice(0)) database.close();
});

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
  it("indexes lapsed billing_subscriptions and licenses scans by current_period_end first while preserving rows", () => {
    const database = new DatabaseSync(":memory:");
    databases.push(database);
    applyMigrations(database, "migrations", "0123_audit_query_indexes.sql");
    const now = Date.UTC(2026, 11, 20, 12, 0, 0);
    database
      .prepare(
        "INSERT INTO users(id, identity_key, email, name, created_at, updated_at) VALUES ('u1', 'email:u1@t.test', 'u1@t.test', 'U1', 1, 1)",
      )
      .run();
    const insertSub = database.prepare(
      `INSERT INTO billing_subscriptions(
         stripe_subscription_id, user_id, stripe_customer_id, plan, interval, currency, amount, status, current_period_end, updated_at
       ) VALUES (?, 'u1', 'cus_1', 'starter', 'month', 'eur', 500, ?, ?, ?)`,
    );
    const insertLicense = database.prepare(
      `INSERT INTO licenses(
         stripe_subscription_id, user_id, stripe_customer_id, users, currency, status, current_period_end, updated_at
       ) VALUES (?, 'u1', 'cus_1', 3, 'eur', ?, ?, ?)`,
    );
    for (let index = 0; index < 50; index += 1) {
      insertSub.run(`sub_open_${index}`, "active", now + 86_400_000, now - 10_000 - index);
      insertLicense.run(`lic_open_${index}`, "active", now + 86_400_000, now - 10_000 - index);
    }
    insertSub.run("sub_lapsed_newer", "active", now - 5_000, now - 5_000);
    insertSub.run("sub_lapsed_older", "past_due", now - 2_000, now - 20_000);
    insertSub.run("sub_canceled", "canceled", now - 10_000, now - 10_000);
    insertLicense.run("lic_lapsed_newer", "active", now - 5_000, now - 5_000);
    insertLicense.run("lic_lapsed_older", "past_due", now - 2_000, now - 20_000);
    insertLicense.run("lic_canceled", "canceled", now - 10_000, now - 10_000);

    const subsSql =
      "SELECT stripe_subscription_id FROM billing_subscriptions WHERE status IN ('active', 'trialing', 'past_due', 'unpaid', 'paused') AND current_period_end < ? AND updated_at < ? ORDER BY updated_at LIMIT 20";
    const licensesSql =
      "SELECT stripe_subscription_id FROM licenses WHERE status IN ('active', 'trialing', 'past_due', 'unpaid', 'paused') AND current_period_end < ? AND updated_at < ? ORDER BY updated_at LIMIT 20";

    const subsBefore = database.prepare(subsSql).all(now, now);
    const licensesBefore = database.prepare(licensesSql).all(now, now);
    expect(planDetails(database, subsSql, [now, now])).toContain("SCAN billing_subscriptions");
    expect(planDetails(database, licensesSql, [now, now])).toContain("SCAN licenses");

    const migrationSql = readFileSync(join(AUTH_API_DIR, "migrations", "0123_audit_query_indexes.sql"), "utf8");
    database.exec(migrationSql);
    database.exec(migrationSql);

    const subsPlan = planDetails(database, subsSql, [now, now]).join("\n");
    const licensesPlan = planDetails(database, licensesSql, [now, now]).join("\n");
    expect(subsPlan).toContain(
      "SEARCH billing_subscriptions USING INDEX billing_subscriptions_lapsed (current_period_end<?)",
    );
    expect(subsPlan).not.toContain("(updated_at<?)");
    expect(subsPlan).not.toMatch(/^SCAN \w+$/m);
    expect(licensesPlan).toContain("SEARCH licenses USING INDEX licenses_lapsed (current_period_end<?)");
    expect(licensesPlan).not.toContain("(updated_at<?)");
    expect(licensesPlan).not.toMatch(/^SCAN \w+$/m);

    expect(
      database
        .prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'site_reports_created_at'")
        .get(),
    ).toBeUndefined();
    expect(database.prepare(subsSql).all(now, now)).toEqual(subsBefore);
    expect(subsBefore.map((row) => row.stripe_subscription_id)).toEqual(["sub_lapsed_older", "sub_lapsed_newer"]);
    expect(database.prepare(licensesSql).all(now, now)).toEqual(licensesBefore);
    expect(licensesBefore.map((row) => row.stripe_subscription_id)).toEqual(["lic_lapsed_older", "lic_lapsed_newer"]);
    expect(database.prepare("SELECT COUNT(*) AS count FROM billing_subscriptions").get()?.count).toBe(53);
    expect(database.prepare("SELECT COUNT(*) AS count FROM licenses").get()?.count).toBe(53);
  });

  it("indexes site_reports cleanup in migrations-apps while preserving rows", () => {
    const database = new DatabaseSync(":memory:");
    databases.push(database);
    applyMigrations(database, "migrations-apps", "0006_audit_query_indexes.sql");
    const now = Date.UTC(2026, 11, 20, 12, 0, 0);
    database
      .prepare(
        "INSERT INTO site_reports(id, hostname, reason, source_ip_hash, status, created_at) VALUES ('r-old', 'a.openbot.test', 'spam', 'h1', 'open', ?), ('r-new', 'b.openbot.test', 'spam', 'h2', 'open', ?)",
      )
      .run(now - 10_000, now + 10_000);

    const reportsSql = "DELETE FROM site_reports WHERE created_at < ?";
    expect(planDetails(database, reportsSql, [now])).toEqual(["SCAN site_reports"]);

    const migrationSql = readFileSync(join(AUTH_API_DIR, "migrations-apps", "0006_audit_query_indexes.sql"), "utf8");
    database.exec(migrationSql);
    database.exec(migrationSql);

    const reportsPlan = planDetails(database, reportsSql, [now]).join("\n");
    expect(reportsPlan).toContain("SEARCH site_reports USING COVERING INDEX site_reports_created_at (created_at<?)");
    expect(reportsPlan).not.toMatch(/^SCAN \w+$/m);
    expect(database.prepare("SELECT COUNT(*) AS count FROM site_reports").get()?.count).toBe(2);
    expect(database.prepare(reportsSql).run(now).changes).toBe(1);
    expect(database.prepare("SELECT id FROM site_reports").all()).toEqual([{ id: "r-new" }]);
  });
});
