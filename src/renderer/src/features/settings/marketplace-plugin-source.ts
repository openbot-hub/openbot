import type { ServerSummary } from "@openbot/contracts/ipc";
import { ONEDRIVE_MCP_PLUGINS } from "@openbot/contracts/onedrive-mcp";
import { OUTLOOK_MCP_PLUGINS } from "@openbot/contracts/outlook-mcp";
import {
  type CatalogPlugin,
  type PluginCatalog,
  pluginsForHost,
  withBundledPlugins,
} from "@openbot/contracts/plugin-catalog";
import {
  createPluginShareUrl,
  OPENBOT_PLUGIN_ORIGIN,
  OPENBOT_PLUGIN_PATH_PREFIX,
} from "@openbot/contracts/plugin-links";
import { ONEDRIVE_MCP_CAPABILITY } from "@openbot/contracts/team-protocol/onedrive-mcp-v1";
import { OUTLOOK_MCP_CAPABILITY } from "@openbot/contracts/team-protocol/outlook-mcp-v1";
import type { MarketplacePluginDetail } from "@openbot/ui/features/settings/marketplace-plugins";
import { createSignal } from "solid-js";
import { serverSupportsCapability } from "../servers/server-capabilities";
import { MARKETPLACE_PLUGINS } from "./marketplace-plugin-catalog";

const CATALOG_LIFETIME_MS = 30 * 60 * 1000;

const BUNDLED_SLUGS: ReadonlySet<string> = new Set(MARKETPLACE_PLUGINS.map((plugin) => plugin.slug));

const BUNDLED_PLUGINS: readonly MarketplacePluginDetail[] = MARKETPLACE_PLUGINS.map(withAccountServiceIcons);
const BUILT_IN_PLUGINS = [
  { capability: OUTLOOK_MCP_CAPABILITY, plugins: OUTLOOK_MCP_PLUGINS.map(marketplacePluginDetail) },
  { capability: ONEDRIVE_MCP_CAPABILITY, plugins: ONEDRIVE_MCP_PLUGINS.map(marketplacePluginDetail) },
] as const;

const [loadedPlugins, setLoadedPlugins] = createSignal<readonly MarketplacePluginDetail[] | null>(null);
let loadedAt = Number.NEGATIVE_INFINITY;
let pending: Promise<void> | null = null;

export function marketplacePlugins(): readonly MarketplacePluginDetail[] {
  const base = loadedPlugins() ?? BUNDLED_PLUGINS;
  return withBuiltInPlugins(
    base,
    BUILT_IN_PLUGINS.flatMap((builtIn) => builtIn.plugins),
  );
}

function withBuiltInPlugins(
  base: readonly MarketplacePluginDetail[],
  builtIn: readonly MarketplacePluginDetail[],
): MarketplacePluginDetail[] {
  const listed = new Set(base.map((plugin) => plugin.slug));
  return [...base, ...builtIn.filter((plugin) => !listed.has(plugin.slug))];
}

export function marketplacePluginsForServer(server: ServerSummary | undefined): MarketplacePluginDetail[] {
  const hostLoadsCatalog = server?.kind !== "remote" || serverSupportsCapability(server, "plugin-catalog-v1");
  const base = pluginsForHost(loadedPlugins() ?? BUNDLED_PLUGINS, BUNDLED_SLUGS, hostLoadsCatalog);
  const supported = BUILT_IN_PLUGINS.filter(
    (builtIn) => server?.kind !== "remote" || serverSupportsCapability(server, builtIn.capability),
  ).flatMap((builtIn) => builtIn.plugins);
  const unsupported = new Set(
    BUILT_IN_PLUGINS.flatMap((builtIn) => builtIn.plugins.map((plugin) => plugin.slug)).filter(
      (slug) => !supported.some((plugin) => plugin.slug === slug),
    ),
  );
  return withBuiltInPlugins(
    base.filter((plugin) => !unsupported.has(plugin.slug)),
    supported,
  );
}

export function loadMarketplacePlugins(read: () => Promise<PluginCatalog | null>): Promise<void> {
  if (pending) return pending;
  if (Date.now() - loadedAt < CATALOG_LIFETIME_MS) return Promise.resolve();
  pending = read()
    .then((catalog) => {
      if (!catalog || catalog.plugins.length === 0) return;
      const remote = catalog.plugins.map((plugin) => withAccountServiceIcons(marketplacePluginDetail(plugin)));
      setLoadedPlugins(withBundledPlugins(remote, BUNDLED_PLUGINS));
      loadedAt = Date.now();
    })
    .catch(() => undefined)
    .finally(() => {
      pending = null;
    });
  return pending;
}

export function marketplacePluginDetail(plugin: CatalogPlugin): MarketplacePluginDetail {
  return {
    id: `plugin-${plugin.slug}`,
    slug: plugin.slug,
    name: plugin.name,
    tagline: plugin.tagline,
    description: plugin.description,
    category: plugin.category,
    creatorName: plugin.creatorName,
    iconUrl: plugin.iconUrl,
    version: plugin.version,
    prompts: plugin.prompts,
    apps: plugin.apps,
    websiteUrl: plugin.websiteUrl,
    privacyPolicyUrl: plugin.privacyPolicyUrl,
    termsUrl: plugin.termsUrl,
    skills: [],
    installs: 0,
    featured: plugin.featured,
    updatedAt: plugin.updatedAt,
    shareUrl: createPluginShareUrl(plugin.slug),
  };
}

function accountServiceIconUrl(slug: string, iconUrl: string | null, appId?: string): string | null {
  if (!iconUrl) return null;
  const url = new URL(`${OPENBOT_PLUGIN_PATH_PREFIX}icon/${encodeURIComponent(slug)}`, OPENBOT_PLUGIN_ORIGIN);
  if (appId) url.searchParams.set("app", appId);
  return url.toString();
}

function withAccountServiceIcons(plugin: MarketplacePluginDetail): MarketplacePluginDetail {
  return {
    ...plugin,
    iconUrl: accountServiceIconUrl(plugin.slug, plugin.iconUrl),
    apps: plugin.apps.map((app) => ({ ...app, iconUrl: accountServiceIconUrl(plugin.slug, app.iconUrl, app.id) })),
  };
}
