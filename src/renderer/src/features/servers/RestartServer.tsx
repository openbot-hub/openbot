import { RestartServerDialog } from "@openbot/ui/features/servers/RestartServerDialog";
import { useServerSettings } from "./server-settings";
import { useServers } from "./servers-context";

export function RestartServer() {
  const { servers } = useServers();
  const { restartConfirmServer, restartRestoreTarget, cancelRestartServer, restartConfirmedServer } =
    useServerSettings();
  return (
    <RestartServerDialog
      server={restartConfirmServer()}
      servers={servers()}
      onClose={cancelRestartServer}
      onRestart={restartConfirmedServer}
      restoreFocusTarget={restartRestoreTarget()}
    />
  );
}
