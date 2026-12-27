import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { LICENSE_METADATA } from "@openbot/contracts/license";
import { Effect, Result } from "effect";
import { BillingError } from "../src/server/billing-errors";
import { createHostedBilling } from "../src/server/hosted-billing";
import { sqliteD1 } from "./sqlite-d1";

const OUT = resolve(import.meta.dirname, "../../../.openbot-build/license-users-payment-e2e");
const MIGRATIONS = resolve(import.meta.dirname, "../migrations");
const OWNER = "owner";
const SUBSCRIPTION = "sub_license";
const PAYMENT_PAGE = "https://invoice.stripe.com/i/acct_test/test_invoice";
const WEBHOOK_SECRET = "whsec_local_test";
const PERIOD_END = Math.floor(Date.now() / 1000) + 200 * 86_400;

type Card = "paid" | "declined" | "bank";

function stripeRefusal(code: string) {
  return Response.json({ error: { type: "card_error", code } }, { status: 402 });
}

async function setUp(card: Card, quantity: number, metadata: Record<string, string> = {}) {
  const db = new DatabaseSync(":memory:");
  for (const file of readdirSync(MIGRATIONS).sort()) db.exec(readFileSync(join(MIGRATIONS, file), "utf8"));
  db.prepare("INSERT INTO users(id, identity_key, email, created_at, updated_at) VALUES (?, ?, ?, 1, 1)").run(
    OWNER,
    "email:owner@example.test",
    "owner@example.test",
  );
  db.prepare(
    `INSERT INTO licenses(stripe_subscription_id, user_id, stripe_customer_id, users, currency, status,
       current_period_end, updated_at, tier, billing_interval)
     VALUES (?, ?, 'cus_1', ?, 'eur', 'active', ?, 1, 'team', 'year')`,
  ).run(SUBSCRIPTION, OWNER, quantity, PERIOD_END * 1000);
  const stripe: { quantity: number; metadata: Record<string, string>; pending: number | null; invoice: string } = {
    quantity,
    metadata,
    pending: null,
    invoice: "paid",
  };
  const updates: { quantity: number; proration: string | null; behavior: string | null }[] = [];
  const subscription = () => ({
    id: SUBSCRIPTION,
    customer: "cus_1",
    status: "active",
    currency: "eur",
    cancel_at_period_end: false,
    metadata: stripe.metadata,
    pending_update: stripe.pending === null ? null : { expires_at: PERIOD_END },
    latest_invoice: {
      id: "in_1",
      status: stripe.invoice,
      billing_reason: "subscription_update",
      hosted_invoice_url: PAYMENT_PAGE,
    },
    items: {
      data: [
        {
          id: "si_1",
          quantity: stripe.quantity,
          current_period_end: PERIOD_END,
          price: {
            id: "price_team_year",
            lookup_key: "openbot_license_year",
            metadata: { [LICENSE_METADATA.kind]: "license" },
            currency: "eur",
            unit_amount: 14_400,
          },
        },
      ],
    },
  });
  const scheduled: Promise<void>[] = [];
  const { billing } = createHostedBilling(
    {
      DB: sqliteD1(db),
      STRIPE_SECRET_KEY: "sk_test_none",
      STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
    },
    {
      removeHost: () => Effect.void,
      planChanged: () => Effect.void,
      licenseChanged: () => Effect.void,
      schedule: (effect) => scheduled.push(Effect.runPromise(effect)),
      fetch: async (input, init) => {
        const { pathname } = new URL(input);
        if (pathname === `/v1/subscriptions/${SUBSCRIPTION}` && init.method === "POST") {
          const body = new URLSearchParams(String(init.body));
          const next = Number(body.get("items[0][quantity]"));
          const proration = body.get("proration_behavior");
          const behavior = body.get("payment_behavior");
          updates.push({ quantity: next, proration, behavior });
          if (proration === "always_invoice" && card !== "paid") {
            if (behavior === "error_if_incomplete")
              return stripeRefusal(card === "bank" ? "subscription_payment_intent_requires_action" : "card_declined");
            stripe.pending = next;
            stripe.invoice = "open";
            return Response.json(subscription());
          }
          stripe.quantity = next;
          for (const [key, value] of body) {
            const name = key.match(/^metadata\[(\w+)\]$/u)?.[1];
            if (name) stripe.metadata[name] = value;
          }
          return Response.json(subscription());
        }
        if (pathname === `/v1/subscriptions/${SUBSCRIPTION}`) return Response.json(subscription());
        if (pathname === "/v1/invoice_payments")
          return Response.json({ data: [{ payment: { payment_intent: { id: "pi_1", status: "requires_action" } } }] });
        if (pathname === "/v1/invoices/in_1/void") {
          stripe.pending = null;
          stripe.invoice = "void";
          return Response.json({ id: "in_1" });
        }
        throw new Error(`The fake Stripe has no answer for ${init.method} ${pathname}.`);
      },
    },
  );
  assert(billing);
  const change = (users: number, confirmPayment: boolean) =>
    Effect.runPromise(Effect.result(billing.license.setUsers(OWNER, users, confirmPayment)));
  const webhook = async (type: string) => {
    const created = Math.floor(Date.now() / 1000);
    const event = JSON.stringify({ id: `evt_${type}`, created, type, data: { object: { id: SUBSCRIPTION } } });
    const signature = createHmac("sha256", WEBHOOK_SECRET).update(`${created}.${event}`).digest("hex");
    await Effect.runPromise(billing.handleWebhook(event, `t=${created},v1=${signature}`));
    await Promise.all(scheduled.splice(0));
  };
  const users = () =>
    db.prepare("SELECT users FROM licenses WHERE stripe_subscription_id = ?").get(SUBSCRIPTION)?.users;
  return { stripe, updates, change, webhook, users };
}

