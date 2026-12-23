import type { RequestPermissionRequest } from "@agentclientprotocol/sdk";
import { isString } from "@openbot/contracts/runtime-values";
import { sourceText } from "@openbot/i18n/source";
import { getArray, getString } from "./protocol";

const KNOWN_GUARDS: ReadonlySet<string> = new Set(["context_cache", "cost", "data_policy"]);

export interface AcpModelConfirmation {
  readonly optionId: string;
  readonly guards: readonly string[];
  readonly reason: string | null;
}

function comparableModel(name: string): string {
  return name.trim().toLowerCase().replaceAll(".", "-");
}

const PICKER_PROVIDERS: Readonly<Record<string, string>> = {
  opencode: "opencode-zen",
  vercel: "ai-gateway",
  kilo: "kilocode",
};

function providerPrefixes(provider: string): string[] {
  const name = provider.trim().toLowerCase();
  if (!name) return [];
  if (name.startsWith("custom:")) return [name, name.slice("custom:".length)];
  const picker = PICKER_PROVIDERS[name];
  return [name, `custom:${name}`, ...(picker ? [picker] : [])];
}

function namesRequestedModel(requested: string, provider: string, model: string): boolean {
  const wanted = comparableModel(model);
  if (!wanted) return false;
  const id = requested.trim().toLowerCase();
  const prefix = providerPrefixes(provider).find((candidate) => id.startsWith(`${candidate}:`));
  if (!prefix) return comparableModel(id) === wanted;
  const asked = comparableModel(id.slice(prefix.length + 1));
  return asked === wanted || asked.endsWith(`/${wanted}`) || wanted.endsWith(`/${asked}`);
}

function confirmationReason(guards: ReadonlySet<string>, model: string, requested: boolean): string | null {
  const warned = guards.has("cost") || guards.has("data_policy");
  if (guards.size === 0 || guards.has("unknown") || (!requested && !warned))
    return sourceText("status.agent.hermesModelConfirm", { model });
  if (guards.has("cost") && guards.has("data_policy"))
    return sourceText("status.agent.hermesModelCostAndTraining", { model });
  if (guards.has("cost")) return sourceText("status.agent.hermesModelCost", { model });
  if (guards.has("data_policy")) return sourceText("status.agent.hermesModelTraining", { model });
  return null;
}

export function hermesModelConfirmation(
  request: RequestPermissionRequest,
  requested: string,
  modelName: string,
): AcpModelConfirmation | null {
  const { toolCallId, rawInput } = request.toolCall;
  const allow = request.options.find((option) => option.kind === "allow_once");
  if (!allow || !toolCallId.startsWith("model-confirm-")) return null;
  const provider = getString(rawInput, "provider") ?? "";
  const model = getString(rawInput, "model") ?? "";
  const isRequested = namesRequestedModel(requested, provider, model);
  const guards = new Set(
    getArray(rawInput, "guards").map((guard) => (isString(guard) && KNOWN_GUARDS.has(guard) ? guard : "unknown")),
  );
  return {
    optionId: allow.optionId,
    guards: [...guards],
    reason: confirmationReason(guards, isRequested ? modelName : model || modelName, isRequested),
  };
}
