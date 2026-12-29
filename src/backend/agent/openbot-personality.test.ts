import { describe, expect, it } from "vitest";
import { finishCheckPrompt } from "./finish-check";
import { openBotInitiativeRule, openBotOpeningPersonality } from "./openbot-personality";

describe("openBotInitiativeRule", () => {
  it("tells agents to discuss ideas first and clarify open-ended tasks before acting", () => {
    const claudeRule = openBotInitiativeRule("AskUserQuestion");
    expect(claudeRule).toContain("Discuss ideas first; do not draft or open openbot.ask_ui cards until asked to act.");
    expect(claudeRule).toContain("open-ended or unclear tasks");
    expect(claudeRule).toContain("AskUserQuestion");
    expect(claudeRule).toContain("Act with smart defaults on clear reversible steps.");
    expect(claudeRule).toContain("openbot.ask_ui");

    const codexRule = openBotInitiativeRule("openbot.ask_user");
    expect(codexRule).toContain("openbot.ask_user");
    expect(codexRule).not.toContain("AskUserQuestion");
  });
});

describe("openBotOpeningPersonality", () => {
  it("lists both instruction file names once without duplicating the configured file", () => {
    const agentsLead = openBotOpeningPersonality("natural", "AGENTS.md", "Mina", "Editor");
    expect(agentsLead).toContain("Profile and AGENTS.md/CLAUDE.md override these defaults:");
    expect(agentsLead.match(/AGENTS\.md/g)).toHaveLength(1);

    const claudeLead = openBotOpeningPersonality("natural", "CLAUDE.md", "Mina", "Editor");
    expect(claudeLead).toContain("Profile and CLAUDE.md/AGENTS.md override these defaults:");
    expect(claudeLead.match(/CLAUDE\.md/g)).toHaveLength(1);
  });
});

describe("finishCheckPrompt", () => {
  it("accepts answered ideas as done and open-ended goal questions as user input", () => {
    const prompt = finishCheckPrompt({
      request: ["I am thinking about running one new creative test campaign each day."],
      context: [],
      steps: [],
      plan: null,
      answer: "Let us talk through the budget and goal before we create a draft campaign.",
      continuations: 0,
    });

    expect(prompt).toContain("Questions, ideas, chat messages, or opinion requests are done once answered.");
    expect(prompt).toContain("missing goal or direction on open-ended work");
  });
});
