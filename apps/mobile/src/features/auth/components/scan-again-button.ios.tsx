import { Button, Host } from "@expo/ui/swift-ui";
import { buttonStyle, controlSize, foregroundStyle } from "@expo/ui/swift-ui/modifiers";
import { isLiquidGlassAvailable } from "expo-glass-effect";

import { haptics } from "@/shared/lib/haptics";
import type { ScanAgainButtonProps } from "./scan-again-button";

export function ScanAgainButton({ label, onPress }: ScanAgainButtonProps) {
  return (
    <Host matchContents colorScheme="dark">
      <Button
        label={label}
        systemImage="arrow.clockwise"
        onPress={() => {
          void haptics.impact("soft");
          onPress();
        }}
        modifiers={[
          buttonStyle(isLiquidGlassAvailable() ? "glass" : "bordered"),
          controlSize("large"),
          foregroundStyle("#ffffff"),
        ]}
      />
    </Host>
  );
}
