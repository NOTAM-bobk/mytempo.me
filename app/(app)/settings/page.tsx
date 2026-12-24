import type { Metadata } from "next";
import { SettingsPanel } from "@/components/settings/settings-panel";
import { serverAiConfig } from "@/lib/ai/config";
import { isGoogleConnectionsConfigured } from "@/lib/google/config";
import {
  buildGoogleCalendarNotice,
  buildGoogleCleanupNotice,
  buildGoogleTasksNotice,
} from "@/lib/google/notices";
import { providersFromSession } from "@/lib/providers";
import { requireSession } from "@/lib/session-server";
import { isStravaConfigured } from "@/lib/strava/config";
import { buildStravaNotice } from "@/lib/strava/notices";

export const metadata: Metadata = {
  title: "Settings",
};

type McpNotice = { tone: "success" | "error"; message: string };

const MCP_ERROR_MESSAGES: Record<string, string> = {
  denied: "Sign-in was cancelled. No Garmin MCP connection was saved.",
  state: "The sign-in expired or did not match this browser. Try again.",
  discovery:
    "This server did not share its sign-in details. Check the server URL, or use Garmin Community MCP.",
  registration:
    "This server did not accept a new zone2.fyi sign-in. Try again, or use Garmin Community MCP.",
  token: "The server did not give an access token. Try again.",
  auth: "The Garmin MCP server rejected the sign-in. Try again, or use a different server.",
  validation:
    "The server did not answer like a Garmin MCP server. Check the server and try again.",
  config:
    "Sign-in is not set up for this address. Add a public HTTPS address for the app, then try again.",
  account: "Create a zone2 account before connecting Garmin MCP.",
  rate: "Too many connection attempts. Wait a minute, then try again.",
  url: "Use the public HTTPS address of the Garmin MCP server.",
  server: "Could not connect Garmin MCP. Try again in a moment.",
};

function buildMcpNotice(
  params: { garminMcp?: string | string[]; reason?: string | string[] },
): McpNotice | null {
  const status = Array.isArray(params.garminMcp)
    ? params.garminMcp[0]
    : params.garminMcp;
  const reasonRaw = Array.isArray(params.reason)
    ? params.reason[0]
    : params.reason;
  if (status === "connected") {
    return { tone: "success", message: "Garmin MCP is connected." };
  }
  if (status === "error") {
    const reason = reasonRaw ?? "";
    return {
      tone: "error",
      message: Object.hasOwn(MCP_ERROR_MESSAGES, reason)
        ? (MCP_ERROR_MESSAGES[reason] ?? MCP_ERROR_MESSAGES.server!)
        : (MCP_ERROR_MESSAGES.server ?? "Could not connect Garmin MCP."),
    };
  }
  return null;
}

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{
    garminMcp?: string | string[];
    reason?: string | string[];
    strava?: string | string[];
    googleTasks?: string | string[];
    googleCalendar?: string | string[];
    googleCleanup?: string | string[];
    welcome?: string | string[];
  }>;
}) {
  const session = await requireSession();
  const params = await searchParams;
  const welcome =
    params.welcome === "1" ||
    (Array.isArray(params.welcome) && params.welcome[0] === "1");
  const aiSource = session.aiApiKey
    ? "session"
    : serverAiConfig()
      ? "server"
      : null;
  const providers = providersFromSession(session);
  const hasSavedKeys = Boolean(
    providers.intervals ||
      providers.garmin ||
      providers.strava ||
      providers.garminMcp ||
      providers.todoist ||
      providers.googleTasks ||
      providers.googleCalendar ||
      session.aiApiKey,
  );
  return (
    <SettingsPanel
      keyStorage={session.keyStore === "local" ? "local" : "account"}
      hasSavedKeys={hasSavedKeys}
      providers={providers}
      aiSource={aiSource}
      garminMcpNotice={buildMcpNotice(params)}
      stravaNotice={buildStravaNotice(params)}
      stravaConfigured={isStravaConfigured()}
      stravaAthleteName={session.stravaAthleteName ?? null}
      googleConfigured={isGoogleConnectionsConfigured()}
      googleTasksNotice={buildGoogleTasksNotice(params)}
      googleCalendarNotice={
        buildGoogleCalendarNotice(params) ?? buildGoogleCleanupNotice(params)
      }
      account={session.account ?? null}
      welcome={welcome}
      readOnly={Boolean(session.demo)}
    />
  );
}
