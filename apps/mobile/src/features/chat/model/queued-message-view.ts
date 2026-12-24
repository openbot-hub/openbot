import type { QueueDelivery } from "@openbot/contracts/ipc";
import type { MobileTranslate } from "@openbot/i18n/mobile";

export function queuedMessagePreview(delivery: QueueDelivery, t: MobileTranslate): string {
  if (delivery.sender.kind === "routine") return t("mobile.chat.queue.routine", { name: delivery.sender.routineName });
  return delivery.text.trim() || delivery.attachments.map((file) => file.name).join(", ");
}

export function isNotSteered(delivery: QueueDelivery): boolean {
  return delivery.status === "queued" && delivery.steerFallback === "steer-failed";
}

export function notSteeredReason(deliveries: readonly QueueDelivery[]) {
  const active = deliveries.filter(({ status }) => status === "starting" || status === "running");
  if (active.some(({ sender }) => sender.kind === "routine")) return "mobile.chat.queue.steerFallback.routineRun";
  const servesAgent = active.some(
    ({ sender, recipientAgentId, expectsReply }) =>
      sender.kind === "agent" && sender.agentId !== recipientAgentId && expectsReply !== false,
  );
  return servesAgent ? "mobile.chat.queue.steerFallback.agentRequest" : "mobile.chat.queue.steerFallback.steerFailed";
}

interface QueueActionState {
  busy: boolean;
  online: boolean;
  held: QueueDelivery | null;
}

export function queuedMessageLocks(delivery: QueueDelivery, state: QueueActionState) {
  return {
    locked: state.busy || !state.online || Boolean(state.held && state.held.id !== delivery.id),
    editedElsewhere: Boolean(delivery.editing) && state.held?.id !== delivery.id,
    heldForEdit: Boolean(delivery.editing) || state.held?.id === delivery.id,
  };
}
