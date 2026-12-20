"use client";

import { useQueries } from "@tanstack/react-query";
import {
  activityStreamsQueryKey,
  fetchActivityStreams,
} from "@/hooks/use-activity-detail";
import { getRoutePoints } from "@/lib/activity-analysis";
import type { HeatmapRoute } from "@/lib/activity-heatmap";
import { getActivityDateKey } from "@/lib/calendar";
import type { ActivitySummary } from "@/lib/intervals/types";
import { getSportGroup } from "@/lib/sports";

/** Stream requests that run at once while the map fills in routes. */
export const MAX_CONCURRENT_HEATMAP_STREAMS = 6;

export type HeatmapRoutesResult = {
  routes: HeatmapRoute[];
  /** Activities whose stream request is still loading. */
  pending: number;
  /** Activities whose stream request failed (network or server error). */
  failed: number;
  /** Total activities the map is trying to draw. */
  total: number;
};

/* Small first-in-first-out queue so loading all activities does not open
   hundreds of stream requests at the same time. */
let activeStreams = 0;
const streamWaiters: Array<() => void> = [];

function acquireStreamSlot(): Promise<void> {
  if (activeStreams < MAX_CONCURRENT_HEATMAP_STREAMS) {
    activeStreams += 1;
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    streamWaiters.push(() => {
      activeStreams += 1;
      resolve();
    });
  });
}

function releaseStreamSlot(): void {
  activeStreams = Math.max(0, activeStreams - 1);
  const next = streamWaiters.shift();
  if (next) next();
}

async function fetchStreamsQueued(id: string) {
  await acquireStreamSlot();
  try {
    return await fetchActivityStreams(id);
  } finally {
    releaseStreamSlot();
  }
}

/**
 * Load routes for the selected activities. Streams are cached for 30 minutes,
 * missing routes (404) resolve to null, and failures do not retry so one bad
 * activity cannot hold up the map. Requests are limited to a few at a time so
 * the all-activities map loads smoothly.
 */
export function useHeatmapRoutes(
  activities: readonly ActivitySummary[],
): HeatmapRoutesResult {
  return useQueries({
    queries: activities.map((activity) => ({
      queryKey: activityStreamsQueryKey(activity.id),
      queryFn: () => fetchStreamsQueued(activity.id),
      staleTime: 30 * 60 * 1_000,
      retry: false,
    })),
    combine: (results): HeatmapRoutesResult => {
      const routes: HeatmapRoute[] = [];
      let pending = 0;
      let failed = 0;
      results.forEach((result, index) => {
        const activity = activities[index];
        if (!activity) return;
        if (result.isPending) pending += 1;
        if (result.isError) failed += 1;
        const points = getRoutePoints(result.data ?? null);
        if (points.length >= 2) {
          routes.push({
            activity,
            group: getSportGroup(activity.type),
            date: getActivityDateKey(activity),
            points,
          });
        }
      });
      return { routes, pending, failed, total: activities.length };
    },
  });
}
