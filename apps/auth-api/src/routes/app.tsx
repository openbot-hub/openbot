import { createFileRoute } from "@tanstack/solid-router";
import { WEB_APPEARANCE_BOOT_SCRIPT } from "../../../../src/renderer/src/features/web-client/web-appearance-boot";
import { WEB_HEADERS, WEB_TITLE } from "../../../web/metadata";
import { OPENBOT_HOME_SOCIAL_IMAGE, pageSocialImageMeta } from "../lib/site-metadata";

export const Route = createFileRoute("/app")({
  ssr: false,
  head: ({ match }) => {
    const image = pageSocialImageMeta(OPENBOT_HOME_SOCIAL_IMAGE, match.context.siteUrl);
    return {
      meta: [
        { title: WEB_TITLE },
        { name: "robots", content: WEB_HEADERS["X-Robots-Tag"] },
        ...image.openGraph,
        { name: "twitter:card", content: "summary_large_image" },
        ...image.twitter,
      ],
      scripts: [{ children: WEB_APPEARANCE_BOOT_SCRIPT }],
    };
  },
  headers: () => WEB_HEADERS,
});
