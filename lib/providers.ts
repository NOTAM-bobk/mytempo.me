export type ProviderId = "intervals" | "garmin" | "garminMcp" | "ai";

export type ProviderStatus = Record<ProviderId, boolean>;

type SessionProviders = {
  apiKey?: string;
  athleteId?: string;
  garminApiKey?: string;
  garminMcpUrl?: string;
  aiApiKey?: string;
};

function hasServerAiKey(): boolean {
  return Boolean(
    process.env.AI_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim(),
  );
}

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
