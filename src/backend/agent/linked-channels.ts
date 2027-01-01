import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { Effect } from "effect";
import { z } from "zod";
import { writeFileAtomically } from "../atomic-json-file";
import { isMissingFileError } from "../file-errors";
import { mcpTaskSenderId } from "./mcp-task-access";

const savedChannel = z.object({ channelId: z.string(), grantId: z.string().regex(/^[a-f0-9]{64}$/) });
const UNKNOWN_SENDER = mcpTaskSenderId("unknown");

export class LinkedChannels {
  readonly #root: string;
  readonly #senders = new Map<string, string | null>();

  constructor(mcpRoot: string) {
    this.#root = join(mcpRoot, "link-channels");
  }

  senderOf(channelId: string): string | null {
    const known = this.#senders.get(channelId);
    if (known !== undefined) return known;
    const sender = this.#read(channelId);
    this.#senders.set(channelId, sender);
    return sender;
  }

  readonly mark = Effect.fn("LinkedChannels.mark")(function* (
    this: LinkedChannels,
    channelId: string,
    senderId: string,
  ) {
    const grantId = senderId.slice(mcpTaskSenderId("").length);
    yield* writeFileAtomically(this.#path(channelId), JSON.stringify({ channelId, grantId }), {
      createDirectory: true,
    });
    this.#senders.set(channelId, senderId);
  });

  unmark(channelId: string): Effect.Effect<void> {
    return Effect.promise(() => rm(this.#path(channelId), { force: true })).pipe(
      Effect.andThen(Effect.sync(() => this.#senders.delete(channelId))),
      Effect.ignore,
    );
  }

  #read(channelId: string): string | null {
    try {
      const saved = savedChannel.parse(JSON.parse(readFileSync(this.#path(channelId), "utf8")));
      return saved.channelId === channelId ? mcpTaskSenderId(saved.grantId) : UNKNOWN_SENDER;
    } catch (error) {
      return isMissingFileError(error) ? null : UNKNOWN_SENDER;
    }
  }

  #path(channelId: string): string {
    return join(this.#root, `${createHash("sha256").update(channelId).digest("hex")}.json`);
  }
}
