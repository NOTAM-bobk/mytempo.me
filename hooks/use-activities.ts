"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { apiJson } from "@/lib/api-client";
import type { DateRange } from "@/lib/calendar";
import type { ActivitySummary } from "@/lib/intervals/types";
import { apiRetryDelay, shouldRetryApiQuery } from "@/lib/query-retry";

export function activitiesQueryKey(range: DateRange) {
  return ["activities", range.from, range.to] as const;
}

export async function fetchActivitiesRange(
  range: DateRange,
): Promise<ActivitySummary[]> {
  const data = await apiJson<{ activities: ActivitySummary[] }>(
    `/api/intervals/athlete/0/activities?oldest=${encodeURIComponent(
      range.from,
    )}&newest=${encodeURIComponent(range.to)}`,
  );
  return data.activities;
}

export function useActivitiesRange(range: DateRange | null) {
  return useQuery<ActivitySummary[], Error>({
    queryKey: range ? activitiesQueryKey(range) : ["activities", "idle"],
    queryFn: () => {
      if (!range) throw new Error("No activity range selected.");
      return fetchActivitiesRange(range);
    },
    enabled: range !== null,
    staleTime: 5 * 60 * 1_000,
    placeholderData: keepPreviousData,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}
