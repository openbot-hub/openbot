import { Button, Plus, RefreshCw, TriangleAlert } from "@openbot/ui";
import { Show } from "solid-js";
import { useText } from "../../text";

function neighborWorkflow<T extends { id: string }>(workflows: readonly T[], failedId: string): T | undefined {
  const index = workflows.findIndex((workflow) => workflow.id === failedId);
  const rest = workflows.filter((workflow) => workflow.id !== failedId);
  return rest[Math.min(Math.max(index, 0), rest.length - 1)];
}

export function WorkflowOpenFailed(props: {
  workflows: readonly { id: string; title: string }[];
  failedId: string;
  onRetry: () => void;
  onOpen: (workflowId: string) => void;
  onCreate: () => void;
}) {
  const { t } = useText();
  const next = () => neighborWorkflow(props.workflows, props.failedId);
  return (
    <main class="window-page workflows-notice">
      <div class="wfn-failed" role="alert">
        <TriangleAlert class="wfn-failed-icon" aria-hidden="true" />
        <p class="wfn-failed-title">{t("workflow.canvas.failed.title")}</p>
        <p class="wfn-failed-body">{t("workflow.canvas.failed.body")}</p>
        <div class="wfn-failed-actions">
          <Button type="button" size="sm" variant="secondary" onClick={() => props.onRetry()}>
            <RefreshCw aria-hidden="true" />
            {t("common.tryAgain")}
          </Button>
          <Show
            when={next()}
            fallback={
              <Button type="button" size="sm" variant="ghost" onClick={() => props.onCreate()}>
                <Plus aria-hidden="true" />
                {t("workflow.canvas.switcher.new")}
              </Button>
            }
          >
            {(next) => (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                class="wfn-failed-open"
                onClick={() => props.onOpen(next().id)}
              >
                <span class="wfn-failed-open-name">{t("workflow.canvas.failed.open", { name: next().title })}</span>
              </Button>
            )}
          </Show>
        </div>
      </div>
    </main>
  );
}
