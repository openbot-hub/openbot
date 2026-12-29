import { createEffect } from "solid-js";
import { useAmbientMotion } from "../../ambient-motion";
import { documentColorScheme } from "../../document-color-scheme";
import { DRAWS_ON_CPU_ATTRIBUTE, documentStillFaces } from "../../document-rendering";
import { REDUCED_MOTION_QUERY } from "../../utils";
import { CHAT_BACKDROP_BASE, type ChatBackdropScene, paintChatBackdrop } from "./chat-backdrop";

const CELL = 6;
const FRAME_MS = 50;
const STILL_TIME = 42;

export function ChatBackdrop(props: { scene: ChatBackdropScene }) {
  let host: HTMLDivElement | undefined;
  let canvas: HTMLCanvasElement | undefined;
  const ambient = useAmbientMotion();
  let moving = true;
  let stillFaces = false;
  let syncMotion: (() => void) | undefined;
  createEffect(ambient, (on) => {
    moving = on;
    syncMotion?.();
  });
  createEffect(documentStillFaces, (still) => {
    stillFaces = still;
    syncMotion?.();
  });
  createEffect(
    () => ({ scene: props.scene, dark: documentColorScheme() === "dark" }),
    ({ scene, dark }) => {
      const box = host;
      const context = canvas?.getContext("2d");
      if (!box || !canvas || !context) return;
      const element = canvas;
      const reducedMotion = typeof window !== "undefined" ? window.matchMedia?.(REDUCED_MOTION_QUERY) : undefined;
      let drawsOnCpu = document.documentElement.hasAttribute(DRAWS_ON_CPU_ATTRIBUTE);
      const start = performance.now();
      let width = 0;
      let height = 0;
      let visible = true;
      let request = 0;
      let timer = 0;
      let last = Number.NEGATIVE_INFINITY;

      const isStill = () => (reducedMotion?.matches ?? false) || stillFaces || drawsOnCpu;
      const canRun = () => visible && moving && !document.hidden && !isStill();
      const cancelPending = () => {
        if (timer !== 0) {
          window.clearTimeout(timer);
          timer = 0;
        }
        if (request !== 0) {
          window.cancelAnimationFrame(request);
          request = 0;
        }
      };

      const paint = (now: number) => {
        if (width === 0 || height === 0) return;
        const time = isStill() ? STILL_TIME : (now - start) / 1000;
        paintChatBackdrop(context, { scene, width, height, time, dark });
      };
      const tick = (now: number) => {
        request = 0;
        if (!canRun()) return;
        if (now - last >= FRAME_MS) {
          last = now;
          paint(now);
        }
        schedule();
      };
      function schedule(): void {
        if (!canRun()) {
          cancelPending();
          return;
        }
        if (request !== 0 || timer !== 0) return;
        const remaining = FRAME_MS - (performance.now() - last);
        if (remaining > 12) {
          timer = window.setTimeout(() => {
            timer = 0;
            if (!canRun()) return;
            request = window.requestAnimationFrame(tick);
          }, remaining - 8);
          return;
        }
        request = window.requestAnimationFrame(tick);
      }
      const resize = () => {
        const nextWidth = Math.max(1, Math.ceil(box.clientWidth / CELL));
        const nextHeight = Math.max(1, Math.ceil(box.clientHeight / CELL));
        if (nextWidth === width && nextHeight === height) return;
        width = nextWidth;
        height = nextHeight;
        element.width = width;
        element.height = height;
        element.style.width = `${width * CELL}px`;
        element.style.height = `${height * CELL}px`;
        paint(performance.now());
      };
      let wasStill = isStill();
      const motionChanged = () => {
        const nowStill = isStill();
        if (nowStill !== wasStill) {
          wasStill = nowStill;
          paint(performance.now());
        }
        schedule();
      };
      const cpuObserver = new MutationObserver(() => {
        drawsOnCpu = document.documentElement.hasAttribute(DRAWS_ON_CPU_ATTRIBUTE);
        motionChanged();
      });
      cpuObserver.observe(document.documentElement, { attributeFilter: [DRAWS_ON_CPU_ATTRIBUTE] });

      const sizes = new ResizeObserver(resize);
      sizes.observe(box);
      const presence = new IntersectionObserver(([entry]) => {
        visible = entry?.isIntersecting ?? false;
        schedule();
      });
      presence.observe(box);
      reducedMotion?.addEventListener?.("change", motionChanged);
      document.addEventListener("visibilitychange", schedule);
      resize();
      syncMotion = motionChanged;
      schedule();
      return () => {
        syncMotion = undefined;
        cancelPending();
        cpuObserver.disconnect();
        sizes.disconnect();
        presence.disconnect();
        reducedMotion?.removeEventListener?.("change", motionChanged);
        document.removeEventListener("visibilitychange", schedule);
      };
    },
  );
  return (
    <div
      ref={(element) => {
        host = element;
      }}
      class="chat-backdrop"
      style={{ "background-color": CHAT_BACKDROP_BASE[props.scene][documentColorScheme()] }}
      aria-hidden="true"
    >
      <canvas
        ref={(element) => {
          canvas = element;
        }}
      />
    </div>
  );
}
