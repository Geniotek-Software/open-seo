import {
  BookmarkSimpleIcon,
  BrainIcon,
  ChartLineIcon,
  ChatCenteredIcon,
  ChatsCircleIcon,
  ClipboardTextIcon,
  FileTextIcon,
  FireIcon,
  GlobeIcon,
  LinkIcon,
  MagnifyingGlassIcon,
  MapPinIcon,
  SquaresFourIcon,
  TerminalWindowIcon,
  TrendUpIcon,
} from "@phosphor-icons/react";
import { linkOptions } from "@tanstack/react-router";
import { GoogleGlyphMuted } from "@/client/features/gsc/GoogleGlyph";

export enum Tool {
  Keywords = "Keywords",
  RankTracking = "Rank Tracking",
  AiVisibility = "AI Visibility",
}

export const toolTabs = {
  [Tool.Keywords]: [
    { label: "Research", to: "/p/$projectId/keywords", icon: null },
    { label: "Saved Keywords", to: "/p/$projectId/saved", icon: null },
  ],
  [Tool.RankTracking]: [
    {
      label: "Google Search",
      to: "/p/$projectId/rank-tracking",
      icon: MagnifyingGlassIcon,
    },
    { label: "Google Maps", to: "/p/$projectId/local-seo", icon: MapPinIcon },
  ],
  [Tool.AiVisibility]: [
    {
      label: "Research",
      to: "/p/$projectId/ai-visibility/research",
      icon: MagnifyingGlassIcon,
    },
    {
      label: "Explorer",
      to: "/p/$projectId/prompt-explorer",
      icon: ChatCenteredIcon,
    },
    {
      label: "Tracking",
      to: "/p/$projectId/ai-visibility",
      icon: ChartLineIcon,
    },
  ],
} as const;

type TabRoute = (typeof toolTabs)[Tool][number]["to"];

function tabKey(projectId: string, tool: Tool) {
  return `openseo:tab:${projectId}:${tool}`;
}

// Only an explicit tab choice changes the sidebar destination. Following a
// deep link, including a link to another project's report, never changes it.
export function rememberTab(projectId: string, tool: Tool, to: TabRoute) {
  try {
    localStorage.setItem(tabKey(projectId, tool), to);
  } catch {
    // Navigation still works when browser storage is unavailable.
  }
}

function sidebarDestination(projectId: string, tool: Tool) {
  const tabs = toolTabs[tool];
  const initial =
    tool === Tool.AiVisibility ? "/p/$projectId/ai-visibility" : tabs[0].to;
  try {
    const saved = localStorage.getItem(tabKey(projectId, tool));
    return tabs.find((tab) => tab.to === saved)?.to ?? initial;
  } catch {
    return initial;
  }
}

const projectNavItems = [
  {
    to: "/p/$projectId" as const,
    label: "Dashboard",
    icon: SquaresFourIcon,
    // Without exact matching, the index path is a prefix of every project
    // route and the Dashboard item would render active everywhere.
    activeOptions: { exact: true, includeSearch: false },
  },
  {
    to: "/p/$projectId/keywords" as const,
    label: "Keyword Research",
    icon: MagnifyingGlassIcon,
  },
  {
    to: "/p/$projectId/saved" as const,
    label: "Saved Keywords",
    icon: BookmarkSimpleIcon,
  },
  {
    to: "/p/$projectId/rank-tracking" as const,
    label: "Rank Tracking",
    icon: TrendUpIcon,
  },
  {
    to: "/p/$projectId/traffic" as const,
    label: "Website Traffic",
    icon: ChartLineIcon,
  },
  {
    to: "/p/$projectId/search-performance" as const,
    label: "Organic Search",
    icon: GoogleGlyphMuted,
  },
  {
    to: "/p/$projectId/domain" as const,
    label: "Domain Overview",
    icon: GlobeIcon,
  },
  {
    to: "/p/$projectId/backlinks" as const,
    label: "Backlinks",
    icon: LinkIcon,
  },
  {
    to: "/p/$projectId/audit" as const,
    label: "SEO / GEO Live Audit",
    icon: ClipboardTextIcon,
  },
  {
    to: "/p/$projectId/heatmaps" as const,
    label: "Behavior & Heatmaps",
    icon: FireIcon,
  },
  {
    to: "/p/$projectId/ai-visibility" as const,
    label: "Prompt Tracking",
    icon: ChartLineIcon,
    activeOptions: { exact: true, includeSearch: false },
  },
  {
    to: "/p/$projectId/ai-visibility/research" as const,
    label: "Prompt Research",
    icon: MagnifyingGlassIcon,
  },
  {
    to: "/p/$projectId/prompt-explorer" as const,
    label: "Prompt Explorer",
    icon: ChatCenteredIcon,
  },
  {
    to: "/p/$projectId/reports" as const,
    label: "Reports",
    icon: FileTextIcon,
  },
  {
    to: "/p/$projectId/context" as const,
    label: "Context",
    icon: BrainIcon,
  },
] as const;

// Project-independent. Rendered inside the project "AI Tools" group when a project
// is selected, and on its own (connectNavGroup) when none is.
const aiNavItem = linkOptions({
  to: "/ai" as const,
  label: "Agent setup",
  icon: TerminalWindowIcon,
});

// Shown only when no project is selected; with a project, Agent setup lives in
// the "AI Tools" group below.
export const connectNavGroup = {
  label: "AI Tools",
  items: [aiNavItem],
};

function getProjectNavItems(projectId: string) {
  return linkOptions(
    projectNavItems.map((item) => ({
      ...item,
      params: { projectId },
      search: {},
    })),
  );
}

export function getProjectNavGroups(
  projectId: string,
  hasAgentAccess = false,
) {
  const all = getProjectNavItems(projectId);
  const byPath = (path: (typeof projectNavItems)[number]["to"]) =>
    all.find((i) => i.to === path)!;

  return [
    {
      label: "Overview",
      items: [
        byPath("/p/$projectId"),
        ...(hasAgentAccess
          ? [
              linkOptions({
                to: "/agent" as const,
                label: "Agent",
                icon: ChatsCircleIcon,
                search: { project: projectId },
              }),
            ]
          : []),
      ],
    },
    {
      label: "Analytics",
      items: [
        byPath("/p/$projectId/traffic"),
        byPath("/p/$projectId/search-performance"),
        byPath("/p/$projectId/heatmaps"),
        byPath("/p/$projectId/audit"),
        {
          ...byPath("/p/$projectId/rank-tracking"),
          to: sidebarDestination(projectId, Tool.RankTracking),
        },
        byPath("/p/$projectId/saved"),
      ],
    },
    {
      label: "Research",
      items: [
        {
          ...byPath("/p/$projectId/keywords"),
          to: sidebarDestination(projectId, Tool.Keywords),
        },
        byPath("/p/$projectId/domain"),
        byPath("/p/$projectId/backlinks"),
      ],
    },
    {
      label: "AI Visibility",
      items: [
        byPath("/p/$projectId/ai-visibility/research"),
        byPath("/p/$projectId/prompt-explorer"),
        byPath("/p/$projectId/ai-visibility"),
      ],
    },
    {
      label: "AI Tools",
      items: [
        byPath("/p/$projectId/reports"),
        byPath("/p/$projectId/context"),
        aiNavItem,
      ],
    },
  ];
}

export const dataforseoHelpLinkOptions = linkOptions({
  to: "/help/dataforseo-api-key",
});
