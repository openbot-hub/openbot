import type { McpManagementInput, McpManagementState, McpServerLink } from "@openbot/contracts/openbot-mcp";
import { SERVER_APPEARANCE_SHAPES, type ServerAppearance } from "@openbot/contracts/team-protocol/host-appearance-v1";
import { type ServerLinkNode, type ServerLinkState, ServerLinks } from "@openbot/ui/features/servers/ServerLinks";
import { createStore } from "solid-js";
import type { Meta, StoryObj } from "storybook-solidjs-vite";
import type { LinkServer } from "../src/features/servers/OpenBotMcpLinks";
import { type OpenBotMcpCalls, OpenBotMcpPanel } from "../src/features/servers/OpenBotMcpPanel";

const NAMES = [
  "Local",
  "OpenBot team",
  "Research server",
  "Studio Mac mini",
  "Hetzner VPS",
  "Home NAS",
  "Berlin office",
  "Sales box",
  "Support desk",
  "Design laptop",
  "Render farm",
  "Finance vault",
  "Lisbon VPS",
  "Ops runner",
  "Marketing iMac",
  "Lab GPU",
  "Backup node",
  "Client: Acme",
  "Client: Northwind",
  "Warsaw office",
  "Edge Tokyo",
  "Edge Frankfurt",
  "Night shift",
  "Data pipeline",
  "Recruiting",
  "Legal desk",
  "QA bench",
  "Archive",
  "Podcast studio",
  "Mobile CI",
  "Sandbox",
  "Partner hub",
];

const COLORS: `#${string}`[] = ["#ff8a3d", "#4f8cff", "#2fbf8a", "#c86bff", "#ff5c7a", "#f4c430", "#33c3d6", "#8a7dff"];

function servers(count: number): ServerLinkNode[] {
  return NAMES.slice(0, count).map((name, index) => {
    const appearance: ServerAppearance = {
      shape: SERVER_APPEARANCE_SHAPES[(index * 3 + 7) % SERVER_APPEARANCE_SHAPES.length] ?? "squircle",
      color: COLORS[index % COLORS.length] ?? null,
    };
    return { id: `server-${index}`, name, logoUrl: null, appearance, asleep: index > 0 && index % 5 === 2 };
  });
}

function pairKey(first: string, second: string) {
  return [first, second].sort().join("|");
}

function StoryLinks(props: { count: number; linked?: boolean }) {
  const nodes = servers(props.count);
  const initial: Record<string, ServerLinkState> = {};
  if (props.linked)
    nodes.forEach((server, index) => {
      if (index === 0) return;
      const self = nodes[0];
      if (self && index % 3 !== 0) initial[pairKey(self.id, server.id)] = server.asleep ? "waiting" : "linked";
      const next = nodes[index + 1];
      if (index % 4 === 1 && next)
        initial[pairKey(server.id, next.id)] = server.asleep || next.asleep ? "waiting" : "linked";
    });
  const [links, setLinks] = createStore<Record<string, ServerLinkState>>(initial);
  const set = (first: string, second: string, on: boolean) => {
    const asleep = nodes.some((server) => (server.id === first || server.id === second) && server.asleep);
    setLinks((draft) => {
      draft[pairKey(first, second)] = on ? (asleep ? "waiting" : "linked") : "off";
    });
  };
  return (
    <ServerLinks
      servers={nodes}
      state={(first, second) => links[pairKey(first, second)] ?? "off"}
      savedOn={(first, second) => (nodes.find((server) => server.id === first)?.asleep ? second : first)}
      unpublished={(_, second) => second}
      busy={false}
      onToggle={set}
      onLinkAll={(on) => {
        const self = nodes[0];
        if (self) for (const server of nodes.slice(1)) set(self.id, server.id, on);
      }}
    />
  );
}

const SLOW_SERVER_MS = 2_000;

