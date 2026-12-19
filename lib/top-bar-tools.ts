/**
 * Top bar quick tools are contextual: each screen lists the extra tools that
 * fit it, and screens with no extra tools show nothing. The compact tool ids
 * keep this module free of icon imports so it can be tested directly.
 */
export const TOP_BAR_TOOL_IDS = [
  "plan",
  "ai",
  "predictor",
  "splits",
  "convert",
  "form",
  "zones",
  "stamina",
  "age",
] as const;

export type TopBarToolId = (typeof TOP_BAR_TOOL_IDS)[number];

const INTERVALS_ONLY_TOOLS: ReadonlySet<TopBarToolId> = new Set([
  "predictor",
  "splits",
  "convert",
  "form",
  "zones",
  "stamina",
  "age",
]);

const SCREEN_TOOL_MAP: readonly {
  prefix: string;
  tools: readonly TopBarToolId[];
}[] = [
  // The calendar fills the top bar slot with its own actions, so it does not
  // list generic tools here.
  { prefix: "/activities", tools: ["splits", "convert", "predictor"] },
  {
    prefix: "/fitness",
    tools: ["predictor", "splits", "convert", "form", "zones", "stamina", "age"],
  },
  { prefix: "/insights", tools: ["form", "stamina", "age"] },
  { prefix: "/planning", tools: ["ai"] },
  { prefix: "/ai", tools: ["plan"] },
];

function normalizePath(pathname: string): string {
  const withoutQuery = pathname.split(/[?#]/, 1)[0] ?? pathname;
  if (withoutQuery.length > 1 && withoutQuery.endsWith("/")) {
    return withoutQuery.slice(0, -1);
  }
  return withoutQuery;
}

/** Tool ids allowed on a screen. Empty means the top bar shows no tools. */
export function getScreenToolIds(pathname: string): TopBarToolId[] {
  const path = normalizePath(pathname);
  const entry = SCREEN_TOOL_MAP.find(
    (item) => path === item.prefix || path.startsWith(`${item.prefix}/`),
  );
  return entry ? [...entry.tools] : [];
}

/** True when at least one allowed tool can be shown for the connection. */
export function hasVisibleTopBarTools(
  pathname: string,
  intervalsConnected: boolean,
): boolean {
  return getScreenToolIds(pathname).some(
    (id) => intervalsConnected || !INTERVALS_ONLY_TOOLS.has(id),
  );
}

export function isIntervalsOnlyTool(id: TopBarToolId): boolean {
  return INTERVALS_ONLY_TOOLS.has(id);
}
