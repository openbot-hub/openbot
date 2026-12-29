import {
  CHAT_BACKDROP_MOTION_MESSAGE,
  CHAT_BACKDROP_SCRIPTED_PAUSE_BRIDGE,
  CHAT_BACKDROP_STATIC_PAUSE_STYLE,
  CHAT_VISUAL_FRAME_SANDBOX,
  CHAT_VISUAL_STATIC_SANDBOX,
  chatBackdropFrameUrl,
  chatBackdropStaticFrameUrl,
  chatVisualAppTheme,
  chatVisualDocument,
  chatVisualStaticDocument,
} from "@openbot/contracts/chat-visual";
import { createEffect, createMemo, Match, onSettled, Show, Switch } from "solid-js";
import { useAmbientMotion } from "../../ambient-motion";
import { documentColorScheme } from "../../document-color-scheme";
import { documentDrawsOnCpu, documentReducedMotion, documentStillFaces } from "../../document-rendering";

export type CustomBackdropSource =
  | { kind: "image"; url: string }
  | { kind: "video"; url: string }
  | { kind: "page"; src: string; agentScene?: boolean }
  | { kind: "page"; html: string; agentScene?: boolean };

function BackdropVideo(props: { url: string }) {
  let video: HTMLVideoElement | undefined;
  const ambient = useAmbientMotion();
  let moving = true;
  let still = false;
  const sync = () => {
    if (!video) return;
    if (document.hidden || !moving || still) video.pause();
    else void video.play().catch(() => undefined);
  };
  createEffect(ambient, (on) => {
    moving = on;
    sync();
  });
  createEffect(
    () => documentReducedMotion() || documentStillFaces() || documentDrawsOnCpu(),
    (isStill) => {
      still = isStill;
      sync();
    },
  );
  onSettled(() => {
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      document.removeEventListener("visibilitychange", sync);
    };
  });
  return (
    <video
      ref={(element) => {
        video = element;
      }}
      class="chat-backdrop-media"
      src={props.url}
      muted
      loop
      playsinline
      preload="auto"
      disablepictureinpicture
      disableremoteplayback
      tabindex={-1}
      onLoadedData={sync}
    />
  );
}

export function CustomBackdrop(props: {
  source: CustomBackdropSource;
  title: string;
  remoteContent?: boolean | undefined;
}) {
  const ambient = useAmbientMotion();
  const staticPage = createMemo(() => props.remoteContent !== true);
  const staticStill = createMemo(() => documentReducedMotion() || documentStillFaces() || documentDrawsOnCpu());
  const pagePaused = createMemo(() => !ambient() || staticStill());
  let frame: HTMLIFrameElement | undefined;
  const postMotionState = (paused: boolean) => {
    if (staticPage()) return;
    frame?.contentWindow?.postMessage({ type: CHAT_BACKDROP_MOTION_MESSAGE, paused }, "*");
  };
  createEffect(
    () => ({ paused: pagePaused(), scripted: !staticPage() }),
    ({ paused, scripted }) => {
      if (scripted) postMotionState(paused);
    },
  );
  const theme = () => chatVisualAppTheme(documentColorScheme());
  const pageUrl = (isStatic: boolean) => {
    if (!("src" in props.source)) return undefined;
    return isStatic
      ? chatBackdropStaticFrameUrl(props.source.src, documentColorScheme(), staticStill())
      : chatBackdropFrameUrl(props.source.src, theme());
  };
  const pageDocument = (isStatic: boolean) => {
    if (!("html" in props.source)) return undefined;
    if (isStatic) {
      return chatVisualStaticDocument(props.source.html, {
        theme: theme(),
        appearance: documentColorScheme(),
        ...(staticStill() ? { head: CHAT_BACKDROP_STATIC_PAUSE_STYLE } : {}),
      });
    }
    return chatVisualDocument(props.source.html, {
      theme: theme(),
      appearance: documentColorScheme(),
      head: CHAT_BACKDROP_SCRIPTED_PAUSE_BRIDGE,
    });
  };
  const pageFrame = (isStatic: boolean) => (
    <iframe
      ref={(element) => {
        frame = element;
      }}
      class="chat-backdrop-media"
      title={props.title}
      sandbox={isStatic ? CHAT_VISUAL_STATIC_SANDBOX : CHAT_VISUAL_FRAME_SANDBOX}
      referrerpolicy="no-referrer"
      tabindex={-1}
      src={pageUrl(isStatic)}
      srcdoc={pageDocument(isStatic)}
      onLoad={() => {
        if (!isStatic) postMotionState(pagePaused());
      }}
    />
  );
  return (
    <div
      class={[
        "chat-backdrop chat-backdrop-custom",
        {
          "chat-backdrop-page": props.source.kind === "page",
          "chat-backdrop-agent-scene": props.source.kind === "page" && props.source.agentScene === true,
        },
      ]}
      aria-hidden="true"
    >
      <Switch>
        <Match when={props.source.kind === "image" ? props.source.url : undefined}>
          {(url) => <img class="chat-backdrop-media" src={url()} alt="" draggable={false} />}
        </Match>
        <Match when={props.source.kind === "video" ? props.source.url : undefined}>
          {(url) => <BackdropVideo url={url()} />}
        </Match>
        <Match when={props.source.kind === "page"}>
          <Show when={staticPage()} fallback={pageFrame(false)}>
            {pageFrame(true)}
          </Show>
        </Match>
      </Switch>
    </div>
  );
}
