import type { AgentTask, McpServerConfig } from "@openbot/contracts/ipc";
import { sourceText } from "@openbot/i18n/source";
import { Effect } from "effect";
import { z } from "zod";
import type { AgentService } from "../src/backend/agent-service";
import { AgentThreadLimitError } from "../src/backend/agent-tasks/agent-tasks";
import { runCauseEffect } from "../src/backend/effect-boundary";
import type { MailboxStore } from "../src/backend/mailbox-store";
import type { McpToolArguments } from "../src/backend/mcp-probe";
import { OpenBotMcpServer } from "../src/main/openbot-mcp-server";
import type { OpenBotMcpOptions } from "../src/main/openbot-mcp-tools";
import { waitFor } from "./wait-for";

const replySchema = z.object({
  result: z.object({
    isError: z.boolean().optional(),
    content: z.array(z.object({ text: z.string() })).optional(),
    structuredContent: z.json().optional(),
  }),
});
const toolsSchema = z.object({ result: z.object({ tools: z.array(z.object({ name: z.string() })) }) });
const threadsSchema = z.object({
  threads: z.array(
    z.object({
      threadRef: z.string(),
      title: z.string(),
      state: z.string(),
      archived: z.boolean(),
      updatedAt: z.string(),
    }),
  ),
});
const sentSchema = z.object({
  taskRef: z.string(),
  receipt: z.string(),
  state: z.string(),
  answer: z.string().nullable().optional(),
});

interface LinkedThreadsHost {
  root: string;
  agentId: string;
  hiddenFromLinks: string;
  person: { id: string; name: string };
  agents: AgentService;
  mailbox: MailboxStore;
  options: OpenBotMcpOptions;
  plan: (steps: Record<string, { tool: string; direct?: true; args: McpToolArguments }>) => void;
  release: (step: string) => void;
  stepResult: (step: string) => Promise<{ success: boolean; text: string }>;
  pass: (name: string, passed: boolean, detail?: string) => void;
}

