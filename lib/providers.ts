export type ProviderId = "intervals" | "garmin";

export type ProviderStatus = Record<ProviderId, boolean>;

type SessionProviders = {
  apiKey?: string;
  athleteId?: string;
  garminApiKey?: string;
};

export function providersFromSession(
  session: SessionProviders | null | undefined,
): ProviderStatus {
  return {
    intervals: Boolean(session?.apiKey && session?.athleteId),
    garmin: Boolean(session?.garminApiKey),
  };
}

export function sessionHomePath(providers: ProviderStatus): string {
  if (providers.intervals) return "/calendar";
  if (providers.garmin) return "/insights";
  return "/";
}
