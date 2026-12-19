"use client";

import { useQuery } from "@tanstack/react-query";
import { apiJson } from "@/lib/api-client";
import type { GarminInsights } from "@/lib/garmin/types";
import { apiRetryDelay, shouldRetryApiQuery } from "@/lib/query-retry";

export type GarminRange = { start: string; end: string };

export function garminInsightsQueryKey(range: GarminRange) {
  return ["garmin", "insights", range.start, range.end] as const;
}

export function useGarminInsights(range: GarminRange | null) {
  return useQuery<GarminInsights, Error>({
    queryKey: range
      ? garminInsightsQueryKey(range)
      : (["garmin", "insights", "idle"] as const),
    queryFn: async () => {
      if (!range) throw new Error("No Garmin range selected.");
      const data = await apiJson<{ insights: GarminInsights }>(
        `/api/garmin/insights?start=${encodeURIComponent(
          range.start,
        )}&end=${encodeURIComponent(range.end)}`,
      );
      return data.insights;
    },
    enabled: range !== null,
    staleTime: 5 * 60 * 1_000,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}
