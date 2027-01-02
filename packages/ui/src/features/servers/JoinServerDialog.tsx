import { INPUT_LIMITS } from "@openbot/contracts/input-limits";
import { isNeverExpiringInvite } from "@openbot/contracts/invite-links";
import type { InvitePreview, JoinServerInput } from "@openbot/contracts/ipc";
import type { AppFormat, AppTranslate } from "@openbot/i18n";
import {
  Alert,
  AlertContent,
  AlertDescription,
  AlertIcon,
  AlertTitle,
  ArrowRight,
  Button,
  Dialog,
  ErrorReference,
  Field,
  Heading,
  IconButton,
  Input,
  OctagonX,
  ServerPlushLogo,
  Text,
  X,
} from "@openbot/ui";
import { motionDuration, prefersReducedMotion } from "@openbot/ui/utils";
import type { UserErrorDetails } from "@openbot/user-errors";
import { createEffect, createSignal, flush, onCleanup, onSettled, Show, untrack } from "solid-js";
import inviteBridge from "../../assets/servers/invite-bridge.webp";
import { useText } from "../../text";

interface JoinServerDialogProps {
  inviteUrl: string;
  onClose: () => void;
  onPreview: (input: JoinServerInput) => Promise<InvitePreview>;
  onJoin: (input: JoinServerInput) => Promise<void>;
}

type DialogPhase = "idle" | "previewing" | "joining";

const INVITE_URL_PLACEHOLDER = "https://openbot.run/join?…";
const PASTE_INPUT_TYPES = new Set(["insertFromPaste", "insertFromDrop"]);

