import { describe, expect, it } from "vitest";
import { chatLinkRoute } from "./chat-link-route";
import { forgetIncomingLink, readIncomingLink } from "./incoming-links";

describe("chatLinkRoute", () => {
  it("builds an in-app route for a web app agent chat link without a thread", () => {
    const url = "https://openbot.run/app?chat=srv-1&chatAgent=agent-1";
    const route = chatLinkRoute(url);
    expect(route).not.toBeNull();
    if (!route) return;
    expect(route.pathname).toBe("/chat-link");
    expect(readIncomingLink(route.params.request)).toEqual({
      kind: "chat",
      url,
      link: { serverId: "srv-1", agentId: "agent-1", threadId: null },
    });
    forgetIncomingLink(route.params.request);
  });

  it("builds an in-app route for a web app chat link with a thread", () => {
    const url = "https://openbot.run/app?chat=srv-1&chatAgent=agent-1&chatThread=thread-9";
    const route = chatLinkRoute(url);
    expect(route).not.toBeNull();
    if (!route) return;
    expect(route.pathname).toBe("/chat-link");
    expect(readIncomingLink(route.params.request)).toEqual({
      kind: "chat",
      url,
      link: { serverId: "srv-1", agentId: "agent-1", threadId: "thread-9" },
    });
    forgetIncomingLink(route.params.request);
  });

  it("builds an in-app route for an openbot://chat deep link with and without a thread", () => {
    const plain = "openbot://chat/srv-2/agent-2";
    const first = chatLinkRoute(plain);
    expect(first).not.toBeNull();
    if (!first) return;
    expect(first.pathname).toBe("/chat-link");
    expect(readIncomingLink(first.params.request)).toEqual({
      kind: "chat",
      url: plain,
      link: { serverId: "srv-2", agentId: "agent-2", threadId: null },
    });
    forgetIncomingLink(first.params.request);

    const threaded = "openbot://chat/srv-2/agent-2?thread=task-42";
    const second = chatLinkRoute(threaded);
    expect(second).not.toBeNull();
    if (!second) return;
    expect(readIncomingLink(second.params.request)).toEqual({
      kind: "chat",
      url: threaded,
      link: { serverId: "srv-2", agentId: "agent-2", threadId: "task-42" },
    });
    forgetIncomingLink(second.params.request);
  });

  it("returns null for non-chat links", () => {
    expect(chatLinkRoute("https://example.com/app?chat=srv-1&chatAgent=agent-1")).toBeNull();
    expect(chatLinkRoute("https://openbot.run/app?email=srv-1&emailAccount=acc-1&emailMessage=msg-1")).toBeNull();
    expect(chatLinkRoute("openbot://evil/srv-1/agent-1")).toBeNull();
    expect(chatLinkRoute("javascript:alert(1)")).toBeNull();
  });
});
