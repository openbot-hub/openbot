import { DEFAULT_PROVIDER_ACCOUNT_ID } from "@openbot/contracts/ipc";
import { describe, expect, it } from "vitest";
import { accountRailKey } from "./ProviderModelPicker";

describe("accountRailKey", () => {
  it("maps the default account to the bare provider rail key so activeKey matches railKeys", () => {
    expect(accountRailKey("claude", DEFAULT_PROVIDER_ACCOUNT_ID)).toBe("claude");
    expect(accountRailKey("claude", null)).toBe("claude");
  });

  it("qualifies non-default accounts with the provider rail prefix", () => {
    expect(accountRailKey("claude", "acct-2")).toBe("claude:acct-2");
    expect(accountRailKey("custom", "acct-2")).toBe("custom");
  });
});
