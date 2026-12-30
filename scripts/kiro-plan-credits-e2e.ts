import assert from "node:assert/strict";
import type { InitializeResponse } from "@agentclientprotocol/sdk";
import { DEFAULT_PROVIDER_ACCOUNT_ID, isAccountUsage, withoutPlanCredits } from "@openbot/contracts/ipc";
import { TEAM_API_ROUTES } from "@openbot/contracts/team-api-routes";
import { MEMBER_ACCOUNT_USAGE_ROUTES } from "@openbot/contracts/team-protocol/member-account-usage-v1";
import { PROVIDER_ACCOUNTS_ROUTES } from "@openbot/contracts/team-protocol/provider-accounts-v1";
import { teamSideRouteCodec } from "@openbot/contracts/team-protocol/side-routes";
import { encodeTeamProtocolV8CurrentHttpResponseValue } from "@openbot/contracts/team-protocol/v8-adapter";
import { encodeTeamProtocolV8BaseCurrentEventValue } from "@openbot/contracts/team-protocol/v8-base-adapter";
import { translateFor } from "@openbot/i18n";
import { validateCustomAcpAgent } from "@openbot/ui/features/custom-providers/custom-acp-agent-form";
import { Effect } from "effect";
import { normalizeAccountUsage } from "../src/backend/agent/account-usage";
import { usageCardReading } from "../src/backend/agent/usage-tool";
import { kiroRateLimits, readKiroUsage } from "../src/backend/kiro-usage";
import { decodeAccountRateLimitsReadResult } from "../src/backend/protocol";

const method = "_kiro/account/getUsage";
const result = {
  success: true,
  data: {
    planName: "Kiro test plan",
    billingCycleReset: "2027-02-01",
    usageBreakdowns: [
      { resourceType: "REQUEST", used: 9999, limit: 10000 },
      { resourceType: "CREDIT", hasLimit: true, used: 25, limit: 100 },
    ],
    bonusCredits: [{ used: 3, total: 10 }],
    addOnCredits: [],
    overagesEnabled: false,
  },
};
const init = (methods: string[]): InitializeResponse => ({
  protocolVersion: 1,
  agentCapabilities: { _meta: { kiro: { extensionMethods: methods } } },
});
const calls: string[] = [];
const connection = {
  extMethod: async (name: string, params: unknown) => {
    calls.push(name);
    assert.deepEqual(params, {});
    return result;
  },
};
await assert.rejects(Effect.runPromise(readKiroUsage(connection, init([]))));
assert.deepEqual(calls, []);
const limits = await Effect.runPromise(readKiroUsage(connection, init([method])));
assert.deepEqual(calls, [method]);
const usage = normalizeAccountUsage(decodeAccountRateLimitsReadResult(limits));
assert(isAccountUsage(usage));
assert.equal(usage.limits[0]?.primary?.usedPercent, 25);
assert.equal(usage.limits[0]?.planCredits?.used, 25);
assert.equal(usage.limits[0]?.planCredits?.extraRemaining, 7);
assert.equal(usage.limits[0]?.primary?.resetsAt, null);
const publicUsage = withoutPlanCredits(usage);
assert.equal(publicUsage.limits[0]?.planCredits, undefined);
const assertPrivate = (wire: unknown) => {
  const serialized = JSON.stringify(wire);
  assert(serialized.includes("usedPercent"));
  assert(!serialized.includes("planCredits"));
  assert(!serialized.includes("Kiro test plan"));
};
assertPrivate(encodeTeamProtocolV8BaseCurrentEventValue({ type: "usage-changed", usage }));
assertPrivate(encodeTeamProtocolV8CurrentHttpResponseValue("GET", TEAM_API_ROUTES.agents.usage, 200, usage));
const accountUsage = {
  limits: usage.limits.map((limit) => ({ ...limit, accountId: DEFAULT_PROVIDER_ACCOUNT_ID })),
};
for (const path of [MEMBER_ACCOUNT_USAGE_ROUTES.list, PROVIDER_ACCOUNTS_ROUTES.usage]) {
  const codec = teamSideRouteCodec(path);
  assert(codec);
  assertPrivate(codec.response(path, 200, accountUsage, { providerAccountUsage: "send" }));
}
for (const membersCanOpenChat of [true, false]) {
  const card = usageCardReading({
    usage,
    statuses: [],
    reader: { provider: "kiro", providerAccountId: DEFAULT_PROVIDER_ACCOUNT_ID },
    onlyAccountsOf: null,
    membersCanOpenChat,
  });
  assert.equal(card.limits[0]?.planCredits, undefined);
}
const oldCustom = {
  agentId: "kiro",
  displayName: "Existing Kiro",
  command: "kiro-cli",
  args: "acp",
  env: [],
  usagePrompt: "",
};
const translate = translateFor("en");
assert(validateCustomAcpAgent(oldCustom, [], translate).agentId);
assert.equal(validateCustomAcpAgent(oldCustom, ["kiro"], translate, "kiro").agentId, undefined);
assert(validateCustomAcpAgent(oldCustom, [], translate, "other").agentId);
for (const input of [
  null,
  { sessionId: "s", used: 1 },
  { success: false, data: result.data },
  { data: { usageBreakdowns: [{ resourceType: "CREDIT", limit: 100 }] } },
  { data: { usageBreakdowns: [{ resourceType: "CREDIT", hasLimit: false, limit: 10, used: 1 }] } },
]) {
  assert.throws(() => kiroRateLimits(input));
}
const bonusInBreakdowns = kiroRateLimits({
  data: {
    ...result.data,
    usageBreakdowns: [
      { resourceType: "CREDIT", used: 12.5, limit: 10, currentOverages: 2.5, overageCharges: 0.1, currency: "USD" },
      { resourceType: "BONUS_CREDIT", used: 25, limit: 100 },
    ],
    bonusCredits: [{ used: 25, total: 100 }],
  },
});
assert.equal(bonusInBreakdowns.planCredits?.extraRemaining, 75);
assert.equal(bonusInBreakdowns.planCredits?.overageUsed, 2.5);
assert.deepEqual(bonusInBreakdowns.planCredits?.overageCharge, { amount: 0.1, currency: "USD" });
const answer = (used: number) =>
  kiroRateLimits({ data: { usageBreakdowns: [{ resourceType: "CREDIT", used, limit: 10 }] } });
assert.equal(answer(0).rateLimits?.primary?.usedPercent, 0);
assert.equal(answer(12).rateLimits?.primary?.usedPercent, 100);
assert.equal(answer(12).planCredits?.used, 12);
assert.equal(answer(12).planCredits?.overagesEnabled, null);
for (const billingCycleReset of ["2027-02-30", "2027-02-01T25:00:00Z", "garbage"]) {
  const bad = kiroRateLimits({ data: { ...result.data, billingCycleReset } });
  assert.equal(bad.planCredits?.resetsOn, null);
  assert.equal(bad.rateLimits?.primary?.resetsAt, null);
}
const instant = kiroRateLimits({ data: { ...result.data, billingCycleReset: "2027-02-01T12:00:00Z" } });
assert.equal(instant.planCredits?.resetsOn, "2027-02-01");
assert.equal(instant.rateLimits?.primary?.resetsAt, Date.parse("2027-02-01T12:00:00Z") / 1000);
process.stdout.write(
  "Kiro plan allowance, released wire privacy and custom provider editing fixtures passed. No live account used.\n",
);
