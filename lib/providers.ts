import { hasServerAiKey } from "@/lib/ai/providers";
import type { AccountMode } from "@/lib/prefs";

export type ProviderId =
  | "intervals"
  | "garmin"
  | "strava"
  | "garminMcp"
  | "todoist"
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
  if (hasAccount) return "/settings";
  return "/";
}
