import { MarkdownMessageText } from "@openbot/ui/features/conversation/MarkdownMessageText";
import { render, screen } from "@solidjs/testing-library";
import { describe, expect, it, vi } from "vitest";

function renderMessage(body: string, agentReply?: boolean) {
  return render(() => (
    <MarkdownMessageText
      body={body}
      {...(agentReply === undefined ? {} : { agentReply })}
      agents={[]}
      onSelectAgent={vi.fn()}
      onOpenLink={vi.fn()}
    />
  ));
}

describe("ordered list numbering", () => {
  it("preserves the numbers typed in a sent user message", () => {
    renderMessage("1. first\n3. third\n12. twelfth", false);
    const items = screen.getAllByRole("listitem");
    expect(items.map((item) => item.getAttribute("value"))).toEqual(["1", "3", "12"]);
  });

  it("preserves nested numbers and parenthesis markers", () => {
    renderMessage("2) two\n   1. nested\n   9. nine\n7) seven", false);
    expect(screen.getAllByRole("listitem").map((item) => item.getAttribute("value"))).toEqual(["2", "1", "9", "7"]);
  });

  it("keeps standard sequential Markdown numbering for agent replies", () => {
    renderMessage("1. first\n1. second", true);
    expect(screen.getAllByRole("listitem").map((item) => item.getAttribute("value"))).toEqual([null, null]);
  });

  it("does not add values to unordered lists or other Markdown consumers", () => {
    renderMessage("- first\n- second\n\n1. first\n3. third");
    expect(screen.getAllByRole("listitem").map((item) => item.getAttribute("value"))).toEqual([null, null, null, null]);
  });
});
