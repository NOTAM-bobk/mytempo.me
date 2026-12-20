"use client";

import { useQuery } from "@tanstack/react-query";
import { apiJson } from "@/lib/api-client";
import { apiRetryDelay, shouldRetryApiQuery } from "@/lib/query-retry";
import type { StravaActivity, StravaGear } from "@/lib/strava/types";

export type StravaGearResponse = {
  athlete: { id: string; name: string };
  shoes: StravaGear[];
  bikes: StravaGear[];
};

export function useStravaActivities(enabled: boolean, days = 30) {
  return useQuery<StravaActivity[], Error>({
    queryKey: ["strava", "activities", days],
    queryFn: async () => {
      const data = await apiJson<{ activities: StravaActivity[] }>(
        `/api/strava/activities?days=${days}`,
      );
      return data.activities;
    },
    enabled,
    staleTime: 60 * 1_000,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}

export function useStravaGear(enabled: boolean) {
  return useQuery<StravaGearResponse, Error>({
    queryKey: ["strava", "gear"],
    queryFn: () => apiJson<StravaGearResponse>("/api/strava/gear"),
    enabled,
    staleTime: 5 * 60 * 1_000,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}
