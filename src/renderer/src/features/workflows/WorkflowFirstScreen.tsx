import type { WorkflowCatalogs, WorkflowFeatures } from "@openbot/ui/features/workflows/workflow-model";
import {
  startTemplates,
  templateStartsByItself,
  type WorkflowFirstStart,
  WorkflowStart,
  type WorkflowTemplate,
} from "@openbot/ui/features/workflows/workflow-start";
import { useText } from "@openbot/ui/text";
import { createMemo, createSignal, untrack } from "solid-js";
import type { createWorkflowsController } from "./workflows-controller";

type Workflows = ReturnType<typeof createWorkflowsController>;

export function createWorkflowFirstStart() {
  const [start, setStart] = createSignal<WorkflowFirstStart>();
  return {
    begin: setStart,
    canvas: {
      get firstStart() {
        return start();
      },
      onFirstStarted: () => setStart(undefined),
    },
  };
}

export function WorkflowFirstScreen(props: {
  workflows: Workflows;
  features: WorkflowFeatures;
  catalogs: WorkflowCatalogs;
  onStart: (start: WorkflowFirstStart) => void;
}) {
  const { t } = useText();
  const templates = createMemo(() =>
    startTemplates(
      { t, features: props.features, catalogs: props.catalogs },
      props.workflows.props.onSetPaused !== undefined,
    ),
  );
  let creating = false;
  const create = async (template: WorkflowTemplate | null) => {
    if (creating) return;
    creating = true;
    const { workflows, onStart } = props;
    const created = await workflows.props
      .onCreate({
        title: t("workflow.canvas.untitled"),
        ...(template && templateStartsByItself(template) ? { paused: true } : {}),
      })
      .finally(() => {
        creating = false;
      });
    const workflowId = untrack(workflows.detail)?.summary.id;
    if (created && workflowId !== undefined) onStart({ workflowId, template });
  };
  return (
    <main class="window-page workflows-notice wfn-stage wfn-canvas" data-frame="window">
      <WorkflowStart
        templates={templates()}
        onTemplate={(template) => void create(template)}
        onBlank={() => void create(null)}
      />
    </main>
  );
}
