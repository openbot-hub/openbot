import { Switch as ComposeSwitch, Row, Text } from "@expo/ui/jetpack-compose";
import { fillMaxWidth, toggleable, weight } from "@expo/ui/jetpack-compose/modifiers";
import { useCSSVariable } from "uniwind";
import type { SwitchProps } from "./app-switch";

export function AppSwitch({ value, onValueChange, label, disabled, modifiers }: SwitchProps) {
  const accent = String(useCSSVariable("--openbot-accent"));
  const onAccent = String(useCSSVariable("--openbot-text-on-accent"));
  const disabledAccent = /^#[0-9a-f]{6}$/i.test(accent) ? `${accent}61` : accent;
  const labeled = label != null;
  const toggle = (
    <ComposeSwitch
      value={value}
      onCheckedChange={labeled ? undefined : onValueChange}
      enabled={!disabled}
      colors={{
        checkedTrackColor: accent,
        checkedBorderColor: accent,
        checkedThumbColor: onAccent,
        disabledCheckedTrackColor: disabledAccent,
        disabledCheckedBorderColor: disabledAccent,
        disabledCheckedThumbColor: onAccent,
      }}
      modifiers={[...(modifiers ?? [])]}
    />
  );
  if (!labeled) return toggle;
  return (
    <Row
      verticalAlignment="center"
      horizontalArrangement={{ spacedBy: 8 }}
      modifiers={[
        fillMaxWidth(),
        toggleable(value, () => !disabled && onValueChange(!value), { role: "switch" }),
      ]}
    >
      <Text modifiers={[weight(1)]}>{label}</Text>
      {toggle}
    </Row>
  );
}
