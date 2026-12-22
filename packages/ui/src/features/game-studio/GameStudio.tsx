import {
  Badge,
  Button,
  buttonVariants,
  Download,
  DropdownMenu,
  Ellipsis,
  Gamepad,
  History,
  IconButton,
  LabelTooltip,
  LabelTooltipTrigger,
  PanelRight,
  Pencil,
  Plus,
  Share2,
  Tabs,
  Trash2,
} from "@openbot/ui";
import type { JSX } from "@solidjs/web";
import { type ComponentProps, createMemo, createSignal, For, Show } from "solid-js";
import { ProviderModelPicker } from "../../components/ProviderModelPicker";
import { useText } from "../../text";
import { type AgentDockChatVoice, AgentDockComposer } from "../agent-dock/AgentDockChat";
import type { SendShortcut } from "../conversation/send-shortcut";
import { TabShape } from "../conversation/TabShape";
import { PageHeader } from "../window/PageHeader";
import controller from "./controller.webp";
import { GameActionsSlot } from "./game-actions-slot";
import { type ShareGame, ShareGameDialog } from "./ShareGameDialog";
import {
  createStudioDrop,
  hasStudioFiles,
  StudioFileButton,
  type StudioFileControls,
  StudioFileRow,
} from "./StudioFiles";
import { DeleteProjectDialog, RenameProjectDialog, type StudioProjectActions } from "./StudioProjectDialogs";
import { StudioProjectTabs, type StudioTabsProps, studioPanelId, studioTabKey } from "./StudioProjectTabs";
import { EXAMPLE_IDEAS, STARTERS } from "./starters";