export async function checkLinkedThreads(host: LinkedThreadsHost) {
  const { root, agentId, hiddenFromLinks, person, agents, mailbox, options, plan, release, stepResult, pass } = host;
  const saved: McpServerConfig[] = [];
  const server = new OpenBotMcpServer(root, {
    ...options,
    hostId: () => "own",
    checkLink: () => Effect.succeed(null),
    linkRequest: () => Effect.die("This check must not contact the linked server"),
    listServers: () => saved,
    savePeer: ({ config }) => Effect.sync(() => [...saved, { ...config, id: "saved" }]),
    removeServer: () => Effect.succeed(saved),
  });
  const request = async (method: string, params: McpToolArguments) => {
    const response = await Effect.runPromise(
      server.handleLink("peer", JSON.stringify({ jsonrpc: "2.0", id: 1, method, params })),
    );
    return JSON.parse(response.body);
  };
  const call = async (name: string, args: McpToolArguments) => {
    const { result } = replySchema.parse(await request("tools/call", { name, arguments: args }));
    return { code: result.isError ? (result.content?.[0]?.text ?? "") : null, value: result.structuredContent };
  };
  const threads = async (args: McpToolArguments = {}) =>
    threadsSchema.parse((await call("list_threads", { agentId, ...args })).value).threads;
  const send = (threadRef: string, text: string, requestId: string, waitSeconds = 20) =>
    call("send_thread_message", { agentId, threadRef, text, requestId, waitSeconds });
  const finished = (taskId: string) =>
    waitFor("the thread to finish", () => !mailbox.taskWork(agentId).has(taskId) && !working(taskId));
  const working = (taskId: string) =>
    agents.listTasks(agentId).tasks.some((task) => task.id === taskId && task.state === "running");
  const start = (text: string): Promise<AgentTask> => runCauseEffect(agents.startTask({ agentId, text }, person));
  const say = (taskId: string, text: string) => runCauseEffect(agents.sendMessage({ agentId, taskId, text }, person));

  await Effect.runPromise(server.start());
  try {
    await Effect.runPromise(server.manage({ action: "link", peerHostId: "peer", peerName: "Studio" }));
    const names = toolsSchema.parse(await request("tools/list", {})).result.tools.map((tool) => tool.name);
    pass(
      "A linked server finds the thread tools",
      ["list_threads", "send_thread_message"].every((name) => names.includes(name)),
    );

    const own = await start("STEP:held-link-person");
    await waitFor("the person's turn to start", () => working(own.id));
    const [listed] = await threads();
    pass(
      "A linked server sees the thread that a person opened",
      listed?.threadRef === own.id && listed?.state === "working" && !listed?.archived,
      JSON.stringify(listed),
    );
    const waiting = sentSchema.parse((await send(own.id, "Add a budget.", "budget", 0)).value);
    pass("A linked message waits for the person's work", waiting.state === "queued", JSON.stringify(waiting));
    release("held-link-person");
    const answer = z
      .object({ state: z.string(), answer: z.string().nullable() })
      .parse((await call("wait_for_task", { receipt: waiting.receipt })).value);
    pass(
      "A linked server reads the answer from the person's thread",
      answer.state === "completed" && answer.answer === "Done.",
      JSON.stringify(answer),
    );
    const shown = agents.readTask(agentId, own.id).messages.find((message) => message.text.includes("Add a budget."));
    pass(
      "The thread shows that the linked server wrote the message",
      shown?.senderMember?.name.includes("Studio") === true && shown.senderMember.id !== person.id,
      JSON.stringify(shown?.senderMember),
    );
    const again = sentSchema.parse((await send(own.id, "Add a budget.", "budget", 0)).value);
    pass(
      "A repeated linked message returns the same receipt and a changed one is refused",
      again.receipt === waiting.receipt && (await send(own.id, "Add a plan.", "budget")).code === "request_conflict",
    );

    plan({
      "link-forward": { tool: "list_agents", args: {} },
      "link-person": { tool: "list_agents", args: {} },
      "link-main": { tool: "message_task", args: { taskId: own.id, text: "Add a date." } },
      "link-question": {
        tool: "ask_user",
        direct: true,
        args: {
          questions: [
            { id: "color", header: "Color", question: "Which color?", options: [{ label: "Red" }, { label: "Blue" }] },
          ],
        },
      },
    });
    await send(own.id, "STEP:link-forward", "forward");
    const forwarded = await stepResult("link-forward");
    pass(
      "OpenBot tools stay off while the agent works for the linked server",
      !forwarded.success && forwarded.text.includes(sourceText("error.agent.mcpTaskToolsOff")),
      forwarded.text,
    );
    await finished(own.id);
    const busy = sentSchema.parse((await send(own.id, "STEP:held-link-busy", "busy", 0)).value);
    await waitFor("the linked turn to start", () => working(own.id));
    const said = await say(own.id, "STEP:link-person");
    release("held-link-busy");
    await finished(own.id);
    const turnOf = (deliveryId: string) => mailbox.getDelivery(deliveryId)?.delivery.turnId;
    const linkedTurn = turnOf(busy.receipt);
    const personTurn = turnOf(said.deliveries[0]?.id ?? "");
    pass(
      "A message of the person does not go into the running turn of a linked message",
      typeof linkedTurn === "string" && typeof personTurn === "string" && linkedTurn !== personTurn,
      JSON.stringify({ linkedTurn, personTurn }),
    );
    const personal = await stepResult("link-person");
    pass("The person keeps OpenBot tools in the same thread", personal.success, personal.text);
    await finished(own.id);
    await runCauseEffect(agents.sendMessage({ agentId, text: "STEP:link-main" }, person));
    const main = await stepResult("link-main");
    pass("The main chat still sends work to the thread", main.success, main.text);
    await finished(own.id);

    pass(
      "A linked server cannot stop or close the person's thread",
      (await call("stop_task", { taskRef: waiting.taskRef })).code === "access_denied" &&
        (await call("close_task", { taskRef: waiting.taskRef })).code === "access_denied",
    );

    await say(own.id, "STEP:link-question");
    await waitFor("the question", () => agents.taskWaitsForPerson(agentId, own.id));
    const blocked = await send(own.id, "Skip it.", "skip");
    pass(
      "A linked message does not answer or close a question to the person",
      blocked.code === "waiting_for_person" &&
        agents.taskWaitsForPerson(agentId, own.id) &&
        (await threads())[0]?.state === "waiting_for_person",
      JSON.stringify(blocked),
    );
    await runCauseEffect(agents.stopTask({ agentId, taskId: own.id }));
    await finished(own.id);

    const task = sentSchema.parse(
      (await call("start_task", { agentId, text: "Own work", requestId: "own", waitSeconds: 20 })).value,
    );
    const ownTaskId = mailbox.taskIdForDelivery(task.receipt) ?? "";
    pass(
      "A task that another server started is not a thread of this agent",
      (await threads()).every((item) => item.threadRef !== ownTaskId) &&
        (await send(ownTaskId, "More", "more")).code === "not_found" &&
        (await send("missing", "More", "more")).code === "not_found",
    );
    pass(
      "A hidden agent and its threads stay closed to a linked server",
      (await call("list_threads", { agentId: hiddenFromLinks })).code === "not_found" &&
        (
          await call("send_thread_message", {
            agentId: hiddenFromLinks,
            threadRef: own.id,
            text: "More",
            requestId: "hidden",
          })
        ).code === "not_found",
    );
    pass(
      "A linked server still closes its own task",
      (await call("close_task", { taskRef: task.taskRef })).code === null,
    );

    await runCauseEffect(agents.closeTask({ agentId, taskId: own.id }));
    const [archived] = await threads({ query: own.title.slice(0, 8) });
    const resumed = sentSchema.parse((await send(own.id, "Continue the plan.", "resume")).value);
    pass(
      "A linked message opens an archived thread again",
      archived?.threadRef === own.id &&
        archived.archived &&
        resumed.answer === "Done." &&
        (await threads())[0]?.archived === false,
      JSON.stringify({ archived, resumed }),
    );
    await runCauseEffect(agents.closeTask({ agentId, taskId: own.id }));
    const followed = await call("send_task_message", {
      taskRef: resumed.taskRef,
      text: "Finish the plan.",
      requestId: "follow",
      waitSeconds: 20,
    });
    pass(
      "A linked follow-up with the receipt also opens the archived thread again",
      followed.code === null &&
        sentSchema.parse(followed.value).answer === "Done." &&
        (await threads())[0]?.archived === false,
      JSON.stringify(followed),
    );

    await runCauseEffect(agents.closeTask({ agentId, taskId: own.id }));
    const sendFile = (requestId: string) =>
      call("send_thread_message", {
        agentId,
        threadRef: own.id,
        text: "Read the file.",
        requestId,
        files: [{ name: "plan.txt", mimeType: "text/plain", data: Buffer.from("A plan").toString("base64") }],
      });
    const draftIds: string[] = [];
    const { prepareImportedAttachments } = mailbox;
    const { reopenTask, sendMessage } = agents;
    mailbox.prepareImportedAttachments = (...args) =>
      prepareImportedAttachments(...args).pipe(
        Effect.tap((drafts) => Effect.sync(() => draftIds.push(...drafts.map((draft) => draft.id)))),
      );
    const leftDrafts = async () =>
      (await Promise.all(draftIds.map((id) => runCauseEffect(mailbox.draftFile(id))))).filter((draft) => draft !== null)
        .length;
    agents.reopenTask = () => {
      throw new AgentThreadLimitError();
    };
    const full = await sendFile("full");
    agents.reopenTask = reopenTask;
    pass(
      "A linked message that finds no free thread place leaves no file on the host",
      full.code === "thread_limit" && (await leftDrafts()) === 0 && (await threads())[0]?.archived === true,
      JSON.stringify({ full, left: await leftDrafts() }),
    );
    Object.assign(agents, { sendMessage: () => Effect.die(new Error("The provider cannot start")) });
    const failed = await sendFile("failed");
    Object.assign(agents, { sendMessage });
    mailbox.prepareImportedAttachments = prepareImportedAttachments;
    pass(
      "A linked message that fails leaves the thread archived and no file on the host",
      failed.code !== null &&
        draftIds.length > 0 &&
        (await leftDrafts()) === 0 &&
        (await threads())[0]?.archived === true,
      JSON.stringify({ failed, left: await leftDrafts(), archived: (await threads())[0]?.archived }),
    );

    const { connection } = await Effect.runPromise(
      server.manage({
        action: "create",
        name: "plain-key",
        agentIds: [agentId],
        actions: ["tasks", "control"],
        resourceIds: [],
        runsPerHour: 5,
      }),
    );
    if (!connection) throw new Error("The API key has no connection");
    const plain = await fetch(connection.url, {
      method: "POST",
      headers: {
        authorization: `Bearer ${connection.apiKey}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
    });
    const plainNames = toolsSchema.parse(await plain.json()).result.tools.map((tool) => tool.name);
    pass(
      "An API key does not get the thread tools",
      plainNames.includes("start_task") &&
        !plainNames.includes("list_threads") &&
        !plainNames.includes("send_thread_message"),
    );
    await Effect.runPromise(server.manage({ action: "revoke", name: "plain-key" }));
    await Effect.runPromise(server.manage({ action: "unlink", peerHostId: "peer" }));
    const revoked = await Effect.runPromise(server.handleLink("peer", "{}"));
    pass("Removing the link closes the threads to the other server", revoked.status === 401);
  } finally {
    await Effect.runPromise(server.stop());
  }
}
