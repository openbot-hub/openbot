import type { AppTranslate } from "@openbot/i18n";
import { MousePointerClick } from "@openbot/ui";
import type { JSX } from "@solidjs/web";
import { createMemo, Show } from "solid-js";
import { useText } from "../../text";

const POINTED_REQUEST = /^([\s\S]*)\n\n([^\n]*\d+% from the left, \d+% from the top[^\n]*)$/u;
const POINTED_NAME = /"(.+)" \(/u;

export function readableRequest(t: AppTranslate, body: string): { text: string; place?: string | undefined } {
  const request = body.trim();
  if (
    request === t("app.gameStudio.issuePrompt") ||
    request === t("app.gameStudio.changeBrokenPrompt") ||
    request.startsWith(t("app.gameStudio.playBrokenPrompt", { error: "" }))
  )
    return { text: t("app.gameStudio.issue") };
  const [, text, place] = POINTED_REQUEST.exec(request) ?? [];
  return text && place ? { text, place } : { text: body };
}

export function StudioPointed(props: { place: string; children?: JSX.Element }) {
  const { t } = useText();
  return (
    <div class="studio-pointed" data-fixed={props.children ? undefined : ""}>
      <MousePointerClick aria-hidden="true" />
      <span dir="auto">{POINTED_NAME.exec(props.place)?.[1] ?? t("app.gameStudio.pointed")}</span>
      {props.children}
    </div>
  );
}

export function StudioRequest(props: { body: string }) {
  const { t } = useText();
  const request = createMemo(() => readableRequest(t, props.body));
  return (
    <>
      <span>{request().text}</span>
      <Show when={request().place}>{(place) => <StudioPointed place={place()} />}</Show>
    </>
  );
}
