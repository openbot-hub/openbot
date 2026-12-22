import {
  checkVaultCardLimit,
  VAULT_CARD_LIMIT_MAX_CENTS,
  type VaultCardLimit,
  type VaultCardPayment,
  type VaultCardSummary,
} from "@openbot/contracts/ipc";
import { vaultCardLimitDraft, vaultCardLimitOf } from "@openbot/contracts/vault-card-limit";
import { classifyFailure } from "@openbot/telemetry";
import { Button, Text, toast } from "@openbot/ui";
import { createSignal, Show, untrack } from "solid-js";
import { useText } from "../../text";
import { createAnswerHold, type HoldAnswer } from "../conversation/answer-hold";
import { ResultWave } from "../conversation/ResultWave";
import { type AnswerStep, answerTransition } from "../conversation/result-waves";
import { UiBlockCard } from "../conversation/ui-blocks/UiBlockCard";
import { CardLimitFields } from "./card-limit-fields";
import { NearFailure, NearWalletDialog, SiteIcon } from "./near-wallet-parts";
import { VAULT_BRAND_NAME } from "./VaultPanel";

export interface CardPaymentCardProps {
  payment: VaultCardPayment;
  card: VaultCardSummary;
  onSaveLimit?: ((limit: VaultCardLimit) => Promise<void>) | undefined;
  onApprove: () => Promise<boolean>;
  onReject: () => Promise<boolean>;
  onHold?: HoldAnswer;
}

const hostOf = (site: string) => (URL.canParse(site) ? new URL(site).host : site);

function AlwaysAllowDialog(props: {
  payment: VaultCardPayment;
  card: VaultCardSummary;
  cardName: string;
  amountCents: number;
  onSave: (limit: VaultCardLimit) => Promise<void>;
  onClose: () => void;
}) {
  const { t, errorMessage } = useText();
  const site = () => hostOf(props.payment.site);
  const [draft, setDraft] = createSignal(untrack(() => vaultCardLimitDraft(props.card.limit, props.amountCents)));
  const [saving, setSaving] = createSignal(false);
  const [failure, setFailure] = createSignal<string | null>(null);
  const limit = () => vaultCardLimitOf(draft(), props.amountCents);

  async function save() {
    const next = limit();
    if (!next || saving()) return;
    setSaving(true);
    setFailure(null);
    try {
      await props.onSave(next);
      props.onClose();
    } catch (error) {
      setFailure(errorMessage(error, t("vault.failed")));
      setSaving(false);
    }
  }

  return (
    <NearWalletDialog
      title={t("vault.near.alwaysTitle", { domain: site() })}
      logo={<SiteIcon domain={site()} />}
      busy={saving()}
      onClose={props.onClose}
      onSubmit={() => void save()}
      actions={
        <>
          <Button type="button" variant="ghost" disabled={saving()} onClick={props.onClose}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" disabled={!limit() || saving()} loading={saving()} loadingLabel={t("common.saving")}>
            {t("prompt.approval.alwaysAllow")}
          </Button>
        </>
      }
    >
      <Text>{t("vault.cardPayment.alwaysBody", { card: props.cardName, site: site() })}</Text>
      <CardLimitFields draft={draft()} atLeastCents={props.amountCents} onChange={setDraft} />
      <NearFailure text={failure()} />
    </NearWalletDialog>
  );
}

export function CardPaymentCard(props: CardPaymentCardProps) {
  const { t, format, errorMessage } = useText();
  const [submitting, setSubmitting] = createSignal(false);
  const [allowing, setAllowing] = createSignal(false);
  const hold = createAnswerHold(() => props.onHold);
  const site = () => hostOf(props.payment.site);
  const maskedCard = () =>
    t("vault.maskedCard", {
      brand: props.card.brand ? VAULT_BRAND_NAME[props.card.brand] : t("vault.kind.card"),
      last4: props.card.last4,
    });
  const allowableAmount = () => {
    const { amountCents } = props.payment;
    if (!props.onSaveLimit || amountCents === null || amountCents > VAULT_CARD_LIMIT_MAX_CENTS) return undefined;
    return checkVaultCardLimit(props.card, amountCents) === "allowed" ? undefined : amountCents;
  };

  async function answer(vote: () => Promise<boolean>, step: Exclude<AnswerStep, "pending">) {
    if (submitting()) return;
    setSubmitting(true);
    hold.begin();
    try {
      if (await vote()) {
        hold.answered(step);
        return;
      }
    } catch (error) {
      toast.error(errorMessage(error, t("prompt.approval.answerFailed")), {
        report: { operation: "turn", source: "system", cause_code: classifyFailure(error) },
      });
    }
    setSubmitting(false);
    hold.release();
  }

  async function allow(limit: VaultCardLimit) {
    await props.onSaveLimit?.(limit);
    void answer(props.onApprove, "accepted");
  }

  const title = () => {
    const { amountCents } = props.payment;
    if (amountCents === null) return t("vault.cardPayment.noAmount", { site: site() });
    return t("vault.cardPayment.title", { amount: format.currencyUsd(amountCents / 100), site: site() });
  };
  const subtitle = () => [props.payment.item, maskedCard()].filter(Boolean).join(" · ");
  const icon = () => <SiteIcon domain={site()} class="ui-block-icon" />;
  const frames = () => (
    <Show when={props.payment.frames.length > 0}>
      <Text as="p" variant="body-sm">
        {t("status.agent.vaultCardFillFrames", { origins: props.payment.frames.join(", ") })}
      </Text>
    </Show>
  );
  const buttons = () => (
    <>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        disabled={submitting()}
        onClick={() => void answer(props.onReject, "declined")}
      >
        {t("vault.near.reject")}
      </Button>
      <Show when={allowableAmount() !== undefined}>
        <Button type="button" variant="secondary" size="sm" disabled={submitting()} onClick={() => setAllowing(true)}>
          {t("prompt.approval.alwaysAllow")}
        </Button>
      </Show>
      <Button type="button" size="sm" disabled={submitting()} onClick={() => void answer(props.onApprove, "accepted")}>
        {t("vault.near.approve")}
      </Button>
    </>
  );
  const pendingCard = () => (
    <UiBlockCard
      class="near-chat-card"
      status="pending"
      icon={icon()}
      title={title()}
      subtitle={subtitle()}
      busy={submitting()}
      inlineActions
      actions={buttons()}
    >
      {frames()}
    </UiBlockCard>
  );
  const answeredCard = (accepted: boolean) => (
    <UiBlockCard
      class="near-chat-card"
      status={accepted ? "answered" : "closed"}
      outcome={t(accepted ? "vault.near.approved" : "vault.near.rejected")}
      outcomeBadge
      icon={icon()}
      title={title()}
      subtitle={subtitle()}
    />
  );
  const card = (step: () => AnswerStep) => (
    <Show when={step() === "pending"} fallback={answeredCard(step() === "accepted")}>
      {pendingCard()}
    </Show>
  );

  return (
    <>
      <ResultWave step={hold.step()} transition={answerTransition} render={card} onSettle={hold.settle} />
      <Show when={allowing()}>
        <AlwaysAllowDialog
          payment={props.payment}
          card={props.card}
          cardName={props.card.label || maskedCard()}
          amountCents={props.payment.amountCents ?? 0}
          onSave={allow}
          onClose={() => setAllowing(false)}
        />
      </Show>
    </>
  );
}
