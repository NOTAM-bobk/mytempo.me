/**
 * Known Garmin MCP servers offered as presets in Settings.
 * Client-safe: labels, URLs, auth modes, and short setup steps only.
 */

export const GARMIN_MCP_PRESET_IDS = [
  "community",
  "missing",
  "garmin",
  "custom",
] as const;

export type GarminMcpPresetId = (typeof GARMIN_MCP_PRESET_IDS)[number];

export type GarminMcpAuthMode = "token" | "oauth" | "url" | "custom";

export type GarminMcpPreset = {
  id: GarminMcpPresetId;
  name: string;
  /** Fixed server URL, or null when the athlete pastes their own URL. */
  url: string | null;
  placeholderUrl: string;
  auth: GarminMcpAuthMode;
  /** True when the server offers workout creation tools. */
  writeAccess: boolean;
  description: string;
  linkLabel: string | null;
  linkUrl: string | null;
  steps: readonly string[];
  note: string | null;
};

export const GARMIN_COMMUNITY_MCP_URL = "https://mcp.garmincommunitymcp.com/mcp";
export const MISSING_MCP_URL = "https://missingmcp.com/garmin/mcp";

export const GARMIN_MCP_PRESETS: readonly GarminMcpPreset[] = [
  {
    id: "community",
    name: "Garmin Community MCP",
    url: GARMIN_COMMUNITY_MCP_URL,
    placeholderUrl: GARMIN_COMMUNITY_MCP_URL,
    auth: "token",
    writeAccess: true,
    description:
      "Hosted server with an access key. Creates and schedules workouts.",
    linkLabel: "Open Garmin Community MCP",
    linkUrl: "https://mcp.garmincommunitymcp.com/",
    steps: [
      "Open garmincommunitymcp.com and sign in with Garmin Connect.",
      "Create a connection key that starts with gm_live_.",
      "Paste the key below, then select Connect Garmin MCP.",
    ],
    note: null,
  },
  {
    id: "missing",
    name: "MissingMCP",
    url: MISSING_MCP_URL,
    placeholderUrl: MISSING_MCP_URL,
    auth: "oauth",
    writeAccess: true,
    description:
      "Free hosted server with a browser sign-in. Creates and schedules workouts.",
    linkLabel: "Open MissingMCP",
    linkUrl: "https://missingmcp.com/garmin",
    steps: [
      "Select Connect with MissingMCP. A MissingMCP page opens in this browser.",
      "Sign in with your Garmin Connect account and allow access.",
      "MissingMCP sends you back to Settings when the connection is ready.",
    ],
    note: "Uses OAuth sign-in. mytempo.me never sees your Garmin password, and the access token stays in this encrypted session.",
  },
  {
    id: "garmin",
    name: "Garmin MCP",
    url: null,
    placeholderUrl: "https://garminmcp.com/u/xxxx/mcp",
    auth: "url",
    writeAccess: false,
    description:
      "Private link from garminmcp.com. Read-only Garmin data for the AI assistant.",
    linkLabel: "Open Garmin MCP",
    linkUrl: "https://garminmcp.com/connect",
    steps: [
      "Open garminmcp.com/connect and connect your Garmin account.",
      "Copy your private link, like https://garminmcp.com/u/xxxx/mcp.",
      "Paste the link as the server URL. Leave the token empty, then select Connect Garmin MCP.",
    ],
    note: "Read-only. Garmin MCP does not create workouts. Use Garmin Community MCP or MissingMCP to create and schedule workouts.",
  },
  {
    id: "custom",
    name: "Another Garmin MCP server",
    url: null,
    placeholderUrl: "https://mcp.example.com/mcp",
    auth: "custom",
    writeAccess: true,
    description:
      "Any public MCP server URL. Read-only servers work for AI questions; workout creation needs a server with write tools.",
    linkLabel: null,
    linkUrl: null,
    steps: [
      "Enter the public HTTPS address of an MCP server.",
      "Add its access token if the server needs one.",
      "Select Connect Garmin MCP. mytempo.me checks the server before it saves the connection.",
    ],
    note: null,
  },
];

export const DEFAULT_GARMIN_MCP_URL = GARMIN_COMMUNITY_MCP_URL;

export function getGarminMcpPreset(id: GarminMcpPresetId): GarminMcpPreset {
  return (
    GARMIN_MCP_PRESETS.find((preset) => preset.id === id) ?? GARMIN_MCP_PRESETS[0]!
  );
}

/** True for hosts whose Garmin MCP server signs in with OAuth in a browser. */
export function isOAuthGarminMcpUrl(value: string): boolean {
  try {
    const host = new URL(value.trim()).hostname.toLowerCase();
    return host === "missingmcp.com" || host.endsWith(".missingmcp.com");
  } catch {
    return false;
  }
}
