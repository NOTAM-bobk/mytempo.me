import { hasServerAiKey } from "@/lib/ai/providers";

export type ProviderId = "intervals" | "garmin" | "garminMcp" | "ai";

export type ProviderStatus = Record<ProviderId, boolean>;

type SessionProviders = {
  apiKey?: string;
  athleteId?: string;
  garminApiKey?: string;
  garminMcpUrl?: string;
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
    garminMcp: !demo && Boolean(session?.garminMcpUrl),
    ai: demo || Boolean(session?.aiApiKey || hasServerAiKey()),
  };
}

export function sessionHomePath(providers: ProviderStatus): string {
  if (providers.intervals) return "/calendar";
  if (providers.garmin) return "/insights";
  return "/";
}
