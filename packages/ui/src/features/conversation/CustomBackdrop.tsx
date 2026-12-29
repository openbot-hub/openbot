import {
  CHAT_VISUAL_FRAME_SANDBOX,
  CHAT_VISUAL_STATIC_SANDBOX,
  chatVisualAppTheme,
  chatVisualDocument,
  chatVisualFrameUrl,
  chatVisualStaticDocument,
  chatVisualStaticFrameUrl,
} from "@openbot/contracts/chat-visual";
import { createEffect, createMemo, createSignal, Match, onSettled, Show, Switch } from "solid-js";
import { useAmbientMotion } from "../../ambient-motion";
import { documentColorScheme } from "../../document-color-scheme";
import { DRAWS_ON_CPU_ATTRIBUTE, documentStillFaces } from "../../document-rendering";
import { prefersReducedMotion, REDUCED_MOTION_QUERY } from "../../utils";

export type CustomBackdropSource =
  | { kind: "image"; url: string }
  | { kind: "video"; url: string }
  | { kind: "page"; src: string; agentScene?: boolean }
  | { kind: "page"; html: string; agentScene?: boolean };

const BACKDROP_MOTION_MESSAGE = "openbot-backdrop-motion";
const STATIC_BACKDROP_PAUSE_STYLE =
  "<style>:is(:root,:root::before,:root::after,:root *,:root *::before,:root *::after){animation-play-state:paused!important;transition:none!important}</style>";
const SCRIPTED_BACKDROP_PAUSE_BRIDGE = `<style>:is(:root[data-openbot-ambient-motion-paused],:root[data-openbot-ambient-motion-paused]::before,:root[data-openbot-ambient-motion-paused]::after,:root[data-openbot-ambient-motion-paused] *,:root[data-openbot-ambient-motion-paused] *::before,:root[data-openbot-ambient-motion-paused] *::after){animation-play-state:paused!important}</style><script>(()=>{const parentWindow=window.parent;let paused=false,nextId=1;const nativeRaf=window.requestAnimationFrame.bind(window),nativeCancel=window.cancelAnimationFrame.bind(window),queued=new Map(),active=new Map(),pausedAnims=new Set();const schedule=(id,cb)=>{const nativeId=nativeRaf((time)=>{active.delete(id);if(paused){queued.set(id,cb);return;}cb(time);});active.set(id,nativeId);};window.requestAnimationFrame=(cb)=>{if(typeof cb!=="function")return nativeRaf(cb);const id=nextId++;if(paused)queued.set(id,cb);else schedule(id,cb);return id;};window.cancelAnimationFrame=(id)=>{if(queued.delete(id))return;const nativeId=active.get(id);if(nativeId!==undefined){active.delete(id);nativeCancel(nativeId);}};const setPaused=(next)=>{if(paused===next)return;paused=next;document.documentElement.toggleAttribute("data-openbot-ambient-motion-paused",paused);if(paused){for(const anim of document.getAnimations()){if(anim.playState==="running"){anim.pause();pausedAnims.add(anim);}}}else{for(const anim of pausedAnims){if(anim.playState==="paused")anim.play();}pausedAnims.clear();const pending=[...queued.entries()];queued.clear();for(const [id,cb] of pending)schedule(id,cb);}};window.addEventListener("message",(event)=>{if(event.source!==parentWindow||!event.data||event.data.type!=="${BACKDROP_MOTION_MESSAGE}")return;setPaused(event.data.paused===true);});})();</script>`;

function createDrawsOnCpu(): () => boolean {
  const [drawsOnCpu, setDrawsOnCpu] = createSignal(
    typeof document !== "undefined" && document.documentElement.hasAttribute(DRAWS_ON_CPU_ATTRIBUTE),
  );
  onSettled(() => {
    const sync = () => setDrawsOnCpu(document.documentElement.hasAttribute(DRAWS_ON_CPU_ATTRIBUTE));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributeFilter: [DRAWS_ON_CPU_ATTRIBUTE] });
    return () => observer.disconnect();
  });
  return drawsOnCpu;
}

function BackdropVideo(props: { url: string }) {
  let video: HTMLVideoElement | undefined;
  const reducedMotion = typeof window !== "undefined" ? window.matchMedia?.(REDUCED_MOTION_QUERY) : undefined;
  const ambient = useAmbientMotion();
  const drawsOnCpu = createDrawsOnCpu();
  let moving = true;
  let still = false;
  const sync = () => {
    if (!video) return;
    if ((reducedMotion?.matches ?? false) || document.hidden || !moving || still) video.pause();
    else void video.play().catch(() => undefined);
  };
  createEffect(ambient, (on) => {
    moving = on;
    sync();
  });
  createEffect(
    () => documentStillFaces() || drawsOnCpu(),
    (isStill) => {
      still = isStill;
      sync();
    },
  );
  onSettled(() => {
    reducedMotion?.addEventListener?.("change", sync);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      reducedMotion?.removeEventListener?.("change", sync);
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
  const drawsOnCpu = createDrawsOnCpu();
  const [prefersReduced, setPrefersReduced] = createSignal(
    typeof window !== "undefined" ? prefersReducedMotion() : false,
  );
  onSettled(() => {
    const media = typeof window !== "undefined" ? window.matchMedia?.(REDUCED_MOTION_QUERY) : undefined;
    const sync = () => setPrefersReduced(media?.matches ?? false);
    sync();
    media?.addEventListener?.("change", sync);
    return () => media?.removeEventListener?.("change", sync);
  });
  const staticPage = createMemo(() => props.remoteContent !== true);
  const staticStill = createMemo(() => prefersReduced() || documentStillFaces() || drawsOnCpu());
  const pagePaused = createMemo(() => !ambient() || staticStill());
  let frame: HTMLIFrameElement | undefined;
  const postMotionState = (paused: boolean) => {
    if (staticPage()) return;
    frame?.contentWindow?.postMessage({ type: BACKDROP_MOTION_MESSAGE, paused }, "*");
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
      ? chatVisualStaticFrameUrl(props.source.src, documentColorScheme())
      : chatVisualFrameUrl(props.source.src, theme());
  };
  const pageDocument = (isStatic: boolean) => {
    if (!("html" in props.source)) return undefined;
    if (isStatic) {
      return chatVisualStaticDocument(props.source.html, {
        theme: theme(),
        appearance: documentColorScheme(),
        ...(staticStill() ? { head: STATIC_BACKDROP_PAUSE_STYLE } : {}),
      });
    }
    return chatVisualDocument(props.source.html, {
      theme: theme(),
      appearance: documentColorScheme(),
      head: SCRIPTED_BACKDROP_PAUSE_BRIDGE,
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
