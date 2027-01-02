import { randomBytes } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AgentSummary, AgentTemplateSkill } from "@openbot/contracts/ipc";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";
import { AgentTemplateService } from "./agent-template-service";
import { SHARED_GAMES_FILE, SharedGamesStore } from "./shared-games-store";
import { StudioGameSharing } from "./studio-game-sharing";

function makeAgent(name: string, workspacePath: string): AgentSummary {
  return {
    id: "agent-1",
    name,
    title: "Helper",
    description: "Helps with tasks",
    notifications: false,
    provider: "codex",
    model: "gpt-5.4",
    reasoningEffort: "medium",
    threadId: null,
    workspacePath,
    preview: "",
    updatedAt: "2027-01-01T00:00:00.000Z",
    avatarSeed: "builder",
    avatarHue: null,
    avatarUrl: null,
  };
}

describe("publish-time secret redaction", () => {
  it("refuses sharing a studio app when remix is off and the agent name holds a secret", async () => {
    const directory = await mkdtemp(join(tmpdir(), "openbot-studio-secret-"));
    const token = `ghp_${randomBytes(18).toString("hex")}`;
    try {
      await writeFile(join(directory, "index.html"), "<!doctype html><html><head></head><body>ok</body></html>");
      const store = new SharedGamesStore(join(directory, SHARED_GAMES_FILE));
      await Effect.runPromise(store.initialize());
      const agent = makeAgent(`Game ${token}`, directory);
      let published = 0;
      const sharing = new StudioGameSharing({
        store,
        agent: () => agent,
        sites: {
          publish: () => {
            published += 1;
            return Effect.die("publish should not run");
          },
          replace: () => Effect.die("replace should not run"),
          delete: () => Effect.void,
          list: () => Effect.succeed({ sites: [] }),
          setLiveCreditCap: () => Effect.die("unused"),
          buySiteSlots: () => Effect.die("unused"),
        },
        folder: directory,
        localSites: true,
        signedIn: () => true,
        saveAnswers: () => Effect.void,
      });

      const result = await Effect.runPromise(sharing.request({ kind: "share", agentId: agent.id }, agent));
      expect(result).toEqual({ kind: "refused", problem: "secret" });
      expect(published).toBe(0);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("redacts routine name secrets in publish errors and refuses secrets in skill names", async () => {
    const token = `ghp_${randomBytes(18).toString("hex")}`;
    const agent = makeAgent("Helper", tmpdir());
    let uploads = 0;

    const makeService = (routineName: string, skills: AgentTemplateSkill[]) =>
      new AgentTemplateService(
        {
          requestAuthorized: () => {
            uploads += 1;
            return Effect.die("requestAuthorized should not run");
          },
          downloadAuthorized: () => Effect.die("unused"),
          resolveApiUrl: (path) => `https://openbot.run${path}`,
        },
        {
          listAgents: () => [agent],
          listRoutines: () => [
            {
              name: routineName,
              instruction: "Say hello",
              active: true,
              trigger: { schedule: { kind: "daily", time: "09:00", days: { kind: "every-day" } } },
            },
          ],
          resolveAvatar: () => null,
          createAgentProfile: () => Effect.die("unused"),
          setAvatar: () => Effect.die("unused"),
          createRoutine: () => ({ id: "r1" }),
          deleteAgent: () => Effect.void,
        },
        {
          listTemplateSkills: () => Effect.succeed(skills),
          installVersion: () => Effect.die("unused"),
          library: () => ({
            list: () => Effect.succeed([]),
            create: () => Effect.die("unused"),
            revise: () => Effect.die("unused"),
            bundle: () => Effect.die("unused"),
            withdraw: () => Effect.void,
            templateOrigin: () => Effect.succeed(null),
          }),
          installLocal: () => Effect.die("unused"),
        },
      );

    const routineFailure = await Effect.runPromise(
      Effect.flip(
        makeService(`Deploy ${token}`, [
          { kind: "embedded", slug: "clean-skill", name: "Clean Skill", markdown: "# Clean" },
        ]).publish({ agentId: agent.id, card: null }),
      ),
    );
    const routineMessage =
      routineFailure.cause instanceof Error ? routineFailure.cause.message : String(routineFailure);
    expect(routineMessage).toContain("[redacted]");
    expect(routineMessage).not.toContain(token);

    const embeddedSkillFailure = await Effect.runPromise(
      Effect.flip(
        makeService("Clean routine", [
          {
            kind: "embedded",
            slug: "bad-skill",
            name: `Skill ${token}`,
            markdown: "# Clean markdown",
          },
        ]).publish({ agentId: agent.id, card: null }),
      ),
    );
    const embeddedMessage =
      embeddedSkillFailure.cause instanceof Error ? embeddedSkillFailure.cause.message : String(embeddedSkillFailure);
    expect(embeddedMessage).toContain("[redacted]");
    expect(embeddedMessage).not.toContain(token);

    const marketplaceSkillFailure = await Effect.runPromise(
      Effect.flip(
        makeService("Clean routine", [
          {
            kind: "marketplace",
            slug: "mkt-skill",
            name: `Listed ${token}`,
            skillId: "skill-1",
            versionId: "ver-1",
            version: 1,
          },
        ]).publish({ agentId: agent.id, card: null }),
      ),
    );
    const marketplaceMessage =
      marketplaceSkillFailure.cause instanceof Error
        ? marketplaceSkillFailure.cause.message
        : String(marketplaceSkillFailure);
    expect(marketplaceMessage).toContain("[redacted]");
    expect(marketplaceMessage).not.toContain(token);

    expect(uploads).toBe(0);
  });
});
