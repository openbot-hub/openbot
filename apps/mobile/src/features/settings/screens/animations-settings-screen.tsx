import { useUniwind } from "uniwind";
import { AnimationsSections } from "@/features/settings/components/animations-sections";
import { SettingsContent } from "@/features/settings/components/settings-content";

export function AnimationsSettingsScreen() {
  const { theme } = useUniwind();
  return (
    <SettingsContent>
      <AnimationsSections dark={theme === "dark"} />
    </SettingsContent>
  );
}
