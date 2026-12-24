export type GoogleNotice = { tone: "success" | "error"; message: string };

const GOOGLE_ERROR_MESSAGES: Record<string, string> = {
  denied: "Google sign-in was cancelled. No Google connection was saved.",
  state: "The Google sign-in expired or did not match this browser. Try again.",
  config:
    "Google connections are not set up on this server yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, and register /api/google/oauth/callback as a redirect URI.",
  scope:
    "Google did not grant the permission this connection needs. Connect again and allow all permissions.",
  token: "Google did not return a lasting sign-in. Connect again and allow access.",
  auth: "Google did not accept the sign-in. Try again.",
  rate: "Too many connection attempts. Wait a minute, then try again.",
  demo: "Demo mode is read-only. Connect your own account to link Google.",
  account: "Create a zone2 account before connecting Google.",
  server: "Could not connect Google right now. Try again in a moment.",
};

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

function buildNotice(
  status: string,
  reason: string,
  name: "Google Tasks" | "Google Calendar",
): GoogleNotice | null {
  if (status === "connected") {
    return { tone: "success", message: `${name} is connected.` };
  }
  if (status === "error") {
    return {
      tone: "error",
      message: Object.hasOwn(GOOGLE_ERROR_MESSAGES, reason)
        ? (GOOGLE_ERROR_MESSAGES[reason] ?? GOOGLE_ERROR_MESSAGES.server!)
        : (GOOGLE_ERROR_MESSAGES.server ?? "Could not connect Google."),
    };
  }
  return null;
}

type Params = {
  googleTasks?: string | string[];
  googleCalendar?: string | string[];
  reason?: string | string[];
};

export function buildGoogleTasksNotice(params: Params): GoogleNotice | null {
  return buildNotice(first(params.googleTasks), first(params.reason), "Google Tasks");
}

export function buildGoogleCalendarNotice(
  params: Params,
): GoogleNotice | null {
  return buildNotice(
    first(params.googleCalendar),
    first(params.reason),
    "Google Calendar",
  );
}

/** Notice after Google Calendar is removed from Settings. */
export function buildGoogleCleanupNotice(params: {
  googleCleanup?: string | string[];
}): GoogleNotice | null {
  const value = first(params.googleCleanup);
  if (value === "deleted") {
    return {
      tone: "success",
      message:
        "Google Calendar is disconnected. The planned training copies zone2.fyi added were removed from Google Calendar.",
    };
  }
  if (value === "partial") {
    return {
      tone: "error",
      message:
        "Google Calendar is disconnected, but some planned training copies could not be removed. Check Google Calendar and delete any copies that remain.",
    };
  }
  return null;
}
