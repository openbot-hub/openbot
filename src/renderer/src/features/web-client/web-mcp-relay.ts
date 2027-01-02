import { handoffReceipt } from "@openbot/contracts/handoff-receipt";
import {
  hostOnlySignInPage,
  type McpServerConfig,
  type McpSignInRelayPage,
  type McpTestResult,
  relayCallbackQuery,
  relayPageUrl,
  type SignInRelayStatus,
} from "@openbot/contracts/ipc";
import {
  decodeWebMcpSignInReturn,
  mcpSignInReturnClient,
  WEB_MCP_SIGN_IN_CHANNEL,
} from "@openbot/contracts/mcp-sign-in-return";
import { sourceText } from "@openbot/i18n/source";
import { runTeamRequest } from "@openbot/team-client";
import {
  cancelSignInRelay,
  completeSignInRelay,
  signInRelayStatus,
  startEmailSignInRelay,
  startLinkSignInRelay,
  startMcpSignInRelay,
  startMcpSignInRelayWithReturn,
  type TeamAdminRequestError,
} from "@openbot/team-client/team-admin-requests";
import type { TeamApiRequest } from "@openbot/team-client/team-api-requests";
import type { Effect } from "effect";

const POLL_MS = 1_000;

interface RelayWait {
  page: URL;
  view: McpSignInRelayPage;
  state: string | null;
  receive: (query: string) => void;
}

export interface WebMcpRelay {
  signIn: (request: TeamApiRequest, config: McpServerConfig) => Promise<McpTestResult | null>;
  signInLink: (request: TeamApiRequest, agentId: string, url: string) => Promise<McpTestResult>;
  signInEmail: (request: TeamApiRequest, key: string, address: string) => Promise<McpTestResult>;
  page: (url: string) => McpSignInRelayPage | null;
  open: (url: string) => void;
  paste: (url: string, address: string) => Promise<void>;
  cancel: (url: string) => boolean;
}

