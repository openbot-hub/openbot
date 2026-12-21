import { Platform, useWindowDimensions } from "react-native";

// The iOS vertical bar edge needs expo-status-bar APIs that SDK 55 does not ship. It is an iOS 26 feature,
// so it is never shown on iOS 15.
export function useVerticalBarShown(): boolean {
  return false;
}

export function useDuoWindow(): boolean {
  const { width, height } = useWindowDimensions();
  return Platform.OS === "ios" && !Platform.isPad && Math.min(width, height) / Math.max(width, height) > 0.6;
}