export function JoinServerDialog(props: JoinServerDialogProps) {
  const { t, format, errorDetails } = useText();
  const [inviteUrl, setInviteUrl] = createSignal(untrack(() => props.inviteUrl));
  const [preview, setPreview] = createSignal<InvitePreview | null>(null);
  const [phase, setPhase] = createSignal<DialogPhase>("idle");
  const [error, setError] = createSignal<UserErrorDetails | null>(null);
  const [rendered, setRendered] = createSignal(true);
  const [opened, setOpened] = createSignal(false);
  const [closing, setClosing] = createSignal(false);
  let inviteInput: HTMLInputElement | undefined;
  let joinButton: HTMLButtonElement | undefined;
  let openFrame: number | undefined;
  let closeTimer: number | undefined;
  let currentReview = 0;

  const locked = () => phase() === "joining" || closing();
  const previewError = () => (preview() ? null : error());
  const joinError = () => (preview() ? error() : null);
  const dialogTitle = () => preview()?.serverName ?? t("server.join.title");
  const dialogDescription = () => {
    const item = preview();
    return item ? t("server.join.verifiedFrom", { hostname: item.apiHostname }) : t("server.join.pasteToContinue");
  };

  onSettled(() => {
    openFrame = window.requestAnimationFrame(() => {
      openFrame = undefined;
      setOpened(true);
    });
    if (inviteUrl().trim()) void reviewInvite(inviteUrl());
  });

  onCleanup(() => {
    currentReview += 1;
    if (openFrame !== undefined) window.cancelAnimationFrame(openFrame);
    if (closeTimer !== undefined) window.clearTimeout(closeTimer);
  });

  createEffect(preview, focusStep);

  function focusStep(): void {
    (untrack(preview) ? joinButton : inviteInput)?.focus({ preventScroll: true });
  }

  function changeInvite(value: string, pasted = false): void {
    currentReview += 1;
    setInviteUrl(value);
    setPreview(null);
    setError(null);
    setPhase("idle");
    if (pasted) void reviewInvite(value);
  }

  async function reviewInvite(value: string): Promise<void> {
    const normalizedInviteUrl = value.trim();
    if (locked() || !normalizedInviteUrl) return;
    currentReview += 1;
    const review = currentReview;
    setPhase("previewing");
    setError(null);
    try {
      const item = await props.onPreview({ inviteUrl: normalizedInviteUrl });
      if (review !== currentReview) return;
      setPreview(item);
    } catch (cause) {
      if (review !== currentReview) return;
      setError(errorDetails(cause, t("server.join.verifyFailed")));
    }
    setPhase("idle");
  }

  async function join(): Promise<void> {
    const normalizedInviteUrl = inviteUrl().trim();
    if (phase() !== "idle" || closing() || !normalizedInviteUrl) return;
    setPhase("joining");
    setError(null);
    try {
      await props.onJoin({ inviteUrl: normalizedInviteUrl });
      setPhase("idle");
      startClose();
    } catch (cause) {
      setError(errorDetails(cause, t("server.join.joinFailed")));
      setPhase("idle");
    }
  }

  function requestClose(): void {
    if (locked()) return;
    currentReview += 1;
    startClose();
  }

  function startClose(): void {
    setClosing(true);
    setOpened(false);
    closeTimer = window.setTimeout(
      () => {
        closeTimer = undefined;
        setClosing(false);
        setRendered(false);
        props.onClose();
      },
      prefersReducedMotion() ? 0 : motionDuration("--modal-close-dur", 150),
    );
  }

  return (
    <Dialog.Root open={rendered()} onOpenChange={(open) => !open && requestClose()}>
      <Dialog.Portal>
        <Dialog.Overlay class="join-server-backdrop" data-motion={closing() ? "closing" : "open"}>
          <Dialog.Content
            as="section"
            class={`server-invite-dialog t-modal${closing() ? " is-closing" : opened() ? " is-open" : ""}`}
            aria-busy={phase() !== "idle" || closing() ? "true" : undefined}
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              queueMicrotask(focusStep);
            }}
          >
            <Dialog.Title class="sr-only">{dialogTitle()}</Dialog.Title>
            <Dialog.Description class="sr-only">{dialogDescription()}</Dialog.Description>

            <IconButton
              class="server-invite-close"
              label={t("common.close")}
              tooltip={t("common.close")}
              variant="ghost"
              disabled={locked()}
              data-cuelume-tap="close"
              onClick={requestClose}
            >
              <X />
            </IconButton>

            <div class="server-invite-art" aria-hidden="true">
              <img src={inviteBridge} alt="" draggable={false} />
            </div>

            <form
              class="server-invite-form"
              onSubmit={(event) => {
                event.preventDefault();
                if (preview()) void join();
                else void reviewInvite(inviteUrl());
              }}
            >
              <Show
                when={preview()}
                fallback={
                  <>
                    <header class="server-invite-header">
                      <Heading as="h2">{t("server.join.title")}</Heading>
                      <Text as="p">{t("server.join.description")}</Text>
                    </header>
                    <Field
                      class={`t-input-wrap${previewError() ? " is-error" : ""}`}
                      label={t("server.join.inviteLink")}
                      htmlFor="join-server-invite-url"
                      error={
                        previewError() ? (
                          <>
                            <span class="t-error-msg">{previewError()?.message}</span>
                            <ErrorReference reference={previewError()?.reference} />
                          </>
                        ) : undefined
                      }
                    >
                      <Input
                        ref={(element) => (inviteInput = element)}
                        id="join-server-invite-url"
                        class={`server-invite-link t-input${previewError() ? " is-error is-shaking" : ""}`}
                        type="text"
                        inputmode="url"
                        autocomplete="off"
                        placeholder={INVITE_URL_PLACEHOLDER}
                        value={inviteUrl()}
                        onInput={(event) =>
                          flush(() => changeInvite(event.currentTarget.value, PASTE_INPUT_TYPES.has(event.inputType)))
                        }
                        maxlength={INPUT_LIMITS.inviteUrl}
                        spellcheck={false}
                        disabled={closing()}
                        required
                      />
                    </Field>
                    <Show when={inviteUrl().trim()}>
                      <footer class="server-invite-actions">
                        <Button
                          class="server-invite-submit"
                          type="submit"
                          loading={phase() === "previewing"}
                          loadingLabel={t("server.join.checking")}
                          disabled={closing()}
                        >
                          {t("server.join.review")}
                        </Button>
                      </footer>
                    </Show>
                  </>
                }
              >
                {(item) => (
                  <>
                    <header class="server-invite-header">
                      <ServerPlushLogo seed={item().serverId} appearance={item().appearance} />
                      <Text as="p">{t("server.join.invitedToJoin")}</Text>
                      <Heading as="h2">{item().serverName}</Heading>
                      <Text as="p">{inviteTerms(item(), t, format)}</Text>
                      <Show when={item().emailBound}>
                        <Text as="p">{t("server.join.emailBound")}</Text>
                      </Show>
                      <Text as="p" class="server-invite-host">
                        {t("server.join.verifiedFrom", { hostname: item().apiHostname })}
                      </Text>
                    </header>

                    <Show when={joinError()}>
                      {(failure) => (
                        <Alert class="server-invite-alert t-input is-shaking" tone="danger" role="alert">
                          <AlertIcon>
                            <OctagonX />
                          </AlertIcon>
                          <AlertContent>
                            <AlertTitle>{t("server.join.connectionFailed")}</AlertTitle>
                            <AlertDescription>{failure().message}</AlertDescription>
                            <ErrorReference reference={failure().reference} />
                          </AlertContent>
                        </Alert>
                      )}
                    </Show>

                    <footer class="server-invite-actions">
                      <Button type="button" variant="ghost" disabled={locked()} onClick={() => changeInvite("")}>
                        {t("server.join.useAnother")}
                      </Button>
                      <Button
                        ref={(element) => (joinButton = element)}
                        class="server-invite-submit"
                        type="submit"
                        loading={phase() === "joining"}
                        loadingLabel={t("common.connecting")}
                        disabled={closing()}
                      >
                        {t("server.join.submit")}
                        <ArrowRight />
                      </Button>
                    </footer>
                  </>
                )}
              </Show>
            </form>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function inviteTerms(preview: InvitePreview, t: AppTranslate, format: AppFormat): string {
  const role = preview.role === "admin" ? t("server.join.asAdmin") : t("server.join.asMember");
  const expiresAt = new Date(preview.expiresAt);
  if (preview.permanent || isNeverExpiringInvite(preview.expiresAt) || Number.isNaN(expiresAt.getTime())) return role;
  const date = format.date(expiresAt, { dateStyle: "medium" }).replaceAll(" ", "\u00a0");
  return `${role} ${t("server.join.expiresOn", { date })}`;
}

