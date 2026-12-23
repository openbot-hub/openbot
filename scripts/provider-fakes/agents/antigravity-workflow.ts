import { existsSync } from "node:fs";
import { join } from "node:path";
import { WORK_STILL_RUNS_MARKER } from "../../../src/backend/agent/developer-instructions";
import { logEntry, serveFakeAcpAgent } from "../acp-agent";

if (process.argv.includes("--version")) {
  process.stdout.write("1.5.4\n");
  process.exit(0);
}
if (process.argv.includes("-p")) process.exit(0);

const models = { availableModels: [{ modelId: "gemini-flash", name: "Gemini Flash" }], currentModelId: "gemini-flash" };
const sessions = new Map<string, string>();
const woken = new Set<string>();
const replied = new Set<string>();
const severalSubagents = new Set(["pair", "parts", "after", "whole", "marker"]);
const ownReplies: Readonly<Record<string, { after: string; text: string }>> = {
  direct: { after: "direct", text: "Image ready" },
  blank: { after: "blank", text: "\n" },
  parts: { after: "parts-changed", text: "First part" },
  after: { after: "after", text: "First part" },
  whole: { after: "whole", text: "Image ready" },
  marker: { after: "marker-changed", text: WORK_STILL_RUNS_MARKER },
};
const finish = (task: string) => existsSync(join(process.env.FAKE_FINISH_DIR ?? "", task));

serveFakeAcpAgent({
  initialize: (request, peer) =>
    peer.reply(request, {
      protocolVersion: 1,
      agentInfo: { name: "Antigravity ACP Server", version: "1.5.4" },
      agentCapabilities: { loadSession: true, sessionCapabilities: { resume: {}, list: {} } },
      authMethods: [],
    }),
  "session/new": (request, peer) => peer.reply(request, { sessionId: crypto.randomUUID(), models }),
  "session/resume": (request, peer) => peer.reply(request, { sessionId: request.params.sessionId, models }),
  "session/list": (request, peer) => {
    const listed = Array.from(sessions, ([sessionId, task]) => {
      const ready = finish(task);
      logEntry({ event: "list", task, ready });
      const ownReply = ownReplies[task];
      if (ownReply && !replied.has(sessionId) && finish(ownReply.after)) {
        replied.add(sessionId);
        logEntry({ event: "reply", task });
        peer.say(sessionId, ownReply.text);
        peer.update(sessionId, { sessionUpdate: "usage_update", used: 100, size: 1000 });
      }
      return {
        sessionId,
        cwd: request.params.cwd,
        updatedAt: new Date(ready ? 3000 : finish(`${task}-changed`) ? 2000 : 1000).toISOString(),
      };
    });
    peer.reply(request, { sessions: listed });
  },
  "session/prompt": (request, peer) => {
    const sessionId = request.params.sessionId ?? "";
    const text = (request.params.prompt ?? []).map((part) => part.text ?? "").join("");
    const task = /check-workflow-(\w+)/u.exec(text)?.[1];
    if (task) {
      sessions.set(sessionId, task);
      logEntry({ event: "start", task });
      if (task !== "empty") {
        peer.update(sessionId, {
          sessionUpdate: "tool_call",
          toolCallId: "child",
          title: task === "timer" ? "schedule" : "invoke_subagent",
          kind: "other",
          status: "completed",
          rawInput: severalSubagents.has(task) ? { Subagents: [{ Name: "one" }, { Name: "two" }] } : {},
          rawOutput: null,
        });
      }
      peer.say(sessionId, task === "quiet" ? "[[no-update]]" : task === "answered" ? "Immediate" : "\n");
    } else if (text.includes("<openbot_background_wake>")) {
      const origin = sessions.get(sessionId);
      const again = origin === "again" && !woken.has(sessionId);
      if (again) {
        peer.update(sessionId, {
          sessionUpdate: "tool_call",
          toolCallId: "second-child",
          title: "invoke_subagent",
          kind: "other",
          status: "completed",
          rawOutput: null,
        });
      }
      woken.add(sessionId);
      logEntry({ event: "wake", task: origin });
      if (origin === "echo") {
        peer.say(sessionId, "Repeated result");
        peer.update(sessionId, { sessionUpdate: "user_message_chunk", content: { type: "text", text } });
      }
      const stillRuns = ["early", "parts", "after"].includes(origin ?? "") && !finish(origin ?? "");
      peer.say(
        sessionId,
        stillRuns
          ? WORK_STILL_RUNS_MARKER
          : again || ["silent", "pair", "inside", "whole"].includes(origin ?? "")
            ? "\n"
            : "Image ready",
      );
    } else peer.say(sessionId, "Ready");
    peer.reply(request, { stopReason: "end_turn" });
  },
});
