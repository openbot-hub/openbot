import type { AgentApproval, AgentEvent, AttachmentSummary } from "@openbot/contracts/ipc";
import { Bubble, BubbleContent, Button, IconButton, Square } from "@openbot/ui";
import type { JSX } from "@solidjs/web";
import { type ComponentProps, createEffect, createMemo, createSignal, For, onSettled, Show } from "solid-js";
import { PanelResizer } from "../../components/PanelResizer";
import { ProviderModelPicker } from "../../components/ProviderModelPicker";
import { QuestionPromptBubble } from "../../components/QuestionPromptBubble";
import { ScrollEdges } from "../../components/ScrollEdges";
import { TypingDots } from "../../components/TypingDots";
import type { AgentMessage } from "../../data";
import { useText } from "../../text";
import { formatUsageReset } from "../account/account-usage-view";
import { type AgentDockChatVoice, AgentDockComposer, isDockMessage } from "../agent-dock/AgentDockChat";
import type { AttachmentMediaSource } from "../conversation/AttachmentCards";
import { UsageLimitAskCard, type UsageLimitAskCardProps } from "../conversation/BackupModels";
import { ApprovalCard } from "../conversation/ConversationPrompts";
import { MarkdownMessageText } from "../conversation/MarkdownMessageText";
import type { MediaApprovalControls } from "../conversation/MediaApprovalCard";
import type { SendShortcut } from "../conversation/send-shortcut";
import {
  createFileDrag,
  createStudioDrop,
  hasStudioFiles,
  StudioFileButton,
  type StudioFileControls,
  StudioFileRow,
  StudioSentFiles,
} from "./StudioFiles";
import { CHANGE_IDEAS, UNFINISHED_IDEA } from "./starters";

type ProjectPrompt = Extract<AgentEvent, { type: "prompt" }>;

const STEP_TEXT = {
  making: "app.gameStudio.preparing",
  changing: "app.gameStudio.working",
  testing: "app.gameStudio.testing",
} as const;

export type StudioStep = keyof typeof STEP_TEXT;

export type StudioChatSize = { width?: number; height?: number };