export function webMcpRelay(
  onPage: (url: string, page: McpSignInRelayPage | null) => void = () => undefined,
  hostedReturn: () => boolean = () => false,
): WebMcpRelay {
  const waits = new Map<string, RelayWait>();
  const cancels = new Map<string, () => void>();
  let channel: BroadcastChannel | null = null;
  const receiveReturn = (event: MessageEvent) => {
    const returned = decodeWebMcpSignInReturn(event.data);
    const wait = returned && [...waits.values()].find((candidate) => candidate.state === returned.state);
    if (!returned || !wait) return;
    channel?.postMessage(handoffReceipt(returned.state));
    wait.receive(returned.query);
  };
  const listenForReturns = () => {
    if (channel || typeof BroadcastChannel === "undefined") return;
    channel = new BroadcastChannel(WEB_MCP_SIGN_IN_CHANNEL);
    channel.onmessage = receiveReturn;
  };
  const stopListening = () => {
    if (waits.size > 0 || !channel) return;
    channel.close();
    channel = null;
  };
  async function follow<H>(
    request: TeamApiRequest,
    url: string,
    start: Effect.Effect<{ flowId: string }, TeamAdminRequestError>,
    chosen: string | null,
    hostOnly: H,
  ): Promise<McpTestResult | H> {
    let cancelled = false;
    let hostCancelled = false;
    let cancelFlow: (() => void) | null = null;
    const cancelWaiters = new Set<() => void>();
    const waitOrCancel = () =>
      cancelled
        ? Promise.resolve(null)
        : new Promise<null>((resolve) => {
            const done = () => {
              clearTimeout(timer);
              cancelWaiters.delete(done);
              resolve(null);
            };
            const timer = setTimeout(done, POLL_MS);
            cancelWaiters.add(done);
          });
    const cancel = () => {
      cancelled = true;
      cancelFlow?.();
      for (const wake of [...cancelWaiters]) wake();
    };
    const forgetCancel = () => {
      if (cancels.get(url) === cancel) cancels.delete(url);
    };
    cancels.set(url, cancel);
    const { flowId } = await runTeamRequest(start).catch((error: unknown) => {
      forgetCancel();
      throw error;
    });
    const cancelHostOnce = () => {
      if (hostCancelled) return Promise.resolve();
      hostCancelled = true;
      return runTeamRequest(cancelSignInRelay(request, flowId)).catch(() => undefined);
    };
    cancelFlow = () => {
      void cancelHostOnce();
    };
    if (cancelled) {
      cancelFlow();
      forgetCancel();
      return { toolCount: 0, error: sourceText("error.backend.mcpSignInCancelled") };
    }
    const status = () => runTeamRequest(signInRelayStatus(request, flowId));
    let own: RelayWait | null = null;
    const forget = () => {
      if (own !== null && waits.get(url) === own) waits.delete(url);
      stopListening();
    };
    try {
      let current: SignInRelayStatus = await status();
      while (!cancelled && !current.result && !current.authorizeUrl) {
        await waitOrCancel();
        if (cancelled) return { toolCount: 0, error: sourceText("error.backend.mcpSignInCancelled") };
        current = await status();
      }
      if (cancelled) return { toolCount: 0, error: sourceText("error.backend.mcpSignInCancelled") };
      if (current.result) return current.result;
      if (hostOnlySignInPage(current.authorizeUrl ?? "")) {
        await cancelHostOnce();
        if (cancelled) return { toolCount: 0, error: sourceText("error.backend.mcpSignInCancelled") };
        return hostOnly;
      }
      const page = webPage(current.authorizeUrl ?? "");
      if (!page) return { toolCount: 0, error: sourceText("error.backend.mcpSignInNotWebPage") };
      if (chosen !== null && page.toString() !== chosen) {
        void cancelHostOnce();
        return { toolCount: 0, error: sourceText("error.team.signInRelayLinkUnknown") };
      }
      let receive: (query: string) => void = () => undefined;
      const pasted = new Promise<string>((resolve) => {
        receive = resolve;
      });
      const listening = mcpSignInReturnClient(page.searchParams.get("redirect_uri")) === "web";
      const view = { authorizeHost: page.host, url: relayPageUrl(page), listening, pasteable: true };
      own = { page, view, state: page.searchParams.get("state"), receive };
      waits.set(url, own);
      listenForReturns();
      onPage(url, view);
      while (!cancelled) {
        const query = await Promise.race([pasted, waitOrCancel()]);
        if (cancelled) return { toolCount: 0, error: sourceText("error.backend.mcpSignInCancelled") };
        if (query !== null) {
          forget();
          current = await runTeamRequest(completeSignInRelay(request, flowId, query));
          break;
        }
        current = await status();
        if (current.result) return current.result;
      }
      if (cancelled) return { toolCount: 0, error: sourceText("error.backend.mcpSignInCancelled") };
      while (!current.result) {
        await waitOrCancel();
        if (cancelled) return { toolCount: 0, error: sourceText("error.backend.mcpSignInCancelled") };
        current = await status();
      }
      return current.result;
    } catch (error) {
      void cancelHostOnce();
      if (cancelled) return { toolCount: 0, error: sourceText("error.backend.mcpSignInCancelled") };
      throw error;
    } finally {
      forget();
      forgetCancel();
      if (!waits.has(url)) onPage(url, null);
    }
  }

  return {
    signIn: (request, config) =>
      follow(
        request,
        config.url,
        hostedReturn()
          ? startMcpSignInRelayWithReturn(request, { config }, "web")
          : startMcpSignInRelay(request, { config }),
        null,
        null,
      ),
    signInLink: (request, agentId, url) =>
      follow(request, url, startLinkSignInRelay(request, { agentId, url }), url, {
        toolCount: 0,
        error: sourceText("error.backend.mcpSignInNotWebPage"),
      }),
    signInEmail: (request, key, address) =>
      follow(request, key, startEmailSignInRelay(request, { address }), null, {
        toolCount: 0,
        error: sourceText("error.backend.mcpSignInNotWebPage"),
      }),
    page: (url) => waits.get(url)?.view ?? null,
    open: (url) => {
      const wait = waits.get(url);
      if (wait) window.open(wait.page, "_blank", "noopener,noreferrer");
    },
    paste: (url, address) => {
      const wait = waits.get(url);
      if (!wait) return Promise.reject(new Error(sourceText("error.mcp.relayEnded")));
      const query = relayCallbackQuery(address, wait.state);
      if (query === null) return Promise.reject(new Error(sourceText(pastedAddressRefusal(address))));
      wait.receive(query);
      return Promise.resolve();
    },
    cancel: (url) => {
      const stop = cancels.get(url);
      if (!stop) return false;
      stop();
      return true;
    },
  };
}

function pastedAddressRefusal(address: string) {
  return relayCallbackQuery(address, null) === null
    ? "error.mcp.relayAddressInvalid"
    : "error.team.signInRelayMismatch";
}

function webPage(address: string): URL | null {
  const url = URL.parse(address);
  return url?.protocol === "https:" ? url : null;
}
