import { RequestError } from "@agentclientprotocol/sdk";
import { describe, expect, it } from "vitest";
import { OPENCODE_ACP_FLAVOR } from "./acp-flavor-opencode";

const LOCAL_GATEWAY = {
  name: "Local Gateway",
  host: "127.0.0.1",
  baseUrl: "http://127.0.0.1:8080/v1",
  requiresKey: false,
};

const identity = (text: string) => text;
const noop = () => {};

describe("OPENCODE_ACP_FLAVOR.turnFailure", () => {
  it("reports provider failure instead of local endpoint not found when gateway returns upstream ENOTFOUND", () => {
    const error = new RequestError(
      -32603,
      "Internal error: fetch failed (cause: ENOTFOUND: getaddrinfo ENOTFOUND chatgpt.com)",
      { errorName: "provider.internal" },
    );

    const result = OPENCODE_ACP_FLAVOR.turnFailure?.(
      error,
      error.message,
      identity,
      noop,
      "gpt-6.3-astra",
      LOCAL_GATEWAY,
      false,
      false,
    );

    expect(result).toContain("The model provider failed on its side");
    expect(result).not.toContain("OpenBot cannot find 127.0.0.1");
  });

  it("still reports customEndpointNotFound when ENOTFOUND targets the configured endpoint host", () => {
    const endpoint = {
      name: "Remote Gateway",
      host: "gateway.internal.example",
      baseUrl: "https://gateway.internal.example/v1",
      requiresKey: false,
    };
    const error = new RequestError(
      -32603,
      "Internal error: fetch failed (cause: ENOTFOUND: getaddrinfo ENOTFOUND gateway.internal.example)",
      { errorName: "provider.transport" },
    );

    const result = OPENCODE_ACP_FLAVOR.turnFailure?.(
      error,
      error.message,
      identity,
      noop,
      "gpt-6.3-astra",
      endpoint,
      false,
      false,
    );

    expect(result).toContain("OpenBot cannot find gateway.internal.example");
  });
});
