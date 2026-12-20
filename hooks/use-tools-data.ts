"use client";

import { useQuery } from "@tanstack/react-query";
import { apiJson } from "@/lib/api-client";
import type {
  AthleteCurve,
  CurveKind,
  SportZoneGroup,
} from "@/lib/intervals/types";
import { apiRetryDelay, shouldRetryApiQuery } from "@/lib/query-retry";

const TOOLS_STALE_MS = 15 * 60 * 1_000;

export const sportSettingsQueryKey = ["sport-settings"] as const;

export async function fetchSportSettings(): Promise<SportZoneGroup[]> {
  const data = await apiJson<{ sportSettings: SportZoneGroup[] }>(
    "/api/intervals/athlete/0/sport-settings",
  );
  return data.sportSettings;
}

export function useSportSettings(enabled = true) {
  return useQuery<SportZoneGroup[], Error>({
    queryKey: sportSettingsQueryKey,
    queryFn: fetchSportSettings,
    enabled,
    staleTime: 30 * 60 * 1_000,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}

export function curvesQueryKey(
  kind: CurveKind,
  specs: readonly string[],
) {
  return ["curves", kind, ...specs] as const;
}

export async function fetchAthleteCurves(
  kind: CurveKind,
  specs: readonly string[],
): Promise<AthleteCurve[]> {
  const data = await apiJson<{ curves: AthleteCurve[] }>(
    `/api/intervals/athlete/0/curves/${kind}?curves=${encodeURIComponent(
      specs.join(","),
    )}`,
  );
  return data.curves;
}

export function useAthleteCurves(
  kind: CurveKind,
  specs: readonly string[] | null,
) {
  return useQuery<AthleteCurve[], Error>({
    queryKey:
      specs && specs.length > 0
        ? curvesQueryKey(kind, specs)
        : (["curves", kind, "idle"] as const),
    queryFn: () => {
      if (!specs || specs.length === 0) {
        throw new Error("No curve period selected.");
      }
      return fetchAthleteCurves(kind, specs);
    },
    enabled: Boolean(specs && specs.length > 0),
    staleTime: TOOLS_STALE_MS,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}
