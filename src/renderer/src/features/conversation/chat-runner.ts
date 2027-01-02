import {
  type AgentStatus,
  type ChatRunner,
  HOME_COMPUTER,
  LOCAL_SERVER_ID,
  type OpenBotDesktopApi,
  type RunnerLook,
  type RunnerSummary,
  type ServerSummary,
} from "@openbot/contracts/ipc";
import { toast } from "@openbot/ui";
import type { RunnerChoiceView } from "@openbot/ui/components/RunnerChoice";
import { useText } from "@openbot/ui/text";
import { createEffect, createMemo, createSignal, untrack } from "solid-js";

const REMOTE_STATE_POLL_MS = 5_000;
const POLLS_PER_LIST = 6;
const LIST_AGAIN_MS = 1_000;

export type ChatRunnerCalls = Pick<
  OpenBotDesktopApi["runners"],
  "list" | "looks" | "readChat" | "choose" | "onChanged"
>;

export function mayChooseRunner(server: Pick<ServerSummary, "kind" | "role"> | undefined): boolean {
  return server === undefined || server.kind === "local" || server.role === "owner";
}

export function statusOnRunner(
  status: AgentStatus,
  view: RunnerChoiceView | undefined,
  runnerId = view?.state.runnerId,
): AgentStatus {
  const runner = view?.runners.find(({ id }) => id === runnerId);
  if (!runner?.homeSignInOptional || !status.providers) return status;
  const ready = new Set<string>(runner.providers);
  return {
    ...status,
    providers: status.providers.map((row) => {
      if (row.off || row.state === "available" || !ready.has(row.id)) return row;
      const { connectionState: _connection, ...rest } = row;
      return { ...rest, state: "available", version: null, message: null };
    }),
  };
}

interface RunnerChat {
  calls: ChatRunnerCalls;
  serverId: string;
  agentId: string;
  taskId: string | null;
}

const sameChat = (previous: RunnerChat | undefined, next: RunnerChat | undefined) =>
  previous?.calls === next?.calls &&
  previous?.serverId === next?.serverId &&
  previous?.agentId === next?.agentId &&
  previous?.taskId === next?.taskId;

export function createChatRunner(input: () => RunnerChat | undefined): {
  view: () => RunnerChoiceView | undefined;
  runsAtHome: () => boolean;
} {
  const { t, errorMessage } = useText();
  const [state, setState] = createSignal<ChatRunner | null>(null);
  const [readFor, setReadFor] = createSignal<RunnerChat>();
  const [runners, setRunners] = createSignal<readonly RunnerSummary[]>([]);
  const [looks, setLooks] = createSignal<readonly RunnerLook[]>([]);
  const chat = createMemo(input, { equals: sameChat });
  let refresh = (): void => undefined;

  createEffect(chat, (shown, before) => {
    setState(null);
    if (!shown) setReadFor(undefined);
    if (shown?.calls !== before?.calls || shown?.serverId !== before?.serverId) {
      setRunners([]);
      setLooks([]);
    }
    if (!shown) return;
    const { calls, serverId, agentId, taskId } = shown;
    let current = true;
    let listTimer: number | undefined;
    let polls = 0;
    const read = () => {
      calls.readChat({ agentId, taskId }, serverId).then(
        (next) => {
          if (!current) return;
          setState(next);
          setReadFor(shown);
        },
        () => {
          if (current) setReadFor(shown);
        },
      );
    };
    const list = () => {
      calls.list(serverId).then(
        (next) => {
          if (current) setRunners(next);
        },
        () => undefined,
      );
      calls.looks(serverId).then(
        (next) => {
          if (current) setLooks(next);
        },
        () => undefined,
      );
    };
    refresh = () => {
      read();
      list();
    };
    refresh();
    const stop = calls.onChanged(() => {
      if (serverId === LOCAL_SERVER_ID) read();
      listTimer ??= window.setTimeout(() => {
        listTimer = undefined;
        if (serverId !== LOCAL_SERVER_ID) read();
        list();
      }, LIST_AGAIN_MS);
    });
    const poll =
      serverId === LOCAL_SERVER_ID
        ? undefined
        : window.setInterval(() => {
            if (document.hidden) return;
            read();
            polls += 1;
            if (polls % POLLS_PER_LIST === 0 && !untrack(runners).some((runner) => runner.added && runner.enabled))
              list();
          }, REMOTE_STATE_POLL_MS);
    return () => {
      current = false;
      refresh = () => undefined;
      window.clearInterval(poll);
      window.clearTimeout(listTimer);
      stop();
    };
  });

  function choose(runnerId: string | null): void {
    const asked = chat();
    if (!asked) return;
    const { calls, serverId, agentId, taskId } = asked;
    calls.choose({ agentId, taskId, runnerId }, serverId).then(
      (next) => {
        if (sameChat(asked, chat())) setState(next);
      },
      (error: unknown) => {
        toast.error(errorMessage(error, t("composer.runner.changeFailed")));
      },
    );
  }

  const view = createMemo((): RunnerChoiceView | undefined => {
    const current = state();
    if (!current) return undefined;
    if (current.runnerId === null && !runners().some((runner) => runner.added && runner.enabled)) return undefined;
    return {
      state: current,
      runners: runners(),
      looks: looks(),
      onOpen: () => refresh(),
      onChoose: (runnerId) => {
        const followed = chat()?.taskId === null ? null : current.agentRunnerId;
        choose(runnerId === (followed ?? HOME_COMPUTER) ? null : runnerId);
      },
    };
  });
  return { view, runsAtHome: () => readFor() === chat() && !state()?.runnerId };
}
