import { hasServerAiKey } from "@/lib/ai/providers";

export type ProviderId = "intervals" | "garmin" | "garminMcp" | "ai";

export type ProviderStatus = Record<ProviderId, boolean>;

type SessionProviders = {
  apiKey?: string;
  athleteId?: string;
  garminApiKey?: string;
  garminMcpUrl?: string;
  aiApiKey?: string;
};

export function providersFromSession(
  session: SessionProviders | null | undefined,
): ProviderStatus {
  return {
    intervals: Boolean(session?.apiKey && session?.athleteId),
    garmin: Boolean(session?.garminApiKey),
    garminMcp: Boolean(session?.garminMcpUrl),
    ai: Boolean(session?.aiApiKey || hasServerAiKey()),
  };
}

export function sessionHomePath(providers: ProviderStatus): string {
  if (providers.intervals) return "/calendar";
  if (providers.garmin) return "/insights";
  return "/";
}
