"use client";

import { useQuery } from "@tanstack/react-query";
import { apiJson } from "@/lib/api-client";
import {
  ACTIVITY_STREAM_TYPES,
  type ActivityDetail,
  type ActivityInterval,
  type ActivityStreamsResponse,
} from "@/lib/intervals/types";
import { apiRetryDelay, shouldRetryApiQuery } from "@/lib/query-retry";

const FINISHED_ACTIVITY_STALE_MS = 30 * 60 * 1_000;

export function activityDetailQueryKey(activityId: string) {
  return ["activity", activityId] as const;
}

export function activityIntervalsQueryKey(activityId: string) {
  return ["activity", activityId, "intervals"] as const;
}

export function activityStreamsQueryKey(activityId: string) {
  return ["activity", activityId, "streams"] as const;
}

async function fetchActivityDetail(activityId: string): Promise<ActivityDetail> {
  const data = await apiJson<{ activity: ActivityDetail }>(
    `/api/intervals/activity/${encodeURIComponent(activityId)}`,
  );
  return data.activity;
}

/** Finished activity details change rarely, so keep them cached longer. */
export function useActivityDetail(activityId: string | null) {
  return useQuery<ActivityDetail, Error>({
    queryKey: activityDetailQueryKey(activityId ?? "idle"),
    queryFn: () => {
      if (!activityId) throw new Error("No activity selected.");
      return fetchActivityDetail(activityId);
    },
    enabled: Boolean(activityId),
    staleTime: FINISHED_ACTIVITY_STALE_MS,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}

async function fetchActivityIntervals(
  activityId: string,
): Promise<ActivityInterval[]> {
  const data = await apiJson<{ intervals: ActivityInterval[] }>(
    `/api/intervals/activity/${encodeURIComponent(activityId)}/intervals`,
  );
  return data.intervals;
}

export function useActivityIntervals(
  activityId: string | null,
  enabled: boolean,
) {
  return useQuery<ActivityInterval[], Error>({
    queryKey: activityIntervalsQueryKey(activityId ?? "idle"),
    queryFn: () => {
      if (!activityId) throw new Error("No activity selected.");
      return fetchActivityIntervals(activityId);
    },
    enabled: Boolean(activityId) && enabled,
    staleTime: FINISHED_ACTIVITY_STALE_MS,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}

async function fetchActivityStreams(
  activityId: string,
): Promise<ActivityStreamsResponse> {
  const types = ACTIVITY_STREAM_TYPES.join(",");
  return apiJson<ActivityStreamsResponse>(
    `/api/intervals/activity/${encodeURIComponent(
      activityId,
    )}/streams?types=${encodeURIComponent(types)}`,
  );
}

/** Streams load only when the activity page opens and the detail is ready. */
export function useActivityStreams(
  activityId: string | null,
  enabled: boolean,
) {
  return useQuery<ActivityStreamsResponse, Error>({
    queryKey: activityStreamsQueryKey(activityId ?? "idle"),
    queryFn: () => {
      if (!activityId) throw new Error("No activity selected.");
      return fetchActivityStreams(activityId);
    },
    enabled: Boolean(activityId) && enabled,
    staleTime: FINISHED_ACTIVITY_STALE_MS,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}
