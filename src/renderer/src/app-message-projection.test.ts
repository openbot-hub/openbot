import type { ConversationMessage, QueueDeliveryStatus, RoutineRunStatus } from "@openbot/contracts/ipc";
import { routineCardMessageId, routineRunConversationEventItemType } from "@openbot/contracts/ipc";
import { describe, expect, it } from "vitest";
import { toAgentMessage } from "./app-message-projection";
import { summarizeRoutineRunMessages } from "./features/conversation/routine-run-timeline";

const ROUTINE_ID = "11111111-1111-4111-8111-111111111111";
const RUN_ID = "22222222-2222-4222-8222-222222222222";

function routinePromptMessage(deliveryStatus: QueueDeliveryStatus): ConversationMessage {
  return {
    id: `delivery-${deliveryStatus}`,
    author: "user",
    source: "routine",
    text: "Check status",
    createdAt: "2026-12-24T10:00:00.000Z",
    status: deliveryStatus === "failed" ? "failed" : "completed",
    itemType: "routine",
    delivery: { id: `delivery-${deliveryStatus}`, status: deliveryStatus, position: null },
    routine: {
      routineId: ROUTINE_ID,
      runId: RUN_ID,
      name: "Daily check",
      scheduledFor: "2026-12-24T10:00:00.000Z",
    },
  };
}

describe("toAgentMessage routine run status", () => {
  it.each<[QueueDeliveryStatus, RoutineRunStatus]>([
    ["queued", "queued"],
    ["starting", "running"],
    ["running", "running"],
    ["completed", "succeeded"],
    ["failed", "failed"],
    ["interrupted", "interrupted"],
    ["cancelled", "cancelled"],
  ])("maps delivery status %s to routine marker status %s", (deliveryStatus, expected) => {
    const projected = toAgentMessage(routinePromptMessage(deliveryStatus), "agent-1");
    expect(projected.actionMarker).toEqual({
      kind: "routine-run",
      sourceAgentId: "agent-1",
      card: false,
      routineId: ROUTINE_ID,
      runId: RUN_ID,
      routineName: "Daily check",
      status: expected,
      timestamp: "2026-12-24T10:00:00.000Z",
    });
  });

  it("keeps queued routine cards without delivery as queued and settled cards as terminal", () => {
    const queuedCard = toAgentMessage(
      {
        id: routineCardMessageId(RUN_ID),
        author: "system",
        source: "system",
        text: "Daily check",
        createdAt: "2026-12-24T10:00:00.000Z",
        status: "completed",
        itemType: "routine",
        routine: {
          routineId: ROUTINE_ID,
          runId: RUN_ID,
          name: "Daily check",
          scheduledFor: "2026-12-24T10:00:00.000Z",
        },
      },
      "agent-1",
    );
    expect(queuedCard.actionMarker).toMatchObject({ kind: "routine-run", card: true, status: "queued" });

    const succeededCard = toAgentMessage(
      {
        id: routineCardMessageId(RUN_ID),
        author: "system",
        source: "system",
        text: "Daily check",
        createdAt: "2026-12-24T10:00:00.000Z",
        status: "completed",
        itemType: routineRunConversationEventItemType("succeeded", ROUTINE_ID, RUN_ID),
        routine: {
          routineId: ROUTINE_ID,
          runId: RUN_ID,
          name: "Daily check",
          scheduledFor: "2026-12-24T10:00:00.000Z",
        },
      },
      "agent-1",
    );
    expect(succeededCard.actionMarker).toMatchObject({ kind: "routine-run", card: true, status: "succeeded" });
  });

  it("preserves transition timing when summarizing a legacy routine prompt with a later run event", () => {
    const prompt = toAgentMessage(routinePromptMessage("completed"), "agent-1");
    const event = toAgentMessage(
      {
        id: "event-1",
        author: "system",
        source: "system",
        text: "Daily check",
        createdAt: "2026-12-24T10:02:00.000Z",
        status: "completed",
        itemType: routineRunConversationEventItemType("succeeded", ROUTINE_ID, RUN_ID),
      },
      "agent-1",
    );
    const summarized = summarizeRoutineRunMessages([prompt, event]);
    expect(summarized).toHaveLength(1);
    expect(summarized[0]?.actionMarker).toMatchObject({
      kind: "routine-run",
      runId: RUN_ID,
      status: "succeeded",
      timestamp: "2026-12-24T10:02:00.000Z",
      previousTransitions: [{ status: "succeeded", timestamp: "2026-12-24T10:00:00.000Z" }],
    });
  });
});
