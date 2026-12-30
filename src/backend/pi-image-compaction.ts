import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Effect } from "effect";
import {
  COMPACT_IMAGE_CONTEXT_SOURCE,
  IMAGE_COMPACTION_HIGH_WATER,
  IMAGE_COMPACTION_LOW_WATER,
} from "./image-context-compaction";
import { providerCall } from "./provider-client-effects";

function imageCompactionLimits(maxImages?: number): { highWater: number; lowWater: number } {
  const highWater =
    maxImages !== undefined && Number.isFinite(maxImages) && maxImages >= 1
      ? Math.max(1, Math.min(Math.floor(maxImages), IMAGE_COMPACTION_HIGH_WATER))
      : IMAGE_COMPACTION_HIGH_WATER;
  const lowWater = highWater < IMAGE_COMPACTION_HIGH_WATER ? Math.floor(highWater / 2) : IMAGE_COMPACTION_LOW_WATER;
  return { highWater, lowWater };
}

export function piImageCompactionExtensionSource(maxImages?: number): string {
  const { highWater, lowWater } = imageCompactionLimits(maxImages);
  return `${COMPACT_IMAGE_CONTEXT_SOURCE}
const HIGH_WATER = ${highWater};
const LOW_WATER = ${lowWater};

export default function (pi) {
  pi.on("context_with_system", (event) => {
    const messages = compactMessageImages(event.messages, HIGH_WATER, LOW_WATER);
    return messages === event.messages ? undefined : { messages };
  });
  pi.on("before_provider_request", (event) => {
    const payload = compactPayloadImages(event.payload, HIGH_WATER, LOW_WATER);
    return payload === event.payload ? undefined : payload;
  });
  pi.on("tool_result", (event) => {
    if (!Array.isArray(event.content)) return undefined;
    const content = capToolResultImages(event.content, HIGH_WATER);
    return content === event.content ? undefined : { content };
  });
}
`;
}

export const writePiImageCompactionExtension = Effect.fn("PiImageCompaction.writeExtension")(function* (
  folder: string,
  maxImages?: number,
) {
  const path = join(folder, "image-compaction.mjs");
  yield* providerCall(() => writeFile(path, piImageCompactionExtensionSource(maxImages), { mode: 0o600 }));
  return path;
});
