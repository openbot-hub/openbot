import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const HOLD_MS = 80;

export function useHoldToLoad(onHeld?: () => void) {
  const [held, setHeld] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const cancel = useCallback(() => clearTimeout(timer.current), []);
  useEffect(() => cancel, [cancel]);
  useEffect(() => {
    if (held) onHeld?.();
  }, [held, onHeld]);
  const touchHandlers = useMemo(
    () => ({
      onTouchStart: () => {
        cancel();
        timer.current = setTimeout(() => setHeld(true), HOLD_MS);
      },
      onTouchEnd: cancel,
      onTouchCancel: cancel,
    }),
    [cancel],
  );
  return { held, touchHandlers };
}