interface InvitePreviewCardProps {
  preview: InvitePreview;
  accountEmail: string;
}

export function InvitePreviewCard(props: InvitePreviewCardProps) {
  const { t, format } = useText();
  return (
    <section class="join-server-preview" data-variant="embedded" aria-label={t("server.join.verifiedInvitation")}>
      <div class="join-server-preview-signal" aria-hidden="true">
        <i />
        <span />
      </div>
      <div class="join-server-preview-heading">
        <span class="join-server-verified">{t("server.join.verifiedHost")}</span>
        <strong>{props.preview.serverName}</strong>
        <small>{props.preview.apiHostname}</small>
      </div>
      <dl>
        <div>
          <dt>{t("server.join.access")}</dt>
          <dd>{inviteRole(props.preview, t)}</dd>
        </div>
        <div>
          <dt>{t("server.join.expires")}</dt>
          <dd>{inviteExpiry(props.preview, t, format)}</dd>
        </div>
        <div>
          <dt>{t("server.join.account")}</dt>
          <dd>{props.accountEmail}</dd>
        </div>
      </dl>
      <Show when={props.preview.emailBound}>
        <p>{t("server.join.emailBound")}</p>
      </Show>
    </section>
  );
}

function inviteRole(preview: InvitePreview, t: AppTranslate): string {
  return preview.role === "admin" ? t("server.role.admin") : t("server.role.member");
}

function inviteExpiry(preview: InvitePreview, t: AppTranslate, format: AppFormat): string {
  return preview.permanent || isNeverExpiringInvite(preview.expiresAt)
    ? t("server.join.never")
    : formatInviteDate(preview.expiresAt, t, format);
}

function formatInviteDate(value: string, t: AppTranslate, format: AppFormat): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? t("server.join.unknownDate")
    : format.date(date, { dateStyle: "medium", timeStyle: "short" });
}
