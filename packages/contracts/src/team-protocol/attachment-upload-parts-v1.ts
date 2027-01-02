import { ATTACHMENT_LIMITS, INPUT_LIMITS } from "../input-limits";
import {
  type AdminDecoder,
  adminRoute,
  count,
  empty,
  fields,
  identifier,
  nullable,
  type OptionalRouteCodec,
  oneOf,
  string,
} from "./admin-wire";

export const ATTACHMENT_UPLOAD_PARTS_CAPABILITY = "attachment-upload-parts-v1";

export const ATTACHMENT_UPLOAD_PART_BYTES = 8 * 1024 * 1024;

export const ATTACHMENT_UPLOAD_PARTS_ROUTES = {
  begin: "/v1/attachment-uploads/begin",
  part: "/v1/attachment-uploads/part",
  finish: "/v1/attachment-uploads/finish",
  abort: "/v1/attachment-uploads/abort",
} as const;

const fileSize: AdminDecoder = (value) => {
  const size = count(value);
  if (size === 0 || Number(size) > ATTACHMENT_LIMITS.fileBytes) throw new Error("Invalid attachment size.");
  return size;
};

export const ATTACHMENT_UPLOAD_PARTS_CODECS: ReadonlyMap<string, OptionalRouteCodec> = new Map([
  [
    ATTACHMENT_UPLOAD_PARTS_ROUTES.begin,
    adminRoute(
      fields({ name: string(INPUT_LIMITS.attachmentName), size: fileSize }),
      fields({ uploadId: identifier, partBytes: count }),
    ),
  ],
  [ATTACHMENT_UPLOAD_PARTS_ROUTES.part, adminRoute(empty, fields({ receivedBytes: count }))],
  [
    ATTACHMENT_UPLOAD_PARTS_ROUTES.finish,
    adminRoute(
      fields({ uploadId: identifier }),
      fields({
        id: identifier,
        name: string(INPUT_LIMITS.attachmentName),
        size: count,
        kind: oneOf("image", "file"),
        mimeType: string(INPUT_LIMITS.mimeType),
        previewKind: oneOf("image", "pdf", "text", "none"),
        previewUrl: nullable(string(INPUT_LIMITS.avatarUrl)),
      }),
    ),
  ],
  [ATTACHMENT_UPLOAD_PARTS_ROUTES.abort, adminRoute(fields({ uploadId: identifier }), empty)],
]);

export function attachmentUploadPartPath(uploadId: string, index: number, sha256: string): string {
  return `${ATTACHMENT_UPLOAD_PARTS_ROUTES.part}?${new URLSearchParams({ uploadId, index: String(index), sha256 })}`;
}