export function StudioFrame(
  props: Omit<StudioTabsProps, "onRenameTab" | "onDeleteTab"> &
    StudioProjectActions & {
      previewOpen: boolean;
      onTogglePreview: () => void;
      historyOpen: boolean;
      onHistory?: (() => void) | undefined;
      onShare?: ShareGame | undefined;
      onSaveApp?: ((id: string) => void) | undefined;
      renderProject: (id: string | null) => JSX.Element;
    },
) {
  const { t } = useText();
  const hasTabs = () => props.tabs.some((id) => id !== null);
  const panelIds = createMemo(() => [...props.tabs].sort());
  const previewExpanded = () => (props.previewOpen ? "true" : "false");
  const previewLabel = () => t(props.previewOpen ? "app.gameStudio.hidePreview" : "app.gameStudio.showPreview");
  const newLabel = () => t("app.gameStudio.newProject");
  const menuLabel = () => t("chat.actions.more");
  type Project = StudioTabsProps["projects"][number];
  const [menuOpen, setMenuOpen] = createSignal(false);
  const [gameActions, setGameActions] = createSignal<HTMLElement>();
  const [sharing, setSharing] = createSignal<Project>();
  const [renaming, setRenaming] = createSignal<Project>();
  const [deleting, setDeleting] = createSignal<Project>();
  const find = (id: string | null) => props.projects.find((project) => project.id === id);
  const rename = () => (props.onRename ? (id: string) => setRenaming(find(id)) : undefined);
  const remove = () => (props.onDelete ? (id: string) => setDeleting(find(id)) : undefined);
  const canOpenHistory = () => !!props.onHistory && !props.historyOpen;
  const selectedProject = () => find(props.selected);
  return (
    <Tabs.Root as="main" class="studio-page" value={studioTabKey(props.selected)} activationMode="automatic">
      <PageHeader title={t("app.rail.gameStudio")} hideTitle frame="window" class="studio-header">
        <Show when={hasTabs()}>
          <div class="studio-tab-area no-drag">
            <StudioProjectTabs {...props} onRenameTab={rename()} onDeleteTab={remove()} />
            <Show when={props.selected !== null}>
              <IconButton
                type="button"
                class="studio-new"
                size="icon-sm"
                variant="ghost"
                label={newLabel()}
                onClick={() => props.onSelect(null)}
              >
                <Plus aria-hidden="true" />
              </IconButton>
            </Show>
            <TabShape
              selected=".studio-tab[data-selected]"
              sized=".studio-tab-list, .studio-tab"
              scroller=".studio-tab-list"
            />
          </div>
        </Show>
        <Show when={props.selected !== null}>
          <div class="studio-project-actions">
            <div ref={setGameActions} class="studio-game-actions" />
            <DropdownMenu.Root placement="bottom-end" gutter={4} modal={false} onOpenChange={setMenuOpen}>
              <LabelTooltip content={menuLabel()} disabled={menuOpen()}>
                <DropdownMenu.Trigger
                  as={LabelTooltipTrigger}
                  class={buttonVariants({ variant: "ghost", size: "icon-sm", class: "ui-icon-button" })}
                  aria-label={menuLabel()}
                >
                  <Ellipsis aria-hidden="true" />
                </DropdownMenu.Trigger>
              </LabelTooltip>
              <DropdownMenu.Portal>
                <DropdownMenu.Content class="studio-game-menu" aria-label={menuLabel()}>
                  <Show when={canOpenHistory()}>
                    <DropdownMenu.Item onSelectAfterClose={() => props.onHistory?.()}>
                      <History aria-hidden="true" />
                      <span>{t("app.gameStudio.history")}</span>
                    </DropdownMenu.Item>
                  </Show>
                  <Show when={props.onShare}>
                    <DropdownMenu.Item onSelectAfterClose={() => setSharing(selectedProject())}>
                      <Share2 aria-hidden="true" />
                      <span>{t("app.gameStudio.share")}</span>
                    </DropdownMenu.Item>
                  </Show>
                  <Show when={props.onSaveApp}>
                    <DropdownMenu.Item
                      onSelectAfterClose={() => {
                        if (props.selected) props.onSaveApp?.(props.selected);
                      }}
                    >
                      <Download aria-hidden="true" />
                      <span>{t("app.gameStudio.saveApp")}</span>
                    </DropdownMenu.Item>
                  </Show>
                  <Show when={(canOpenHistory() || props.onShare || props.onSaveApp) && (rename() || remove())}>
                    <DropdownMenu.Separator />
                  </Show>
                  <Show when={rename()}>
                    <DropdownMenu.Item onSelectAfterClose={() => setRenaming(selectedProject())}>
                      <Pencil aria-hidden="true" />
                      <span>{t("common.rename")}</span>
                    </DropdownMenu.Item>
                  </Show>
                  <Show when={remove()}>
                    <DropdownMenu.Item
                      class="ui-action-menu-danger"
                      onSelectAfterClose={() => setDeleting(selectedProject())}
                    >
                      <Trash2 aria-hidden="true" />
                      <span>{t("common.delete")}</span>
                    </DropdownMenu.Item>
                  </Show>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
            <Show when={!props.historyOpen}>
              <IconButton
                type="button"
                class="studio-preview-toggle"
                variant="ghost"
                label={previewLabel()}
                aria-expanded={previewExpanded()}
                aria-controls={`studio-preview-${props.selected}`}
                onClick={props.onTogglePreview}
              >
                <PanelRight aria-hidden="true" />
              </IconButton>
            </Show>
          </div>
        </Show>
      </PageHeader>
      <Show when={hasTabs()} fallback={props.renderProject(null)}>
        <For each={panelIds()}>
          {(id) => (
            <Tabs.Content
              forceMount
              value={studioTabKey(id)}
              id={studioPanelId(id)}
              class="studio-tab-panel"
              hidden={props.selected !== id}
              inert={props.selected !== id}
            >
              <GameActionsSlot value={() => (props.selected === id && !props.historyOpen ? gameActions() : undefined)}>
                {props.renderProject(id)}
              </GameActionsSlot>
            </Tabs.Content>
          )}
        </For>
      </Show>
      <Show when={props.onShare && sharing()} keyed>
        {(project) => (
          <ShareGameDialog
            project={project}
            onShare={async (kind, id) => (await props.onShare?.(kind, id)) ?? { kind: "unavailable" }}
            onClose={() => setSharing(undefined)}
          />
        )}
      </Show>
      <Show when={props.onRename && renaming()} keyed>
        {(project) => (
          <RenameProjectDialog
            project={project}
            onRename={async (id, name) => (await props.onRename?.(id, name)) ?? false}
            onClose={() => setRenaming(undefined)}
          />
        )}
      </Show>
      <Show when={props.onDelete && deleting()} keyed>
        {(project) => (
          <DeleteProjectDialog
            project={project}
            onDelete={async (id) => (await props.onDelete?.(id)) ?? false}
            onClose={() => setDeleting(undefined)}
          />
        )}
      </Show>
    </Tabs.Root>
  );
}

