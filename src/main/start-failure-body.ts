import type { AppTranslate } from "@openbot/i18n";
import type { UnusableFolderError } from "../backend/unusable-folder";

export function unusableFolderBody(translate: AppTranslate, { path, linkTarget }: UnusableFolderError): string {
  return linkTarget === null
    ? translate("startup.folderIsFileBody", { path })
    : translate("startup.folderLinkBrokenBody", { path, target: linkTarget });
}
