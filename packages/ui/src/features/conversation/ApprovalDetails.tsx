import { useText } from "@openbot/ui/text";
import { For, Show } from "solid-js";
import { DirectedText } from "./ui-blocks/DirectedText";

const LINE_LENGTH = 52;
const LINES_SHOWN = 14;

export interface ApprovalDetail {
  name?: string | undefined;
  value: string;
}

export function ApprovalDetails(props: {
  label: string;
  heading?: string | undefined;
  rows?: readonly ApprovalDetail[] | undefined;
  code?: string | undefined;
}) {
  const long = () => {
    const rows = (props.rows ?? []).map((row) => row.value);
    const texts = [...rows, props.code ?? ""];
    const lines = texts.reduce(
      (total, text) => total + text.split("\n").reduce((sum, line) => sum + Math.ceil(line.length / LINE_LENGTH), 0),
      0,
    );
    return lines > LINES_SHOWN;
  };
  return (
    <section
      class={["approval-details", { "ui-block-preview": long() }]}
      aria-label={props.label}
      tabindex={long() ? "0" : undefined}
    >
      <Show when={props.heading}>
        {(heading) => (
          <p class="approval-details-heading">
            <DirectedText text={heading()} />
          </p>
        )}
      </Show>
      <Show when={props.rows?.length}>
        <dl class="approval-details-rows">
          <For each={props.rows}>
            {(row) => (
              <div class="approval-details-row" data-unnamed={row.name ? undefined : ""}>
                <dt class={row.name ? undefined : "sr-only"}>
                  <DirectedText text={row.name ?? props.label} />
                </dt>
                <dd>
                  <DirectedText text={row.value} />
                </dd>
              </div>
            )}
          </For>
        </dl>
      </Show>
      <Show when={props.code}>{(code) => <code class="approval-details-code">{code()}</code>}</Show>
    </section>
  );
}

export function ApprovalScopeNote(props: { text: string }) {
  const { t } = useText();
  return (
    <p class="approval-scope-note">
      <strong>{t("prompt.approval.alwaysAllow")}</strong> · <DirectedText text={props.text} />
    </p>
  );
}
