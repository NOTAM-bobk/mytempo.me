"use client";

import { useQueries } from "@tanstack/react-query";
import {
  activityStreamsQueryKey,
  fetchActivityStreams,
} from "@/hooks/use-activity-detail";
import { apiRetryDelay, shouldRetryApiQuery } from "@/lib/query-retry";
import type { ActivityStreams } from "@/lib/intervals/types";

const STREAMS_STALE_MS = 30 * 60 * 1_000;

/**
 * Streams for several provider activities at once (overlay and custom
 * metrics). Shares the cache with the activity detail page, so an activity
 * that was open before loads at once. Results keep the order of the ids.
 */
export function useProviderActivityStreamsMany(
  activityIds: readonly string[],
  enabled = true,
) {
  return useQueries({
    queries: activityIds.map((activityId) => ({
      queryKey: activityStreamsQueryKey(activityId),
      queryFn: () => fetchActivityStreams(activityId),
      enabled: enabled && activityId.length > 0,
      staleTime: STREAMS_STALE_MS,
      gcTime: STREAMS_STALE_MS,
      retry: shouldRetryApiQuery,
      retryDelay: apiRetryDelay,
    })),
    combine: (results) => ({
      isPending: results.some((result) => result.isPending),
      isError: results.some((result) => result.isError),
      data: results.map((result) => result.data ?? null) as Array<ActivityStreams | null>,
      refetch: async () => {
        const refreshed = await Promise.all(
          results.map((result) => result.refetch()),
        );
        return refreshed.map((result) => result.data ?? null);
      },
    }),
  });
}