export function GameStudio(props: {
  games: StudioTabsProps["projects"];
  onOpenGame: (id: string) => void;
  idea: string;
  files: StudioFileControls;
  focusRequest: number;
  sending: boolean;
  sendShortcut: SendShortcut;
  modelPicker: ComponentProps<typeof ProviderModelPicker> | undefined;
  voice?: AgentDockChatVoice | undefined;
  onDraftChange: (value: string) => void;
  onStart: (idea: string, name: string) => void;
  onSend: () => void;
}) {
  const { t } = useText();
  const idle = () => !props.voice || props.voice.phase === "idle";
  const busy = () => props.sending || !idle();
  const [exampleHidden, setExampleHidden] = createSignal(false);
  const example = () => {
    const idea = EXAMPLE_IDEAS[props.games.length % EXAMPLE_IDEAS.length];
    return idea && !busy() && !exampleHidden() && !hasStudioFiles(props.files) ? t(idea) : null;
  };
  const drop = createStudioDrop(
    () => props.sending,
    (files) => props.files.onAdd(files),
  );
  return (
    <section
      class="studio-body"
      aria-label={t("app.gameStudio.question")}
      onDragOver={drop.onDragOver}
      onDragLeave={drop.onDragLeave}
      onDrop={drop.onDrop}
    >
      <div class="studio-start">
        <img class="studio-controller" src={controller} alt="" draggable={false} />
        <Badge>{t("app.gameStudio.experimental")}</Badge>
        <h1>{t("app.gameStudio.question")}</h1>
        <div
          class="studio-prompt"
          data-recording={props.voice?.phase === "recording" ? "" : undefined}
          data-dropping={drop.dropping() ? "" : undefined}
        >
          <AgentDockComposer
            chatId="game-studio"
            agents={[]}
            draft={props.idea}
            placeholder={t(props.voice ? "app.gameStudio.placeholder" : "app.gameStudio.typeIdea")}
            suggestion={example()}
            onDismissSuggestion={() => setExampleHidden(true)}
            focusRequest={props.focusRequest}
            sendShortcut={props.sendShortcut}
            sending={busy() || props.files.uploads.length > 0}
            hasFiles={props.files.attached.length > 0}
            files={<StudioFileRow files={props.files} sending={props.sending} />}
            disabled={props.sending}
            onPasteFiles={async (files) => {
              props.files.onAdd(files);
              return undefined;
            }}
            voice={props.voice}
            onDraftChange={props.onDraftChange}
            onSend={() => {
              if (!busy()) props.onSend();
            }}
            keepActionsDuringVoice
            actions={
              <>
                <StudioFileButton disabled={props.sending} onAdd={props.files.onAdd} />
                <div class="studio-model">
                  <Show when={props.modelPicker}>
                    {(picker) => (
                      <ProviderModelPicker {...picker()} ariaLabel={t("provider.picker.model")} disabled={busy()} />
                    )}
                  </Show>
                </div>
              </>
            }
          />
        </div>
        <Show when={props.games.length > 0}>
          <h2 id="studio-games-title">{t("app.gameStudio.projects")}</h2>
          <ul class="studio-games" aria-labelledby="studio-games-title">
            <For each={props.games} keyed={(game) => game.id}>
              {(game) => (
                <li>
                  <Button
                    type="button"
                    variant="outline"
                    class="studio-game"
                    title={game().name}
                    onClick={() => props.onOpenGame(game().id)}
                  >
                    <Gamepad aria-hidden="true" />
                    <span dir="auto">{game().name}</span>
                  </Button>
                </li>
              )}
            </For>
          </ul>
        </Show>
        <h2>{t("app.gameStudio.starters")}</h2>
        <div class="studio-starters">
          <For each={STARTERS}>
            {(starter) => (
              <Button
                type="button"
                variant="ghost"
                class="studio-starter"
                disabled={busy() || props.files.uploads.length > 0}
                onClick={() => props.onStart(t(starter.idea), t(starter.name))}
              >
                <span class="studio-scene" data-scene={starter.scene} />
                <span class="studio-starter-name">{t(starter.name)}</span>
              </Button>
            )}
          </For>
        </div>
      </div>
    </section>
  );
}
