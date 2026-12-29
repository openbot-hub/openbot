import { needsMicrosoftSignIn } from "@openbot/contracts/ipc";
import { Button, CircleAlert, Dialog, IconButton, Lock, X } from "@openbot/ui";
import { useText } from "@openbot/ui/text";
import { createSignal, For, onCleanup, Show, untrack } from "solid-js";
import { McpSignInRelayControls } from "../settings/McpSignInPage";
import type { EmailModel, EmailSignInRelay } from "./email-model";
import type { EmailViewState } from "./email-state";

export function EmailMicrosoftSignIn(props: { model: EmailModel; address: string; onDone?: (() => void) | undefined }) {
  const { t } = useText();
  const [signingIn, setSigningIn] = createSignal(false);
  const [relay, setRelay] = createSignal<EmailSignInRelay | null>(null);
  const [error, setError] = createSignal("");
  let run = 0;
  let stop: (() => void) | undefined;

  const cancel = () => {
    run += 1;
    stop?.();
    stop = undefined;
    setSigningIn(false);
    setRelay(null);
  };
  const connected = () =>
    props.model.data.overview?.accounts.some(
      (account) => account.address.toLowerCase() === props.address.toLowerCase() && !needsMicrosoftSignIn(account),
    ) === true;
  onCleanup(() => {
    run += 1;
    if (!untrack(connected)) stop?.();
  });

  const signIn = async () => {
    const current = ++run;
    let reachable = false;
    setError("");
    setSigningIn(true);
    const failure = await props.model.signIn(props.address, (next) => {
      const first = !reachable;
      reachable = true;
      if (current !== run) {
        if (first) next.cancel();
        return;
      }
      stop = next.cancel;
      setRelay(() => next);
    });
    if (current !== run) return;
    stop = undefined;
    setSigningIn(false);
    setRelay(null);
    if (failure === null) props.onDone?.();
    else setError(failure);
  };

  return (
    <div class="email-microsoft">
      <Show
        when={signingIn()}
        fallback={
          <>
            <Show when={error()}>
              <p class="email-connect-error" role="alert">
                {error()}
              </p>
            </Show>
            <Button type="button" onClick={() => void signIn()}>
              <Lock aria-hidden="true" />
              {t("email.signIn.microsoft")}
            </Button>
          </>
        }
      >
        <p class="email-connect-hint" role="status">
          {t("email.signIn.waiting")}
        </p>
        <Show when={relay()?.page}>
          {(page) => (
            <McpSignInRelayControls
              page={page()}
              onOpen={() => relay()?.open()}
              onPaste={async (address) => relay()?.paste(address)}
            />
          )}
        </Show>
        <Button type="button" variant="ghost" onClick={cancel}>
          {t("mcp.panel.cancelSignIn")}
        </Button>
      </Show>
    </div>
  );
}

export function EmailSignInNotice(props: { view: EmailViewState }) {
  const { t } = useText();
  const [address, setAddress] = createSignal<string | null>(null);
  const ended = () => {
    const shown = props.view.allInboxes() ? null : props.view.scopeAccount()?.id;
    return props.view
      .accounts()
      .filter((account) => needsMicrosoftSignIn(account) && (shown === null || account.id === shown));
  };
  return (
    <>
      <For each={ended()} keyed={(account) => account.id}>
        {(account) => (
          <div class="email-sign-in-notice" role="status">
            <CircleAlert aria-hidden="true" />
            <span>{t("email.signIn.ended", { address: account().address })}</span>
            <Show when={props.view.model.canManage}>
              <Button type="button" size="sm" variant="outline" onClick={() => setAddress(account().address)}>
                {t("email.signIn.again")}
              </Button>
            </Show>
          </div>
        )}
      </For>
      <Show when={address()} keyed>
        {(open) => (
          <Dialog.Root
            open
            onOpenChange={(next) => {
              if (!next) setAddress(null);
            }}
          >
            <Dialog.Portal>
              <Dialog.Overlay class="ui-confirm-dialog-overlay">
                <Dialog.Content as="section" class="ui-dialog-content ui-confirm-dialog email-account-dialog">
                  <header class="email-account-dialog-head">
                    <IconButton label={t("common.close")} variant="ghost" onClick={() => setAddress(null)}>
                      <X aria-hidden="true" />
                    </IconButton>
                  </header>
                  <div class="email-connect">
                    <Dialog.Title as="h3">{t("email.signIn.title", { address: open })}</Dialog.Title>
                    <EmailMicrosoftSignIn model={props.view.model} address={open} onDone={() => setAddress(null)} />
                  </div>
                </Dialog.Content>
              </Dialog.Overlay>
            </Dialog.Portal>
          </Dialog.Root>
        )}
      </Show>
    </>
  );
}
