import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GestureStateManager, type PanGestureConfig, usePanGesture } from "react-native-gesture-handler";
import {
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useComposedEventHandler,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import type { EmailRefreshResult } from "@/features/email/model/email-mailbox-store";
import type { LargeTitleScroll } from "@/shared/components/large-title";
import { haptics } from "@/shared/lib/haptics";
import { useReducedMotion } from "@/shared/lib/motion";
import { isAndroid, isIOS } from "@/shared/lib/platform";

const IOS_PULL = 82;
const IOS_HOLD = 68;
const ANDROID_PULL = 98;
const RESULT_MS = 370;

export function useEmailRefresh(
  scroll: LargeTitleScroll,
  enabled: boolean,
  refresh: () => Promise<EmailRefreshResult>,
) {
  const reduced = useReducedMotion();
  const { scrolled } = scroll;
  const [phase, setPhase] = useState<"idle" | "updating" | EmailRefreshResult>("idle");
  const active = useRef(false);
  const pull = useSharedValue(0);
  const locked = useSharedValue(false);
  const hold = useSharedValue(0);
  const shift = useSharedValue(0);

  const reset = useCallback(() => {
    active.current = false;
    setPhase("idle");
    locked.set(false);
  }, [locked]);

  const start = useCallback(
    async (fromPull = false) => {
      if (active.current || !enabled) return;
      active.current = true;
      if (!fromPull) {
        locked.set(true);
        pull.set(1);
        if (isIOS) hold.set(withTiming(IOS_HOLD, { duration: reduced ? 0 : 160 }));
      }
      setPhase("updating");
      void haptics.impact("light");
      try {
        setPhase(await refresh());
      } catch {
        setPhase("failed");
      }
    },
    [enabled, refresh, reduced, locked, pull, hold],
  );

  useEffect(() => {
    if (phase === "idle" || phase === "updating") return;
    const timer = setTimeout(
      () => {
        const duration = reduced ? 0 : 200;
        hold.set(withTiming(0, { duration }));
        pull.set(
          withTiming(0, { duration }, (finished) => {
            if (finished) scheduleOnRN(reset);
          }),
        );
      },
      phase === "superseded" ? 0 : RESULT_MS,
    );
    return () => clearTimeout(timer);
  }, [phase, hold, pull, reduced, reset]);

  const release = useCallback(
    (progress: number, canceled: boolean) => {
      "worklet";
      if (locked.get()) return;
      if (!canceled && enabled && progress >= 1) {
        locked.set(true);
        pull.set(1);
        if (isIOS) hold.set(IOS_HOLD);
        scheduleOnRN(start, true);
      } else if (pull.get() > 0) {
        pull.set(withTiming(0, { duration: reduced ? 0 : 160 }));
      }
    },
    [enabled, hold, locked, pull, reduced, start],
  );

  const rest = scroll.ownsInset ? 0 : -scroll.headerHeight;
  const drag = useAnimatedScrollHandler<{ dragging: boolean }>({
    onBeginDrag: (_, context) => {
      context.dragging = enabled && !locked.get();
    },
    onScroll: (event, context) => {
      if (!context.dragging || locked.get()) return;
      const distance = rest - event.contentOffset.y;
      if (distance > 0 || pull.get() > 0) pull.set(Math.min(1, Math.max(0, distance / IOS_PULL)));
    },
    onEndDrag: (event, context) => {
      if (context.dragging) release((rest - event.contentOffset.y) / IOS_PULL, false);
      context.dragging = false;
    },
  });
  const onScroll = useComposedEventHandler([scroll.onScroll, isIOS ? drag : null]);

  const config = useMemo<PanGestureConfig>(
    () => ({
      enabled: isAndroid && enabled,
      activeOffsetY: 9,
      failOffsetX: [-10, 10],
      failOffsetY: -8,
      maxPointers: 1,
      onTouchesDown: (event) => {
        "worklet";
        if (scrolled.get() > 0 || locked.get()) GestureStateManager.fail(event.handlerTag);
      },
      onUpdate: (event) => {
        "worklet";
        const progress = Math.min(1, Math.max(0, event.translationY / ANDROID_PULL));
        pull.set(progress);
        if (!reduced) shift.set(12 * progress);
      },
      onDeactivate: (event) => {
        "worklet";
        shift.set(withTiming(0, { duration: reduced ? 0 : 160 }));
        release(event.translationY / ANDROID_PULL, event.canceled);
      },
    }),
    [enabled, locked, pull, reduced, release, scrolled, shift],
  );
  const gesture = usePanGesture(config);

  const topSpace = useDerivedValue(() => (hold.get() > 0 ? Math.max(0, hold.get() + Math.min(0, scrolled.get())) : 0));
  const titleOffset = useDerivedValue(() => (pull.get() > 0 ? topSpace.get() + shift.get() - scrolled.get() : 0));
  const listStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: shift.get() }],
  }));

  const titleStyle = useAnimatedStyle(() => ({
    paddingTop: topSpace.get(),
    paddingEnd: isAndroid && pull.get() > 0 ? 62 : 0,
  }));
  return {
    gesture,
    onScroll: isIOS ? onScroll : scroll.onScroll,
    listStyle,
    titleStyle,
    start,
    phase,
    pull,
    titleOffset,
    locked,
  };
}

export type EmailRefresh = ReturnType<typeof useEmailRefresh>;
