"use client";

import { useQuery } from "@tanstack/react-query";
import {
  activitiesQueryKey,
  fetchActivitiesRange,
} from "@/hooks/use-activities";
import { ApiClientError, apiJson } from "@/lib/api-client";
import type { DateRange } from "@/lib/calendar";
import type {
  ActivitySummary,
  ActivityZoneSummary,
  WellnessDay,
} from "@/lib/intervals/types";
import { apiRetryDelay, shouldRetryApiQuery } from "@/lib/query-retry";

const RANGE_STALE_MS = 5 * 60 * 1_000;

export function wellnessRangeQueryKey(range: DateRange) {
  return ["wellness", "range", range.from, range.to] as const;
}

export async function fetchWellnessRange(
  range: DateRange,
): Promise<WellnessDay[]> {
  try {
    const data = await apiJson<{ wellness: WellnessDay[] }>(
      `/api/intervals/athlete/0/wellness?oldest=${encodeURIComponent(
        range.from,
      )}&newest=${encodeURIComponent(range.to)}`,
    );
    return data.wellness;
  } catch (error) {
    // No wellness records in the range is a normal empty state.
    if (error instanceof ApiClientError && error.status === 404) return [];
    throw error;
  }
}

export function useWellnessRange(range: DateRange | null) {
  return useQuery<WellnessDay[], Error>({
    queryKey: range
      ? wellnessRangeQueryKey(range)
      : ["wellness", "range", "idle"],
    queryFn: () => {
      if (!range) throw new Error("No wellness range selected.");
      return fetchWellnessRange(range);
    },
    enabled: range !== null,
    staleTime: RANGE_STALE_MS,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}

export function activityZonesQueryKey(range: DateRange) {
  return ["activity-zones", range.from, range.to] as const;
}

export async function fetchActivityZones(
  range: DateRange,
): Promise<ActivityZoneSummary[]> {
  const data = await apiJson<{ activities: ActivityZoneSummary[] }>(
    `/api/intervals/athlete/0/activity-zones?oldest=${encodeURIComponent(
      range.from,
    )}&newest=${encodeURIComponent(range.to)}`,
  );
  return data.activities;
}

export function useActivityZones(range: DateRange | null) {
  return useQuery<ActivityZoneSummary[], Error>({
    queryKey: range
      ? activityZonesQueryKey(range)
      : ["activity-zones", "idle"],
    queryFn: () => {
      if (!range) throw new Error("No activity range selected.");
      return fetchActivityZones(range);
    },
    enabled: range !== null,
    staleTime: RANGE_STALE_MS,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}

/**
 * Activities for volume charts. Unlike the activity list, this query does not
 * keep previous range data, so a new range never shows partial old totals.
 */
export function useFitnessActivities(range: DateRange | null) {
  return useQuery<ActivitySummary[], Error>({
    queryKey: range ? activitiesQueryKey(range) : ["activities", "idle"],
    queryFn: () => {
      if (!range) throw new Error("No activity range selected.");
      return fetchActivitiesRange(range);
    },
    enabled: range !== null,
    staleTime: RANGE_STALE_MS,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}