function refusalCode(result: Awaited<ReturnType<Awaited<ReturnType<typeof setUp>>["change"]>>) {
  assert(Result.isFailure(result));
  assert(result.failure instanceof BillingError);
  return result.failure.code;
}

const scenarios: Record<string, () => Promise<unknown>> = {
  async "a paid increase charges one time and adds the users"() {
    const account = await setUp("paid", 3);
    const result = await account.change(4, true);
    assert(Result.isSuccess(result));
    assert.equal(result.success.paymentUrl, undefined);
    assert.equal(account.users(), 4);
    assert.deepEqual(account.updates, [{ quantity: 4, proration: "always_invoice", behavior: "error_if_incomplete" }]);
    return account.updates;
  },
  async "a bank confirmation gives the payment page, and the users come after the payment"() {
    const account = await setUp("bank", 3);
    const result = await account.change(4, true);
    assert(Result.isSuccess(result));
    assert.equal(result.success.paymentUrl, PAYMENT_PAGE);
    assert.equal(result.success.license?.users, 3);
    assert.equal(account.users(), 3);
    account.stripe.quantity = account.stripe.pending ?? 0;
    account.stripe.pending = null;
    account.stripe.invoice = "paid";
    await account.webhook("customer.subscription.pending_update_applied");
    assert.equal(account.users(), 4);
    return account.updates;
  },
  async "a payment page that the user leaves gives no free user"() {
    const account = await setUp("bank", 3);
    await account.change(4, true);
    account.stripe.pending = null;
    account.stripe.invoice = "void";
    await account.webhook("customer.subscription.pending_update_expired");
    assert.equal(account.users(), 3);
    const again = await account.change(4, true);
    assert(Result.isSuccess(again));
    assert.equal(again.success.paymentUrl, PAYMENT_PAGE);
    assert(account.updates.every((update) => update.proration === "always_invoice"));
    assert.equal(account.users(), 3);
    return account.updates;
  },
  async "an older client gets the update text and leaves no invoice"() {
    const account = await setUp("bank", 3);
    assert.equal(refusalCode(await account.change(4, false)), "license_payment_confirmation");
    assert.equal(account.updates.length, 1);
    assert.equal(account.stripe.pending, null);
    assert.equal(account.users(), 3);
    return account.updates;
  },
  async "a declined card is charged one time and keeps the payment error"() {
    const account = await setUp("declined", 3);
    assert.equal(refusalCode(await account.change(4, true)), "license_payment_failed");
    assert.equal(account.updates.length, 1);
    assert.equal(account.users(), 3);
    return account.updates;
  },
  async "users that the owner removed in the paid period do not come back"() {
    const account = await setUp("bank", 3, {
      [LICENSE_METADATA.paidUsers]: "5",
      [LICENSE_METADATA.paidPeriodEnd]: String(PERIOD_END * 1000),
    });
    assert.equal(refusalCode(await account.change(6, true)), "license_payment_failed");
    assert.equal(account.stripe.quantity, 3);
    assert.equal(account.stripe.pending, null);
    assert.equal(account.users(), 3);
    return account.updates;
  },
};

const report: { name: string; result: "pass" | "fail"; detail: unknown }[] = [];
for (const [name, run] of Object.entries(scenarios)) {
  try {
    report.push({ name, result: "pass", detail: await run() });
  } catch (error) {
    report.push({ name, result: "fail", detail: error instanceof Error ? error.message : String(error) });
  }
}
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
for (const { name, result, detail } of report)
  process.stdout.write(`${result}  ${name}${result === "fail" ? `\n      ${detail}` : ""}\n`);
if (report.some(({ result }) => result === "fail")) process.exitCode = 1;
