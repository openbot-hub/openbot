import { readFile } from "node:fs/promises";
import { redactText } from "@openbot/logging";
import { z } from "zod";
import { type Embed, sendDiscord } from "./release-discord";

const GREEN = 0x57f287;
const YELLOW = 0xfee75c;
const RED = 0xed4245;

const noticeEvent = z.object({
  inputs: z.object({
    version: z.string().regex(/^\d+\.\d+\.\d+$/u),
    result: z.enum(["raised", "held", "paused", "failed"]),
    percentage: z.string().regex(/^(?:0|[1-9]\d?|100)$/u),
    text: z.string().trim().min(1).max(1500),
  }),
});

export function rolloutNotice(event: unknown): Embed {
  const parsed = noticeEvent.safeParse(event);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`These inputs are not valid: ${fields}.`);
  }
  const { version, result, percentage, text } = parsed.data.inputs;
  const heading = {
    raised: {
      title: percentage === "100" ? `🎉 ${version} is out to all installs` : `🟢 ${version} raised to ${percentage}%`,
      color: GREEN,
    },
    held: { title: `🟡 ${version} held at ${percentage}%`, color: YELLOW },
    paused: { title: `🔴 ${version} paused`, color: RED },
    failed: { title: `🔴 ${version} at ${percentage}%: the rollout task failed`, color: RED },
  }[result];
  return { ...heading, description: redactText(text) };
}

if (import.meta.main) {
  const path = process.env.GITHUB_EVENT_PATH;
  if (!path) throw new Error("GITHUB_EVENT_PATH is not set. Start this script from release-rollout-notice.yml.");
  await sendDiscord([rolloutNotice(JSON.parse(await readFile(path, "utf8")))]);
  process.stdout.write("The notice is sent to Discord.\n");
}
