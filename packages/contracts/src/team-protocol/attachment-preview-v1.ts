import { TEAM_API_ROUTES } from "../team-api-routes";
import { type AdminDecoder, adminRoute, type OptionalRouteCodec } from "./admin-wire";
import { teamRoutePathname } from "./route-pathname";

export const ATTACHMENT_PREVIEW_CAPABILITY = "attachment-preview-v1";

export const ATTACHMENT_PREVIEW_EDGE = 768;

export const ATTACHMENT_PREVIEW_SOURCE_BYTES = 40 * 1024 * 1024;

export const ATTACHMENT_PREVIEW_SOURCE_PIXELS = 40_000_000;

export const ATTACHMENT_PREVIEW_SOURCE_TYPES: ReadonlySet<string> = new Set(["image/jpeg", "image/png"]);

export function isAttachmentPreviewRoute(path: string): boolean {
  return /^\/v1\/attachments\/[^/]+\/preview$/u.test(teamRoutePathname(path));
}

const POSTER_QUERY = "poster";

export function attachmentPosterPath(attachmentId: string): string {
  return `${TEAM_API_ROUTES.attachmentPreview(attachmentId)}?${POSTER_QUERY}=1`;
}

export function asksForAttachmentPoster(search: URLSearchParams): boolean {
  return search.get(POSTER_QUERY) === "1";
}

const noBody: AdminDecoder = (value) => {
  if (value === undefined || value === null) return null;
  if (typeof value === "object" && !Array.isArray(value) && Object.keys(value).length === 0) return null;
  throw new Error("Invalid attachment preview request.");
};

const fileOnly: AdminDecoder = () => {
  throw new Error("Invalid attachment preview response.");
};

export const ATTACHMENT_PREVIEW_CODEC: OptionalRouteCodec = adminRoute(noBody, fileOnly);
