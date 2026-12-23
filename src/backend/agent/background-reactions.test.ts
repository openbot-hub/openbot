import type { ConversationMessage } from "@openbot/contracts/ipc";
import { describe, expect, it } from "vitest";
import { backgroundReactionsNote } from "./delivery-content";

const at = (minute: number) => `2026-12-23T10:${String(minute).padStart(2, "0")}:00.000Z`;

function message(
  partial: Partial<ConversationMessage> & Pick<ConversationMessage, "id" | "author">,
): ConversationMessage {
  return { text: "", createdAt: at(0), status: "completed", ...partial };
}

const delivery = { messageId: "user-2", createdAt: at(10), sender: { kind: "user" } as const };

const chat: ConversationMessage[] = [
  message({ id: "user-1", author: "user", text: "Draft it", createdAt: at(1) }),
  message({
    id: "agent-1",
    author: "assistant",
    text: "Here is the draft.",
    createdAt: at(2),
    reactions: [{ emoji: "❤️", actor: { kind: "user" }, updatedAt: at(5) }],
  }),
  message({ id: "user-2", author: "user", text: "Now send it", createdAt: at(10) }),
];

describe("backgroundReactionsNote", () => {
  it("notes a background reaction once at the next user turn", () => {
    const note = backgroundReactionsNote(delivery, chat);
    expect(note).toContain("❤️");
    expect(note).toContain("Here is the draft.");
    const later = { messageId: "user-3", createdAt: at(20), sender: { kind: "user" } as const };
    expect(backgroundReactionsNote(later, chat)).toBeNull();
  });

  it("does not repeat a reaction that already went as an emoji reply", () => {
    const answered = [
      ...chat,
      message({ id: "user-emoji", author: "user", text: "❤️", replyToMessageId: "agent-1", createdAt: at(6) }),
    ];
    expect(backgroundReactionsNote(delivery, answered)).toBeNull();
  });

  it("keeps order for reactions on two messages and ignores agent reactions", () => {
    const two: ConversationMessage[] = [
      message({ id: "user-1", author: "user", text: "Draft it", createdAt: at(1) }),
      message({
        id: "agent-1",
        author: "assistant",
        text: "First.",
        createdAt: at(2),
        reactions: [{ emoji: "👍", actor: { kind: "user" }, updatedAt: at(6) }],
      }),
      message({
        id: "agent-2",
        author: "assistant",
        text: "Second.",
        createdAt: at(3),
        reactions: [
          { emoji: "🎉", actor: { kind: "user" }, updatedAt: at(7) },
          { emoji: "👀", actor: { kind: "agent", agentId: "other" }, updatedAt: at(7) },
        ],
      }),
      message({ id: "user-2", author: "user", text: "Now send it", createdAt: at(10) }),
    ];
    const note = backgroundReactionsNote(delivery, two) ?? "";
    expect(note.indexOf("👍")).toBeLessThan(note.indexOf("🎉"));
    expect(note).not.toContain("👀");
  });

  it("waits for a turn that starts after the reaction", () => {
    const early = { messageId: "user-2", createdAt: at(4), sender: { kind: "user" } as const };
    expect(backgroundReactionsNote(early, chat)).toBeNull();
  });
});
