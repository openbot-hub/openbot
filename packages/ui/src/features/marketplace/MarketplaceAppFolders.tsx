import { ONEDRIVE_MAX_FOLDERS, oneDriveFolderList } from "@openbot/contracts/onedrive-mcp";
import {
  Alert,
  AlertContent,
  AlertDescription,
  AlertIcon,
  Button,
  Field,
  ItemGroup,
  SettingsSection,
  Textarea,
  TriangleAlert,
} from "@openbot/ui";
import { useText } from "@openbot/ui/text";
import { createMemo, createSignal, For, Show } from "solid-js";
import type { MarketplaceApp, MarketplaceAppAccount, MarketplaceModel } from "./marketplace-model";

const FOLDER_PLACEHOLDER = "/Documents/Projects";

type PluginApp = Extract<MarketplaceApp, { kind: "plugin" }>;

function AccountFolders(props: {
  model: MarketplaceModel;
  app: PluginApp;
  account: MarketplaceAppAccount;
  named: boolean;
}) {
  const { t } = useText();
  const saved = createMemo(() => (props.account.folders ?? []).join("\n"));
  const [text, setText] = createSignal(() => saved());
  const list = createMemo(() => oneDriveFolderList(text()));
  const error = () => {
    const current = list();
    if (current.invalid === "path") return t("marketplace.app.folders.invalid", { folder: current.path });
    if (current.invalid === "count") return t("marketplace.app.folders.tooMany", { limit: ONEDRIVE_MAX_FOLDERS });
    return undefined;
  };
  const unchanged = () => list().folders?.join("\n") === saved();
  const busy = () => props.model.appBusy(props.app.id);
  const save = () => {
    const { folders } = list();
    if (!folders || unchanged() || busy()) return;
    void props.model.setAccountFolders?.(props.app, props.account.id, folders);
  };
  return (
    <form
      class="integration-card-body"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <Show when={!saved()}>
        <Alert tone="warning" role="note">
          <AlertIcon>
            <TriangleAlert />
          </AlertIcon>
          <AlertContent>
            <AlertDescription>{t("marketplace.app.folders.none")}</AlertDescription>
          </AlertContent>
        </Alert>
      </Show>
      <Field
        label={
          props.named
            ? t("marketplace.app.folders.labelOf", { name: props.account.name })
            : t("marketplace.app.folders.label")
        }
        description={t("marketplace.app.folders.hint")}
        error={error()}
      >
        <Textarea rows={3} value={text()} placeholder={FOLDER_PLACEHOLDER} spellcheck={false} onValueChange={setText} />
      </Field>
      <div>
        <Button type="submit" size="sm" disabled={busy() || Boolean(error()) || unchanged()}>
          {t("common.save")}
        </Button>
      </div>
    </form>
  );
}

export function AppFoldersSection(props: {
  model: MarketplaceModel;
  app: PluginApp;
  accounts: readonly MarketplaceAppAccount[];
}) {
  const { t } = useText();
  const rows = () =>
    props.model.canConnectApps() && props.model.setAccountFolders
      ? props.accounts.filter((account) => account.folders !== undefined)
      : [];
  return (
    <Show when={rows().length > 0}>
      <SettingsSection title={t("marketplace.app.folders.title")}>
        <ItemGroup class="settings-modal-card">
          <For each={rows()} keyed={(account) => account.id}>
            {(account) => (
              <AccountFolders model={props.model} app={props.app} account={account()} named={rows().length > 1} />
            )}
          </For>
        </ItemGroup>
      </SettingsSection>
    </Show>
  );
}
