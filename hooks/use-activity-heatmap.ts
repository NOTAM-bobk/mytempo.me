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

export type HeatmapRoutesResult = {
  routes: HeatmapRoute[];
  /** Activities whose stream request is still loading. */
  pending: number;
  /** Activities whose stream request failed (network or server error). */
  failed: number;
};

/**
 * Load routes for the selected activities. Streams are cached for 30 minutes,
 * missing routes (404) resolve to null, and failures do not retry so one bad
 * activity cannot hold up the map.
 */
export function useHeatmapRoutes(
  activities: readonly ActivitySummary[],
): HeatmapRoutesResult {
  return useQueries({
    queries: activities.map((activity) => ({
      queryKey: activityStreamsQueryKey(activity.id),
      queryFn: () => fetchActivityStreams(activity.id),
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
      return { routes, pending, failed };
    },
  });
}
