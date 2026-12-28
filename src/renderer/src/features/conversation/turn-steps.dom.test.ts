import type { AgentMessage } from "@openbot/ui/data";
import { createMemo, createRoot, createSignal, flush } from "solid-js";
import { describe, expect, it } from "vitest";
import { createStoredMessage, updateStored } from "../../app-stored-values";
import type { TurnStepLines } from "./turn-step-lines";
import { createTurnSteps } from "./turn-steps";

describe("createTurnSteps timedSteps cache", () => {
  it("reuses cached steps for unchanged turns while another turn streams", () => {
    const doneThinking: AgentMessage = {
      id: "thinking-1",
      turnId: "turn-1",
      author: "agent",
      kind: "thinking",
      body: "",
      time: "10:00",
      createdAt: "2026-12-28T10:00:00Z",
      items: ["Inspecting files", "Planning edits"],
      itemIds: ["item-1", "item-2"],
      itemCreatedAt: ["2026-12-28T10:00:00Z", "2026-12-28T10:00:01Z"],
      itemStreaming: [false, false],
    };
    const doneReply: AgentMessage = {
      id: "reply-1",
      turnId: "turn-1",
      author: "agent",
      kind: "text",
      body: "Done",
      time: "10:00",
      createdAt: "2026-12-28T10:00:02Z",
    };
    const activeReply: AgentMessage = {
      id: "reply-2",
      turnId: "turn-2",
      author: "agent",
      kind: "text",
      body: "Working",
      time: "10:00",
      createdAt: "2026-12-28T10:00:03Z",
      streaming: true,
    };
    const setup = createRoot((dispose) => {
      const [messages, setMessages] = createSignal<AgentMessage[]>([doneThinking, doneReply, activeReply]);
      const [lines, setLines] = createSignal<TurnStepLines>({
        "turn-1": [{ id: "line-1", text: "Read file", at: Date.parse("2026-12-28T10:00:01.500Z") }],
      });
      const turnSteps = createTurnSteps({
        messages,
        lines,
        activeTurnId: () => "turn-2",
        answerShown: () => true,
      });
      return { turnSteps, setMessages, setLines, dispose };
    });

    try {
      const first = setup.turnSteps.stepsOfTurn("turn-1");
      expect(first.map((step) => step.id)).toEqual(["item-1", "item-2", "line-1"]);

      setup.setMessages([doneThinking, doneReply, { ...activeReply, body: "Working on more text" }]);
      flush();
      const second = setup.turnSteps.stepsOfTurn("turn-1");
      expect(second).toBe(first);

      setup.setLines({
        "turn-1": [
          { id: "line-1", text: "Read file", at: Date.parse("2026-12-28T10:00:01.500Z") },
          { id: "line-2", text: "Run check", at: Date.parse("2026-12-28T10:00:01.800Z") },
        ],
      });
      flush();
      const third = setup.turnSteps.stepsOfTurn("turn-1");
      expect(third.map((step) => step.id)).toEqual(["item-1", "item-2", "line-1", "line-2"]);
    } finally {
      setup.dispose();
    }
  });

  it("updates reactively when a stored thinking message mutates via updateStored", () => {
    const setup = createRoot((dispose) => {
      const thinking = createStoredMessage({
        id: "thinking-live",
        turnId: "turn-live",
        author: "agent",
        kind: "thinking",
        body: "",
        time: "10:00",
        createdAt: "2026-12-28T10:00:00Z",
        items: ["First thought"],
        itemIds: ["live-1"],
        itemCreatedAt: ["2026-12-28T10:00:00Z"],
        itemStreaming: [true],
        streaming: true,
      });
      const [messages] = createSignal<AgentMessage[]>([thinking]);
      const turnSteps = createTurnSteps({
        messages,
        lines: () => undefined,
        activeTurnId: () => "turn-live",
        answerShown: () => true,
      });
      const liveTexts = createMemo(() =>
        turnSteps.stepsOfTurn("turn-live").map((step) => (step.kind === "thinking" ? step.text : "")),
      );
      return { thinking, liveTexts, dispose };
    });

    try {
      expect(setup.liveTexts()).toEqual(["First thought"]);

      updateStored(setup.thinking, {
        ...setup.thinking,
        items: ["First thought updated"],
        itemStreaming: [true],
        streaming: true,
      });
      flush();

      expect(setup.liveTexts()).toEqual(["First thought updated"]);
    } finally {
      setup.dispose();
    }
  });
});
