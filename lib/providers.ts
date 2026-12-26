import { hasServerAiKey } from "@/lib/ai/providers";
import type { AccountMode } from "@/lib/prefs";

export type ProviderId =
  | "intervals"
  | "garmin"
  | "strava"
  | "garminMcp"
  | "todoist"
  | "googleTasks"
  | "googleCalendar"
  | "ai";

export type ProviderStatus = Record<ProviderId, boolean>;

type SessionProviders = {
  apiKey?: string;
  athleteId?: string;
  garminApiKey?: string;
  stravaAccessToken?: string;
  stravaRefreshToken?: string;
  stravaAthleteId?: string;
  garminMcpUrl?: string;
  todoistApiKey?: string;
  googleTasksAccessToken?: string;
  googleTasksRefreshToken?: string;
  googleTasksConnectedAt?: number;
  googleCalendarAccessToken?: string;
  googleCalendarRefreshToken?: string;
  googleCalendarConnectedAt?: number;
  aiApiKey?: string;
  demo?: boolean;
};

export function providersFromSession(
  session: SessionProviders | null | undefined,
): ProviderStatus {
  const demo = session?.demo === true;
  return {
    intervals: demo || Boolean(session?.apiKey && session?.athleteId),
    garmin: demo || Boolean(session?.garminApiKey),
    strava:
      !demo &&
      Boolean(
        session?.stravaAccessToken &&
          session?.stravaRefreshToken &&
          session?.stravaAthleteId,
      ),
    garminMcp: !demo && Boolean(session?.garminMcpUrl),
    todoist: !demo && Boolean(session?.todoistApiKey),
    googleTasks:
      !demo &&
      Boolean(
        session?.googleTasksAccessToken &&
          session?.googleTasksRefreshToken &&
          session?.googleTasksConnectedAt,
      ),
    googleCalendar:
      !demo &&
      Boolean(
        session?.googleCalendarAccessToken &&
          session?.googleCalendarRefreshToken &&
          session?.googleCalendarConnectedAt,
      ),
    ai: demo || Boolean(session?.aiApiKey || hasServerAiKey()),
  };
}

export function sessionHomePath(
  providers: ProviderStatus,
  hasAccount = false,
  accountMode: AccountMode | null = null,
): string {
  if (accountMode === "coach" && hasAccount) return "/coach";
  if (providers.intervals) return "/calendar";
  if (providers.garmin) return "/fitness";
  if (providers.strava) return "/automation";
  // An account with no wearable yet lands on its calendar, where planned
  // sessions from coaches can show and Settings opens as a popup.
  if (hasAccount) return "/calendar";
  return "/";
}
