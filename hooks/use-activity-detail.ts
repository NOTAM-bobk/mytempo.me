"use client";

import { useQuery } from "@tanstack/react-query";
import { ApiClientError, apiJson } from "@/lib/api-client";
import type {
  ActivityDetail,
  ActivityInterval,
  ActivityStreams,
  ActivitySummary,
} from "@/lib/intervals/types";
import { apiRetryDelay, shouldRetryApiQuery } from "@/lib/query-retry";
import type { WeatherLookupResult } from "@/lib/weather";

const DETAIL_STALE_MS = 30 * 60 * 1_000;
const AROUND_STALE_MS = 5 * 60 * 1_000;

export function activityDetailQueryKey(id: string) {
  return ["activity", id, "detail"] as const;
}

export function activityIntervalsQueryKey(id: string) {
  return ["activity", id, "intervals"] as const;
}

export function activityStreamsQueryKey(id: string) {
  return ["activity", id, "streams"] as const;
}

export function activitiesAroundQueryKey(id: string) {
  return ["activity", id, "around"] as const;
}

export function activityWeatherQueryKey(id: string) {
  return ["activity", id, "weather"] as const;
}

export async function fetchActivityDetail(id: string): Promise<ActivityDetail> {
  const data = await apiJson<{ activity: ActivityDetail }>(
    `/api/intervals/activity/${encodeURIComponent(id)}`,
  );
  return data.activity;
}

export async function fetchActivityIntervals(
  id: string,
): Promise<ActivityInterval[]> {
  try {
    const data = await apiJson<{ intervals: ActivityInterval[] }>(
      `/api/intervals/activity/${encodeURIComponent(id)}/intervals`,
    );
    return data.intervals;
  } catch (error) {
    // Activities without laps can return 404 from the intervals endpoint.
    if (error instanceof ApiClientError && error.status === 404) return [];
    throw error;
  }
}

export async function fetchActivityStreams(
  id: string,
): Promise<ActivityStreams | null> {
  try {
    const data = await apiJson<{ streams: ActivityStreams | null }>(
      `/api/intervals/activity/${encodeURIComponent(id)}/streams`,
    );
    return data.streams;
  } catch (error) {
    // Manual activities and some imports have no stream data.
    if (error instanceof ApiClientError && error.status === 404) return null;
    throw error;
  }
}

export async function fetchActivitiesAround(
  id: string,
): Promise<ActivitySummary[]> {
  const data = await apiJson<{ activities: ActivitySummary[] }>(
    `/api/intervals/athlete/0/activities-around/${encodeURIComponent(id)}`,
  );
  return data.activities;
}

export function useActivityDetail(id: string) {
  return useQuery<ActivityDetail, Error>({
    queryKey: activityDetailQueryKey(id),
    queryFn: () => fetchActivityDetail(id),
    staleTime: DETAIL_STALE_MS,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}

export function useActivityIntervals(id: string, enabled: boolean) {
  return useQuery<ActivityInterval[], Error>({
    queryKey: activityIntervalsQueryKey(id),
    queryFn: () => fetchActivityIntervals(id),
    enabled,
    staleTime: DETAIL_STALE_MS,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}

export function useActivityStreams(id: string, enabled: boolean) {
  return useQuery<ActivityStreams | null, Error>({
    queryKey: activityStreamsQueryKey(id),
    queryFn: () => fetchActivityStreams(id),
    enabled,
    staleTime: DETAIL_STALE_MS,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}

export function useActivitiesAround(id: string) {
  return useQuery<ActivitySummary[], Error>({
    queryKey: activitiesAroundQueryKey(id),
    queryFn: () => fetchActivitiesAround(id),
    staleTime: AROUND_STALE_MS,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}

export async function fetchActivityWeather(
  latitude: number,
  longitude: number,
  at: string,
): Promise<WeatherLookupResult> {
  const params = new URLSearchParams({
    lat: latitude.toFixed(5),
    lon: longitude.toFixed(5),
    at,
  });
  return apiJson<WeatherLookupResult>(`/api/weather?${params.toString()}`);
}

/** Weather at the activity start from the US National Weather Service. */
export function useActivityWeather(
  id: string,
  latitude: number,
  longitude: number,
  at: string,
) {
  return useQuery<WeatherLookupResult, Error>({
    queryKey: activityWeatherQueryKey(id),
    queryFn: () => fetchActivityWeather(latitude, longitude, at),
    staleTime: DETAIL_STALE_MS,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}
