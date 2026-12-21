import { Toggle } from "@expo/ui/swift-ui";
import { disabled as disabledModifier, type ModifierConfig, tint } from "@expo/ui/swift-ui/modifiers";
import { useMemo } from "react";
import { useCSSVariable } from "uniwind";

// Same props as the SDK 58 `@expo/ui` Switch. SDK 55 has no cross-platform Switch export, so this wraps SwiftUI Toggle.
export type SwitchProps = {
  value: boolean;
  onValueChange: (value: boolean) => void;
  label?: string;
  disabled?: boolean;
  testID?: string;
  modifiers?: ModifierConfig[];
};

export function AppSwitch({ value, onValueChange, label, disabled, testID, modifiers }: SwitchProps) {
  const accent = String(useCSSVariable("--openbot-accent"));
  const tinted = useMemo(
    () => [...(disabled ? [disabledModifier(true)] : []), tint(accent), ...(modifiers ?? [])],
    [accent, disabled, modifiers],
  );
  return <Toggle isOn={value} onIsOnChange={onValueChange} label={label} testID={testID} modifiers={tinted} />;
}
