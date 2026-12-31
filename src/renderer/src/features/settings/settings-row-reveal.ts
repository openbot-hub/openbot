import type { AppTextKey } from "@openbot/i18n";
import { waitForSettingRow } from "@openbot/ui/features/conversation/agent-setting-links";
import { type SpotlightOptions, spotlight } from "@openbot/ui/spotlight";

export interface SettingsRowTarget {
  anchor: AppTextKey;
  tab?: string | undefined;
}

function findSettingsRow(root: HTMLElement, { anchor, tab }: SettingsRowTarget): HTMLElement | null {
  const row = `[data-settings-row="${anchor}"]`;
  const selector: string = tab ? `.settings-modal-tab-panel[data-tab="${tab}"] ${row}` : row;
  const found = root.querySelector<HTMLElement>(selector);
  return found?.closest<HTMLElement>(".settings-modal-card > *") ?? found;
}

export function showSettingsRow(root: HTMLElement, row: SettingsRowTarget, mark: (row: HTMLElement) => void): boolean {
  const target = findSettingsRow(root, row);
  if (!target) return false;
  if (target.getAttribute("role") === "tab") {
    target.scrollIntoView({ block: "nearest" });
    requestAnimationFrame(() => target.focus({ preventScroll: true }));
    return true;
  }
  for (let details = target.closest("details"); details; details = details.parentElement?.closest("details") ?? null) {
    details.open = true;
  }
  target.scrollIntoView({ block: "center" });
  mark(target);
  const control =
    target.tagName === "SUMMARY"
      ? target
      : target.querySelector<HTMLElement>("summary, button, input, select, [tabindex]");
  control?.focus({ preventScroll: true });
  return true;
}

export function spotlightSettingsRow(
  root: HTMLElement,
  target: SettingsRowTarget,
  suggestedBy: SpotlightOptions | undefined,
): (() => void) | undefined {
  const show = () =>
    showSettingsRow(root, target, () => {
      spotlight(() => findSettingsRow(root, target), suggestedBy);
    });
  return show() ? undefined : waitForSettingRow(root, show);
}
