import { For, Show } from "solid-js";
import { plainTextDirection } from "../../../content-direction";

export interface OptionAnswer {
  number?: number | undefined;
  text: string;
  meta?: string | undefined;
}

export function OptionAnswers(props: { rows: readonly OptionAnswer[] }) {
  return (
    <ul class="ui-block-answers">
      <For each={props.rows}>
        {(row) => (
          <li class="ui-block-answer">
            <span class="ui-block-mark" aria-hidden="true">
              {row.number}
            </span>
            <span class="ui-block-option-text">
              <span class="ui-block-option-label" dir={plainTextDirection(row.text)}>
                {row.text}
              </span>
              <Show when={row.meta}>
                {(meta) => (
                  <span class="ui-block-option-meta" dir={plainTextDirection(meta())}>
                    {meta()}
                  </span>
                )}
              </Show>
            </span>
          </li>
        )}
      </For>
    </ul>
  );
}
