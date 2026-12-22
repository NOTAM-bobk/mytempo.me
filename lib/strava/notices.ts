export type StravaNotice = { tone: "success" | "error"; message: string };

const STRAVA_ERROR_MESSAGES: Record<string, string> = {
  denied: "Strava sign-in was cancelled. No Strava connection was saved.",
  state: "The Strava sign-in expired or did not match this browser. Try again.",
  config:
    "Strava is not set up on this server yet. Add STRAVA_CLIENT_ID and STRAVA_CLIENT_SECRET, then try again.",
  scope:
    "Strava did not grant permission to update activities. Connect again and allow all permissions.",
  auth: "Strava did not accept the sign-in. Try again.",
  rate: "Too many connection attempts. Wait a minute, then try again.",
  demo: "Demo mode is read-only. Connect your own account to link Strava.",
  account: "Create a zone2 account before connecting Strava.",
  server: "Could not connect Strava right now. Try again in a moment.",
};

type Params = {
  strava?: string | string[];
  reason?: string | string[];
};

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

/** Turn the Strava OAuth callback query parameters into a page notice. */
export function buildStravaNotice(params: Params): StravaNotice | null {
  const status = first(params.strava);
  if (status === "connected") {
    return { tone: "success", message: "Strava is connected." };
  }
  if (status === "error") {
    const reason = first(params.reason);
    return {
      tone: "error",
      message: Object.hasOwn(STRAVA_ERROR_MESSAGES, reason)
        ? (STRAVA_ERROR_MESSAGES[reason] ?? STRAVA_ERROR_MESSAGES.server!)
        : (STRAVA_ERROR_MESSAGES.server ?? "Could not connect Strava."),
    };
  }
  return null;
}
