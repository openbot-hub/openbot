/**
 * Plugins in the header panel of the public site.
 *
 * Generated from marketplace/plugin-catalog/ by scripts/build-plugin-catalog.ts.
 * Do not edit by hand.
 */

export interface SitePanelPlugin {
  slug: string;
  name: string;
  tagline: string;
}

export const SITE_PANEL_PLUGINS: readonly SitePanelPlugin[] = [
  { slug: "aave", name: "Aave", tagline: "Aave data and transactions" },
  { slug: "canva", name: "Canva", tagline: "Designs, assets and exports" },
  { slug: "figma", name: "Figma", tagline: "Designs and prototypes" },
  { slug: "notion", name: "Notion", tagline: "Docs and knowledge base" },
  { slug: "1inch", name: "1inch", tagline: "API docs and SDK examples" },
  { slug: "21st", name: "21st", tagline: "React UI component catalog" },
];
