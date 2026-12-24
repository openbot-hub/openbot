import type { ServerResponse } from "node:http";
import { TEAM_API_ROUTES } from "@openbot/contracts/team-api-routes";

const VIEWER_PAGE_PATH = new RegExp(
  `^${TEAM_API_ROUTES.remoteScreen.sessions}/([A-Za-z0-9-]+)/(?:viewer|moonlight/stream\\.html)(?:\\?|$)`,
  "u",
);

export function viewerPageSessionId(method: string | undefined, path: string): string | null {
  return method === "GET" ? (VIEWER_PAGE_PATH.exec(path)?.[1] ?? null) : null;
}

export function sendRefusedViewerPage(response: ServerResponse, status: number, sessionId: string, text: string): void {
  const refusal = JSON.stringify({ source: "openbot-moonlight", type: "viewer-state", sessionId, state: "error" });
  response.writeHead(status, {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Security-Policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(
    `<!doctype html><meta charset="utf-8"><title>OpenBot Moonlight Remote</title><meta name="color-scheme" content="dark"><style>html,body{margin:0;width:100%;height:100%;background:#090b0c;color:#fff;font:14px system-ui}main{display:grid;place-items:center;height:100%}</style><main>${text}</main><script>addEventListener("load",()=>parent.postMessage(${refusal},"*"))</script>`,
  );
}
