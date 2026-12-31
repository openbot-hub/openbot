import type { BrowserServerComputer } from "@openbot/contracts/ipc";
import { useState } from "react";
import { useUniwind } from "uniwind";
import { useBrowserServerComputer } from "@/features/servers/model/use-browser-server-computer";
import { useBrowserComputerName } from "@/features/servers/model/use-server-browser-proxies";
import { SettingsRow, SettingsSection } from "@/features/settings/components/settings-content";
import { SettingsSwitch } from "@/features/settings/components/settings-controls";
import { haptics } from "@/shared/lib/haptics";
import { useSaveFailure } from "@/shared/lib/save-failure";
import { useText } from "@/shared/lib/text";

export function BrowserServerComputerSection({ serverId }: { serverId: string }) {
  const { t, errorMessage } = useText();
  const { theme } = useUniwind();
  const computerName = useBrowserComputerName();
  const { state, stop } = useBrowserServerComputer(serverId);
  const { failure, fail, clear } = useSaveFailure();
  const [stopping, setStopping] = useState(false);
  if (!state) return null;

  function status(computer: BrowserServerComputer | null): string {
    if (!computer) return t("mobile.agent.browserComputer.desktopOnly");
    const name = computerName(computer);
    return computer.online
      ? t("mobile.agent.browserComputer.online", { computer: name })
      : t("mobile.agent.browserComputer.offline", { computer: name });
  }

  function turnOff(): void {
    if (stopping) return;
    setStopping(true);
    clear();
    stop()
      .then(() => haptics.notification("success"))
      .catch((cause: unknown) => fail(cause, errorMessage(cause, t("mobile.agent.browserComputer.failed"))))
      .finally(() => setStopping(false));
  }

  return (
    <SettingsSection footer={status(state.computer)} failure={failure}>
      <SettingsRow>
        <SettingsSwitch
          value={state.computer !== null && !stopping}
          disabled={state.computer === null || stopping}
          label={
            state.computer && !state.computer.mine
              ? t("mobile.agent.browserComputer.memberLabel")
              : t("mobile.agent.browserComputer.label")
          }
          dark={theme === "dark"}
          onValueChange={(on) => {
            if (!on) turnOff();
          }}
        />
      </SettingsRow>
    </SettingsSection>
  );
}