function mcpState(hostId: string, links: McpServerLink[]): McpManagementState {
  return {
    grants: [],
    agents: [],
    actions: ["tasks"],
    activity: [],
    hostId,
    linkTools: ["channels", "channelEdit", "channelPost", "agents", "apps"],
    links,
  };
}

function changedLinks(links: McpServerLink[], input: McpManagementInput): McpServerLink[] {
  if (input.action === "unlink") return links.filter((link) => link.hostId !== input.peerHostId);
  if (input.action === "link") return [...links, { hostId: input.peerHostId, name: input.peerName, tools: [] }];
  if (input.action !== "linkTool") return links;
  return links.map((link) => {
    if (link.hostId !== input.peerHostId) return link;
    const others = (link.tools ?? []).filter((tool) => tool !== input.tool);
    return { ...link, tools: input.on ? [...others, input.tool] : others };
  });
}

function StoryMcpPanel(props: { refuses?: boolean; slow?: boolean; peers?: readonly LinkServer[] }) {
  const own: LinkServer = {
    id: "server-0",
    name: "Local",
    logoUrl: null,
    state: "online",
    kind: "local",
    role: "owner",
  };
  const states = new Map([
    [
      own.id,
      mcpState(own.id, [
        { hostId: "office", name: "Berlin office", tools: ["channels"] },
        { hostId: "nas", name: "Home NAS", tools: [] },
      ]),
    ],
    ...(props.peers ?? []).map(
      ({ id }) => [id, mcpState(id, [{ hostId: own.id, name: own.name, tools: [] }])] as const,
    ),
  ]);
  const calls: OpenBotMcpCalls = {
    listAgents: async () => [],
    manageOpenBotMcp: async (input, serverId = own.id) => {
      if (props.slow && input.action !== "list") await new Promise((done) => setTimeout(done, SLOW_SERVER_MS));
      if (props.refuses && input.action === "linkTool") throw new Error("The server did not save the change.");
      const state = states.get(serverId) ?? mcpState(serverId, []);
      const next = { ...state, links: changedLinks(state.links ?? [], input) };
      states.set(serverId, next);
      return next;
    },
  };
  return (
    <OpenBotMcpPanel
      serverId={own.id}
      calls={calls}
      servers={[own, ...(props.peers ?? [])]}
      onCopyError={() => undefined}
    />
  );
}

function peer(id: string, name: string): LinkServer {
  return { id, name, logoUrl: null, state: "online", kind: "remote", role: "owner" };
}

const meta = {
  title: "Settings/ServerLinks",
  parameters: { layout: "padded", a11y: { test: "error" } },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const Tools: Story = { name: "Tasks from linked servers", render: () => <StoryMcpPanel /> };
export const ToolsRefused: Story = {
  name: "Tasks from linked servers, change refused",
  render: () => <StoryMcpPanel refuses />,
};
export const ToolsSlow: Story = {
  name: "Tasks from linked servers, slow server",
  render: () => <StoryMcpPanel slow />,
};
export const ToolsSlowRefused: Story = {
  name: "Tasks from linked servers, slow server refuses",
  render: () => <StoryMcpPanel slow refuses />,
};
export const ToolsRenamed: Story = {
  name: "Tasks from linked servers, renamed and linked again",
  render: () => <StoryMcpPanel peers={[peer("office", "Main office"), peer("nas", "Main office")]} />,
};
export const Two: Story = { name: "2 servers", render: () => <StoryLinks count={2} /> };
export const Three: Story = { name: "3 servers, linked", render: () => <StoryLinks count={3} linked /> };
export const Four: Story = { name: "4 servers", render: () => <StoryLinks count={4} /> };
export const Six: Story = { name: "6 servers, linked", render: () => <StoryLinks count={6} linked /> };
export const Eight: Story = { name: "8 servers, linked", render: () => <StoryLinks count={8} linked /> };
export const Sixteen: Story = { name: "16 servers, linked", render: () => <StoryLinks count={16} linked /> };
export const ThirtyTwo: Story = { name: "32 servers, linked", render: () => <StoryLinks count={32} linked /> };
