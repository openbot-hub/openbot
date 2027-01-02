// @vitest-environment node

import { describe, expect, it } from "vitest";
import { parseBrowserTabUserAgent, parseBrowserWindowAction } from "./browser-inputs";

const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) Mobile/15E148";

describe("browser User-Agent payloads from the renderer", () => {
  it("keeps only the tab and the User-Agent", () => {
    expect(parseBrowserTabUserAgent({ tabId: "tab-1", userAgent: iphone, extra: "dropped" })).toEqual({
      tabId: "tab-1",
      userAgent: iphone,
    });
  });

  it("reads null as the default identity", () => {
    expect(parseBrowserTabUserAgent({ tabId: "tab-1", userAgent: null })).toEqual({ tabId: "tab-1", userAgent: null });
  });

  it.each([
    ["a missing User-Agent", { tabId: "tab-1" }],
    ["a line break that would add a header", { tabId: "tab-1", userAgent: "Mozilla/5.0\r\nX-Injected: 1" }],
    ["a value over 512 characters", { tabId: "tab-1", userAgent: "x".repeat(513) }],
    ["an empty value", { tabId: "tab-1", userAgent: "" }],
    ["a leading space", { tabId: "tab-1", userAgent: ` ${iphone}` }],
    ["a character that is not ASCII", { tabId: "tab-1", userAgent: "Mozilla/5.0 é" }],
    ["a number", { tabId: "tab-1", userAgent: 5 }],
    ["a missing tab", { userAgent: iphone }],
    ["a payload that is not an object", iphone],
  ])("refuses %s", (_name, value) => {
    expect(() => parseBrowserTabUserAgent(value)).toThrow();
  });

  it("reads the detached window action with the same rules", () => {
    expect(parseBrowserWindowAction({ type: "set-user-agent", tabId: "tab-1", userAgent: null })).toEqual({
      type: "set-user-agent",
      tabId: "tab-1",
      userAgent: null,
    });
    expect(() =>
      parseBrowserWindowAction({ type: "set-user-agent", tabId: "tab-1", userAgent: "Mozilla/5.0\nX: 1" }),
    ).toThrow();
  });
});