export function StudioProjectView(props: {
  id: string;
  name: string;
  player: JSX.Element;
  history?: JSX.Element;
  active: boolean;
  previewOpen: boolean;
  chatSize: StudioChatSize | undefined;
  onResizeChat: (dimension: keyof StudioChatSize, pixels: number | undefined) => void;
  messages: readonly AgentMessage[];
  unsaved: { text: string; files: readonly AttachmentSummary[] } | undefined;
  files: StudioFileControls;
  sending: boolean;
  attachmentMedia?: AttachmentMediaSource | undefined;
  failed: boolean;
  loaded: boolean;
  hasGame: boolean | undefined;
  hasOlder: boolean;
  loadingOlder: boolean;
  working: boolean;
  limit?: { resetsAt: number | null; ask?: UsageLimitAskCardProps | undefined } | undefined;
  step: StudioStep;
  canStop: boolean;
  disabled: boolean;
  draft: string;
  suggestion: string | null;
  focusRequest: number;
  modelPicker: ComponentProps<typeof ProviderModelPicker> | undefined;
  sendShortcut: SendShortcut;
  voice?: AgentDockChatVoice | undefined;
  prompt?: ProjectPrompt | undefined;
  approval?: AgentApproval | undefined;
  media?: MediaApprovalControls | undefined;
  onAnswer: (question: ProjectPrompt, answers: Record<string, string[]>) => Promise<boolean>;
  onApprove: (approval: AgentApproval, decision: "accept" | "decline") => Promise<boolean>;
  onChange: (value: string) => void;
  onIdea: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
  onOpenLink: (url: string) => void;
  onRetry: () => void;
  onOlder: () => Promise<void>;
}) {
  const { t, format } = useText();
  const messages = createMemo(() => props.messages.filter(isDockMessage));
  const waiting = () => props.approval || props.prompt;
  const busy = () => props.working || props.disabled || !!waiting();
  const showIdeas = () =>
    props.loaded && !busy() && !props.draft && !hasStudioFiles(props.files) && !voiceBusy() && messages().length > 0;
  const ideas = createMemo(() => {
    if (props.hasGame === undefined) return [];
    if (!props.hasGame) return [t(UNFINISHED_IDEA)];
    const asked = new Set(messages().flatMap((message) => (message.author === "you" ? [message.body.trim()] : [])));
    return CHANGE_IDEAS.map((idea) => t(idea)).filter((idea) => !asked.has(idea));
  });
  const limitText = () => {
    const reset = formatUsageReset(props.limit?.resetsAt ?? null, { t, format });
    return reset ? t("app.gameStudio.limitReset", { reset }) : t("app.gameStudio.limit");
  };
  const lastMessageId = () => messages().at(-1)?.id;
  const [hintHiddenAt, setHintHiddenAt] = createSignal<string>();
  const hint = () => {
    if (!showIdeas() || hintHiddenAt() === lastMessageId()) return null;
    return props.suggestion ?? ideas().at(-1) ?? null;
  };
  const chips = createMemo(() => ideas().filter((idea) => idea !== hint()));
  const voiceBusy = () => props.voice && props.voice.phase !== "idle";
  const drop = createStudioDrop(
    () => props.disabled,
    (files) => props.files.onAdd(files),
  );
  const fileDrag = createFileDrag();
  let project: HTMLElement | undefined;
  const [space, setSpace] = createSignal({ width: 0, height: 0 });
  function measure() {
    if (!project) return;
    const { clientWidth: width, clientHeight: height } = project;
    setSpace((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
  }
  const limits = createMemo(() => {
    const { width, height } = space();
    if (width > 830) {
      return {
        dimension: "width" as const,
        min: 300,
        max: width - 380,
        initial: Math.round(Math.max(340, Math.min(440, width * 0.34))),
      };
    }
    const min = Math.min(216, Math.floor(height * 0.44));
    const previewHeight = Math.min(height * 0.46, (width * 9) / 16);
    return {
      dimension: "height" as const,
      min,
      max: height - Math.min(136, Math.floor(height / 2)),
      initial: Math.round(height - previewHeight),
    };
  });
  const resizeDimension = () => (props.active && props.previewOpen ? limits().dimension : undefined);
  const chatSize = () => {
    const { dimension, min, max, initial } = limits();
    return Math.max(min, Math.min(max, props.chatSize?.[dimension] ?? initial));
  };
  let log: HTMLDivElement | undefined;
  let follow = true;
  let logWidth = 0;
  let logHeight = 0;
  const scrollToEnd = () => {
    if (log && follow) log.scrollTop = log.scrollHeight;
  };
  onSettled(() => {
    if (!log) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      logWidth = entry.target.clientWidth;
      logHeight = entry.target.clientHeight;
      scrollToEnd();
    });
    observer.observe(log);
    return () => observer.disconnect();
  });
  createEffect(
    () => [
      messages().at(-1)?.id,
      messages().at(-1)?.body,
      props.unsaved,
      props.working,
      props.approval?.requestId,
      props.prompt?.requestId,
    ],
    () => {
      const frame = requestAnimationFrame(scrollToEnd);
      return () => cancelAnimationFrame(frame);
    },
  );
  async function older() {
    if (!log || props.loadingOlder) return;
    const before = log.scrollHeight - log.scrollTop;
    follow = false;
    await props.onOlder();
    requestAnimationFrame(() => {
      if (log?.isConnected) log.scrollTop = log.scrollHeight - before;
    });
  }
  function send() {
    if (busy()) return;
    follow = true;
    props.onSend();
  }
  function sendIdea(idea: string) {
    if (busy()) return;
    follow = true;
    props.onIdea(idea);
  }
  return (
    <div class="studio-workspace">
      <section
        ref={project}
        class="studio-project"
        aria-label={props.name}
        data-file-drag={fileDrag() ? "" : undefined}
        onDragOver={drop.onDragOver}
        onDragLeave={drop.onDragLeave}
        onDrop={drop.onDrop}
        data-stacked={limits().dimension === "height" ? "" : undefined}
        style={{ "--studio-chat-size": `${chatSize()}px` }}
      >
        <div id={`studio-chat-${props.id}`} class="studio-discussion">
          <div
            class="studio-log"
            role="log"
            aria-label={props.name}
            tabindex={0}
            ref={log}
            onScroll={(event) => {
              const el = event.currentTarget;
              if (el.clientWidth !== logWidth || el.clientHeight !== logHeight) return;
              follow = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
            }}
          >
            <Show when={props.hasOlder}>
              <Button
                type="button"
                class="studio-history"
                variant="ghost"
                size="sm"
                disabled={props.loadingOlder}
                onClick={() => void older()}
              >
                {t("conversation.threads.view.loadOlder")}
              </Button>
            </Show>
            <For each={messages()} keyed={(message) => message.id}>
              {(message) => (
                <Bubble
                  class="studio-message"
                  align={message().author === "you" ? "end" : "start"}
                  variant={message().author === "you" ? "secondary" : "muted"}
                  data-error={message().kind === "error" ? "" : undefined}
                >
                  <BubbleContent>
                    <StudioSentFiles files={message().attachments ?? []} media={props.attachmentMedia} />
                    <Show when={message().body.trim()}>
                      <Show when={message().author === "agent"} fallback={<span>{message().body}</span>}>
                        <div class="message-markdown">
                          <MarkdownMessageText
                            body={message().body}
                            agentReply
                            streaming={!!message().streaming}
                            imagesAsLinks
                            agents={[]}
                            onSelectAgent={() => undefined}
                            onOpenLink={props.onOpenLink}
                          />
                        </div>
                      </Show>
                    </Show>
                  </BubbleContent>
                </Bubble>
              )}
            </For>
            <Show when={props.unsaved}>
              {(request) => (
                <Bubble class="studio-message" align="end" variant="secondary">
                  <BubbleContent>
                    <StudioSentFiles files={request().files} media={props.attachmentMedia} />
                    <Show when={request().text}>
                      <span>{request().text}</span>
                    </Show>
                  </BubbleContent>
                </Bubble>
              )}
            </Show>
            <Show when={props.limit?.ask}>{(ask) => <UsageLimitAskCard {...ask()} />}</Show>
            <Show when={props.limit && !props.limit.ask}>
              <Bubble class="studio-message" align="start" variant="muted">
                <BubbleContent>
                  <span role="status">{limitText()}</span>
                </BubbleContent>
              </Bubble>
            </Show>
            <Show when={props.working && !props.limit && !waiting()}>
              <Bubble class="studio-message studio-working" align="start" variant="muted">
                <BubbleContent>
                  <TypingDots class="studio-working-dots" />
                  <span role="status">{t(STEP_TEXT[props.step])}</span>
                </BubbleContent>
              </Bubble>
            </Show>
            <Show when={props.failed}>
              <Button type="button" class="studio-history" variant="secondary" size="sm" onClick={props.onRetry}>
                {t("common.retry")}
              </Button>
            </Show>
            <Show when={!props.loaded && !props.failed}>
              <span class="studio-activity" role="status">
                {t("common.loading")}
              </span>
            </Show>
            <Show when={props.prompt} keyed>
              {(prompt) => (
                <QuestionPromptBubble
                  questions={prompt.questions}
                  onSubmit={(answers) => props.onAnswer(prompt, answers)}
                  onOpenLink={props.onOpenLink}
                />
              )}
            </Show>
            <Show when={props.approval} keyed>
              {(approval) => (
                <ApprovalCard
                  approval={approval}
                  onApprove={() => props.onApprove(approval, "accept")}
                  onReject={() => props.onApprove(approval, "decline")}
                  media={props.media}
                />
              )}
            </Show>
          </div>
          <Show when={showIdeas() && chips().length > 0}>
            <ScrollEdges axis="x" class="studio-ideas-row" label={t("app.gameStudio.ideas")}>
              <ul class="studio-ideas">
                <For each={chips()}>
                  {(idea) => (
                    <li>
                      <Button type="button" variant="outline" size="sm" onClick={() => sendIdea(idea)}>
                        {idea}
                      </Button>
                    </li>
                  )}
                </For>
              </ul>
            </ScrollEdges>
          </Show>
          <div
            class="studio-prompt"
            data-recording={props.voice?.phase === "recording" ? "" : undefined}
            data-dropping={drop.dropping() ? "" : undefined}
          >
            <AgentDockComposer
              chatId={props.id}
              agents={[]}
              draft={props.draft}
              placeholder={t("app.gameStudio.change")}
              suggestion={hint()}
              onDismissSuggestion={() => setHintHiddenAt(lastMessageId())}
              focusRequest={props.focusRequest}
              sendShortcut={props.sendShortcut}
              sending={busy() || props.files.uploads.length > 0}
              hasFiles={props.files.attached.length > 0}
              files={<StudioFileRow files={props.files} sending={props.sending} />}
              disabled={props.disabled}
              onPasteFiles={async (files) => {
                props.files.onAdd(files);
                return undefined;
              }}
              voice={props.voice}
              onDraftChange={props.onChange}
              onSend={send}
              keepActionsDuringVoice
              actions={
                <>
                  <StudioFileButton disabled={props.disabled} onAdd={props.files.onAdd} />
                  <Show when={props.canStop}>
                    <IconButton
                      type="button"
                      variant="secondary"
                      size="icon-sm"
                      label={t("app.gameStudio.stopWork")}
                      onClick={props.onStop}
                    >
                      <Square aria-hidden="true" />
                    </IconButton>
                  </Show>
                  <div class="studio-model">
                    <Show when={props.modelPicker}>
                      {(picker) => (
                        <ProviderModelPicker
                          {...picker()}
                          ariaLabel={t("provider.picker.model")}
                          disabled={busy() || !!voiceBusy()}
                        />
                      )}
                    </Show>
                  </div>
                </>
              }
            />
          </div>
          <Show when={resizeDimension()} keyed>
            {(dimension) => {
              let frame = 0;
              const scheduleMeasure = () => {
                cancelAnimationFrame(frame);
                frame = requestAnimationFrame(measure);
              };
              onSettled(() => {
                measure();
                return () => cancelAnimationFrame(frame);
              });
              const direction = dimension === "width" ? "left" : "bottom";
              const resize = (pixels: number) => props.onResizeChat(dimension, pixels);
              return (
                <PanelResizer
                  class="studio-resizer"
                  label={t("app.gameStudio.resizeChat")}
                  controls={`studio-chat-${props.id}`}
                  direction={direction}
                  value={chatSize()}
                  defaultValue={limits().initial}
                  min={limits().min}
                  max={limits().max}
                  onResize={resize}
                  onResizeEnd={resize}
                  onReset={() => props.onResizeChat(dimension, undefined)}
                  onParentResize={scheduleMeasure}
                />
              );
            }}
          </Show>
        </div>
        <div id={`studio-preview-${props.id}`} class="studio-stage" hidden={!props.previewOpen}>
          {props.player}
        </div>
        {props.history}
      </section>
    </div>
  );
}
