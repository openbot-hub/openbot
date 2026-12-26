import type {
  AgentImportPreview,
  AgentImportResult,
  AgentImportSkillSource,
  OpenBotDesktopApi,
} from "@openbot/contracts/ipc";
import type { AgentImportPhase } from "@openbot/ui/features/import/AgentImportView";
import { currentText } from "@openbot/ui/text";
import { createStore, onCleanup } from "solid-js";
import { currentRun } from "./server-transfer-store";

interface ImportState {
  phase: AgentImportPhase;
  error: string | null;
  preview: AgentImportPreview | null;
  result: AgentImportResult | null;
}

interface RunningImport {
  source: AgentImportSkillSource;
  shown: ImportState;
  pending: Promise<ImportState>;
  settledAt: number | null;
}

const IDLE: ImportState = { phase: "idle", error: null, preview: null, result: null };

const runningImports = new Map<string, RunningImport>();

export function createServerImportStore(
  serverId: string,
  calls: Pick<OpenBotDesktopApi["agentImport"], "choose" | "apply" | "discard">,
  visible: () => boolean,
) {
  const restored = currentRun(runningImports, serverId);
  const [state, setState] = createStore<ImportState>({ ...(restored?.shown ?? IDLE) });
  let openPreview = restored?.shown.preview ?? null;
  let disposed = false;

  function show(next: ImportState): void {
    openPreview = next.preview;
    setState((draft) => {
      Object.assign(draft, next);
    });
  }

  function discard(preview: AgentImportPreview | null): void {
    if (preview) void calls.discard(preview.token, serverId).catch(() => undefined);
  }

  onCleanup(() => {
    disposed = true;
    if (!runningImports.has(serverId)) discard(openPreview);
  });

  function follow(running: RunningImport): void {
    void running.pending.then((outcome) => {
      running.settledAt ??= Date.now();
      const latest = runningImports.get(serverId) ?? (outcome.phase === "review" ? running : null);
      if (disposed || latest !== running) return;
      if (visible()) runningImports.delete(serverId);
      show(outcome);
    });
  }

  if (restored) follow(restored);

  function run(running: RunningImport, preview: AgentImportPreview | null): void {
    runningImports.set(serverId, running);
    show({ ...running.shown, preview });
    follow(running);
  }

  async function readExport(open: AgentImportPreview | null): Promise<ImportState> {
    try {
      const preview = (await calls.choose(serverId)) ?? open;
      return { ...IDLE, phase: preview ? "review" : "idle", preview };
    } catch (error) {
      discard(open);
      return { ...IDLE, error: message(error, "server.import.readFailed") };
    }
  }

  async function importAgents(token: string, keys: string[], channelKeys: string[]): Promise<ImportState> {
    try {
      return { ...IDLE, phase: "done", result: await calls.apply({ token, keys, channelKeys }, serverId) };
    } catch (error) {
      return { ...IDLE, error: message(error, "server.import.applyFailed") };
    }
  }

  function choose(source: AgentImportSkillSource): void {
    const preview = openPreview;
    const shown: ImportState = { ...IDLE, phase: "reading", preview };
    run({ source, shown, pending: readExport(preview), settledAt: null }, preview);
  }

  function apply(source: AgentImportSkillSource, keys: string[], channelKeys: string[]): void {
    const preview = openPreview;
    if (!preview) return;
    const shown: ImportState = { ...IDLE, phase: "importing", preview: selected(preview, keys, channelKeys) };
    run({ source, shown, pending: importAgents(preview.token, keys, channelKeys), settledAt: null }, preview);
  }

  function markSeen(): void {
    if (runningImports.get(serverId)?.settledAt != null) runningImports.delete(serverId);
  }

  function reset(): void {
    if (state.phase === "importing") return;
    discard(openPreview);
    show(IDLE);
  }

  return { state, restoredSource: restored?.source ?? null, choose, apply, markSeen, reset };
}

function selected(preview: AgentImportPreview, keys: string[], channelKeys: string[]): AgentImportPreview {
  return {
    ...preview,
    agents: preview.agents.filter((agent) => keys.includes(agent.key)),
    channels: preview.channels.filter((channel) => channelKeys.includes(channel.key)),
  };
}

function message(error: unknown, fallback: "server.import.readFailed" | "server.import.applyFailed"): string {
  const { t, errorMessage } = currentText();
  return errorMessage(error, t(fallback));
}
