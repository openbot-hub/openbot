// Hook wrappers over the react-native-gesture-handler 2.x builder API (installed in SDK 55).
// They keep the shape of the earlier v3 hooks: a config object with manualActivation, block,
// requireToFail and the touch/activate/update/finalize callbacks.
import { useMemo } from "react";
import { Gesture, type PanGesture } from "react-native-gesture-handler";

type PanBuilder = ReturnType<typeof Gesture.Pan>;
type TouchHandler = Parameters<PanBuilder["onTouchesDown"]>[0];
type ActivateHandler = Parameters<PanBuilder["onStart"]>[0];
type UpdateHandler = Parameters<PanBuilder["onUpdate"]>[0];
type DeactivateHandler = Parameters<PanBuilder["onEnd"]>[0];
type FinalizeHandler = Parameters<PanBuilder["onFinalize"]>[0];

export type PanGestureConfig = {
  manualActivation?: boolean;
  block?: PanGesture;
  requireToFail?: PanGesture;
  onTouchesDown?: TouchHandler;
  onTouchesMove?: TouchHandler;
  onActivate?: ActivateHandler;
  onUpdate?: UpdateHandler;
  onDeactivate?: DeactivateHandler;
  onFinalize?: FinalizeHandler;
};

export type { PanGesture };

export function buildPanGesture(config: PanGestureConfig): PanGesture {
  let gesture = Gesture.Pan().manualActivation(config.manualActivation ?? false);
  if (config.block) gesture = gesture.blocksExternalGesture(config.block);
  if (config.requireToFail) gesture = gesture.requireExternalGestureToFail(config.requireToFail);
  if (config.onTouchesDown) gesture = gesture.onTouchesDown(config.onTouchesDown);
  if (config.onTouchesMove) gesture = gesture.onTouchesMove(config.onTouchesMove);
  if (config.onActivate) gesture = gesture.onStart(config.onActivate);
  if (config.onUpdate) gesture = gesture.onUpdate(config.onUpdate);
  if (config.onDeactivate) gesture = gesture.onEnd(config.onDeactivate);
  if (config.onFinalize) gesture = gesture.onFinalize(config.onFinalize);
  return gesture;
}

export function usePanGesture(config: PanGestureConfig): PanGesture {
  return useMemo(() => buildPanGesture(config), [config]);
}

export function useSimultaneousGestures(...gestures: PanGesture[]) {
  return useMemo(() => Gesture.Simultaneous(...gestures), [gestures]);
}
