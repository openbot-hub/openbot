import {
  WORKFLOW_STEP_NAME_FIELD,
  type WorkflowFileExportProblem,
  type WorkflowFileField,
  type WorkflowFileImportProblem,
  type WorkflowNode,
} from "@openbot/contracts/ipc";
import type { AppTextKey, AppTranslate } from "@openbot/i18n";
import { KIND_LABEL } from "./WorkflowAddMenu";

const LISTED_STEPS = 6;

type StepNode = Pick<WorkflowNode, "id" | "kind" | "fields">;

const FIELD_LABEL: Readonly<Record<string, AppTextKey>> = {
  [WORKFLOW_STEP_NAME_FIELD]: "workflow.node.name",
  prompt: "workflow.prompt.title",
  system: "workflow.llm.system",
  task: "workflow.agent.task",
  rule: "workflow.condition.rule",
  question: "workflow.approval.question",
  title: "workflow.output.notifyTitleRow",
  message: "workflow.output.message",
  path: "workflow.output.path",
  text: "workflow.text.title",
};

const MATCH_LABEL: ReadonlyMap<string, AppTextKey> = new Map([
  ["label", "workflow.file.export.match.label"],
  ["format", "workflow.file.export.match.format"],
  ["saved", "workflow.file.export.match.saved"],
  ["unchecked", "workflow.file.export.match.unchecked"],
]);

const APP_LABEL: Readonly<Record<string, AppTextKey>> = {
  discord: "workflow.trigger.type.discord",
  slack: "workflow.trigger.type.slack",
  telegram: "workflow.trigger.type.telegram",
  github: "workflow.trigger.type.github",
};

export function workflowStepLabel(t: AppTranslate, node: Pick<WorkflowNode, "kind" | "fields">): string {
  const name = node.fields[WORKFLOW_STEP_NAME_FIELD];
  return (typeof name === "string" && name.trim()) || t(KIND_LABEL[node.kind]);
}

export function workflowAppLabel(t: AppTranslate, app: string): string {
  const key = APP_LABEL[app];
  return key ? t(key) : app;
}

function stepText(t: AppTranslate, nodes: readonly StepNode[], id: string, fallback: string): string {
  const node = nodes.find((candidate) => candidate.id === id);
  return node ? workflowStepLabel(t, node) : fallback;
}

function fieldText(t: AppTranslate, field: string): string {
  const key = FIELD_LABEL[field];
  return key ? t(key) : field;
}

function matchText(t: AppTranslate, fields: readonly WorkflowFileField[]): string | undefined {
  const reported = fields.flatMap(({ matches }) => (matches ? [matches] : []));
  if (reported.length === 0) return undefined;
  const known = [...MATCH_LABEL].filter(([match]) => reported.some((matches) => matches.includes(match)));
  const listed = known.map(([, key]) => t(key));
  if (reported.some((matches) => !matches.some((match) => MATCH_LABEL.has(match))))
    listed.push(t("workflow.file.export.match.other"));
  return t("workflow.file.export.match", { matches: listed.join("; ") });
}

export function workflowSecretWarning(t: AppTranslate, fields: readonly WorkflowFileField[], workflow?: string) {
  const inSteps = fields.filter((field) => field.node);
  const steps = [...new Set(inSteps.map((field) => field.node))];
  const inName = inSteps.length < fields.length;
  const places = inName ? [t("workflow.canvas.switcher.name")] : workflow ? [workflow] : [];
  if (steps.length > 0)
    places.push(
      t("workflow.file.export.field", {
        step: t("workflow.canvas.switcher.steps", { count: steps.length }),
        field: [...new Set(inSteps.map((field) => fieldText(t, field.field)))].join(", "),
      }),
    );
  return {
    title: t("workflow.file.export.secret", { fields: places.join(", ") }),
    description: matchText(t, fields),
    steps,
  };
}

export function workflowExportProblemText(
  t: AppTranslate,
  problem: Exclude<WorkflowFileExportProblem, { kind: "secret" }>,
  nodes: readonly StepNode[],
): string {
  if (problem.kind === "asset-missing")
    return t("workflow.file.export.assetMissing", { step: stepText(t, nodes, problem.node, problem.step) });
  if (problem.kind === "asset-too-large")
    return t("workflow.file.export.assetTooLarge", { step: stepText(t, nodes, problem.node, problem.step) });
  return t("workflow.file.export.tooLarge");
}

export function workflowImportProblemText(t: AppTranslate, problem: WorkflowFileImportProblem): string {
  if (problem.kind === "not-file") return t("workflow.file.import.notFile");
  if (problem.kind === "invalid") return t("workflow.file.import.invalid");
  const version = problem.minAppVersion
    ? t("workflow.file.import.newer", { version: problem.minAppVersion })
    : t("workflow.file.import.newerUnknown");
  if (problem.steps.length === 0) return version;
  const listed = problem.steps.slice(0, LISTED_STEPS);
  const more = problem.steps.length - listed.length;
  if (more > 0) listed.push(t("workflow.canvas.status.more", { count: more }));
  return `${version} ${t("workflow.file.import.newerSteps", { steps: listed.join(", ") })}`;
}
