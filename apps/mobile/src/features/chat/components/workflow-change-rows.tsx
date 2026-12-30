import type { RoutineSchedule } from "@openbot/contracts/ipc";
import type { MobileTextKey } from "@openbot/i18n/mobile";
import {
  hasWorkflowSchedule,
  type ListedWorkflowChange,
  type ShownWorkflowField,
  shownWorkflowFields,
  WORKFLOW_CHANGE_LINES,
  WORKFLOW_CHANGES_SHOWN,
  type WorkflowChange,
  workflowChangesFold,
  workflowFieldText,
  workflowStepKind,
} from "@openbot/team-client/workflow-change-approval";
import { Button, Typography } from "heroui-native";
import { useState } from "react";
import { View } from "react-native";
import { routineScheduleParts } from "@/features/agents/components/agent-routines";
import { WorkflowKindTile } from "@/features/workflows/components/workflow-kind-tile";
import { kindLabel } from "@/features/workflows/model/workflow-steps";
import { useText } from "@/shared/lib/text";

const CHANGE_LABEL = {
  Added: "mobile.chat.approval.workflow.added",
  Changed: "mobile.chat.approval.workflow.changed",
  Removed: "mobile.chat.approval.workflow.removed",
} as const satisfies Record<WorkflowChange["change"], MobileTextKey>;

const OTHER_LABEL = {
  title: "mobile.chat.approval.workflow.name",
  connections: "mobile.chat.approval.workflow.connections",
  layout: "mobile.chat.approval.workflow.layout",
} as const satisfies Partial<Record<WorkflowChange["subject"], MobileTextKey>>;

const CLEAR_SCHEDULES: ReadonlySet<RoutineSchedule["kind"]> = new Set(["daily", "weekdays", "weekly", "once"]);

export function WorkflowChangeRows({ changes }: { changes: readonly ListedWorkflowChange[] }) {
  const { t } = useText();
  const [expanded, setExpanded] = useState(false);
  const folds = workflowChangesFold(changes);
  const open = expanded || !folds;
  const shown = open ? changes : changes.slice(0, WORKFLOW_CHANGES_SHOWN);
  return (
    <View className="gap-3">
      {shown.map((change) => (
        <WorkflowChangeRow key={change.key} change={change} open={open} />
      ))}
      {folds ? (
        <Button
          size="sm"
          variant="ghost"
          className="self-start rounded-full px-0"
          accessibilityState={{ expanded }}
          onPress={() => setExpanded((value) => !value)}
        >
          <Button.Label className="font-sans text-text-secondary">
            {expanded ? t("mobile.chat.approval.workflow.showLess") : t("mobile.chat.approval.workflow.showAll")}
          </Button.Label>
        </Button>
      ) : null}
    </View>
  );
}

function WorkflowChangeRow({ change, open }: { change: WorkflowChange; open: boolean }) {
  const { t } = useText();
  const kind = workflowStepKind(change);
  const label = kind
    ? kindLabel(kind, t)
    : change.subject === "title" || change.subject === "connections" || change.subject === "layout"
      ? t(OTHER_LABEL[change.subject])
      : "";
  return (
    <View className="flex-row items-start gap-2">
      <WorkflowKindTile
        kind={kind ?? "shape"}
        trigger={hasWorkflowSchedule(change) ? "schedule" : undefined}
        size={22}
      />
      <View className="min-w-0 flex-1 gap-0.5">
        <View className="flex-row flex-wrap items-baseline gap-x-2">
          <Typography.Paragraph type="body-sm" weight="semibold">
            {change.name || label}
          </Typography.Paragraph>
          <Typography.Paragraph
            type="body-xs"
            className={change.change === "Removed" ? "text-danger-text" : "text-text-secondary"}
          >
            {t(CHANGE_LABEL[change.change])}
          </Typography.Paragraph>
        </View>
        {shownWorkflowFields(change).map((field) => (
          <WorkflowChangeField key={field.name} field={field} open={open} />
        ))}
      </View>
    </View>
  );
}

function WorkflowChangeField({ field, open }: { field: ShownWorkflowField; open: boolean }) {
  const text = useText();
  const { t } = text;
  const label = field.label === null ? "" : `${field.label}: `;
  const lines = open ? undefined : WORKFLOW_CHANGE_LINES;
  const shown = (value: string) =>
    workflowFieldText(field, value, (schedule) =>
      CLEAR_SCHEDULES.has(schedule.kind) ? routineScheduleParts(schedule, text).join(" · ") : null,
    );
  const before = field.before === undefined ? null : shown(field.before);
  const after = field.after === undefined ? null : shown(field.after);
  return (
    <>
      {before === null ? null : (
        <Typography.Paragraph
          type="body-sm"
          className="text-text-secondary"
          numberOfLines={lines}
          selectable
          accessibilityLabel={`${t("mobile.chat.approval.workflow.before")} ${label}${before}`}
        >
          {label}
          <Typography.Paragraph
            type="body-sm"
            className="text-text-secondary"
            style={{ textDecorationLine: "line-through" }}
          >
            {before}
          </Typography.Paragraph>
        </Typography.Paragraph>
      )}
      {after === null ? null : (
        <Typography.Paragraph
          type="body-sm"
          numberOfLines={lines}
          selectable
          accessibilityLabel={`${t("mobile.chat.approval.workflow.after")} ${label}${after}`}
        >
          {label}
          {after}
        </Typography.Paragraph>
      )}
    </>
  );
}
