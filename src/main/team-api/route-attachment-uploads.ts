import { basename } from "node:path";
import { INPUT_LIMITS } from "@openbot/contracts/input-limits";
import { ATTACHMENT_UPLOAD_PARTS_ROUTES } from "@openbot/contracts/team-protocol/attachment-upload-parts-v1";
import { sourceText } from "@openbot/i18n/source";
import { runCauseEffect } from "../../backend/effect-boundary";
import type { TeamApiAttachmentUploads } from "./dependencies";
import { HttpError } from "./http-error";
import type { RouteOutcome, TeamApiRequestContext } from "./request-context";
import { queryIndex, querySha256, readBinary, readJson, stringField } from "./request-helpers";
import { answer } from "./route-agent-import";

const ROUTES: ReadonlySet<string> = new Set(Object.values(ATTACHMENT_UPLOAD_PARTS_ROUTES));

export async function routeAttachmentUploads(
  context: TeamApiRequestContext,
  uploads: TeamApiAttachmentUploads | undefined,
): Promise<RouteOutcome> {
  const { method, url, member, request, json } = context;
  if (method !== "POST" || !uploads || !ROUTES.has(url.pathname)) return "unmatched";

  switch (url.pathname) {
    case ATTACHMENT_UPLOAD_PARTS_ROUTES.begin: {
      const body = await readJson(request);
      const name = stringField(body, "name", false, INPUT_LIMITS.attachmentName);
      if (basename(name) !== name || name === "." || name === "..")
        throw new HttpError(400, sourceText("error.team.attachmentNameRequired"));
      const { size } = body;
      if (typeof size !== "number" || !Number.isSafeInteger(size) || size < 0)
        throw new HttpError(400, "size is required.");
      return json(200, await answer(() => runCauseEffect(uploads.begin({ name, size }, member.id)), 400));
    }
    case ATTACHMENT_UPLOAD_PARTS_ROUTES.part: {
      const uploadId = url.searchParams.get("uploadId");
      if (!uploadId || uploadId.length > 128) throw new HttpError(400, "uploadId is required.");
      const input = {
        uploadId,
        index: queryIndex(url.searchParams.get("index")),
        sha256: querySha256(url.searchParams.get("sha256")),
      };
      const read = (limit: number) =>
        readBinary(request, limit).catch((error: unknown) => {
          if (error instanceof HttpError && error.status === 413)
            throw new HttpError(413, sourceText("error.attachment.uploadPartInvalid"));
          throw error;
        });
      return json(200, await answer(() => runCauseEffect(uploads.writePart(input, read, member.id)), 400));
    }
    case ATTACHMENT_UPLOAD_PARTS_ROUTES.finish: {
      const uploadId = stringField(await readJson(request), "uploadId");
      return json(200, await answer(() => runCauseEffect(uploads.finish(uploadId, member.id)), 400));
    }
    case ATTACHMENT_UPLOAD_PARTS_ROUTES.abort:
      await runCauseEffect(uploads.abort(stringField(await readJson(request), "uploadId"), member.id));
      return json(200, {});
  }
  return "unmatched";
}
