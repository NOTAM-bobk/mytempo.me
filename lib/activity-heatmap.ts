import { getActivityDateKey } from "@/lib/calendar";
import type { DateKey } from "@/lib/date-keys";
import type { ActivitySummary } from "@/lib/intervals/types";
import { getSportGroup, type SportGroupId } from "@/lib/sports";

/** Limit stream requests so a busy month stays quick to load. */
export const MAX_HEATMAP_ACTIVITIES = 40;

function activityStart(activity: ActivitySummary): string {
  return activity.startDateLocal ?? activity.startDate ?? "";
}

/**
 * Pick the activities that can appear on the calendar heatmap: completed
 * activities inside the visible period that usually carry a GPS route. Limited
 * Strava stubs and strength sessions have no route, so they are skipped before
 * any stream request is made. Newest activities win when the cap applies.
 */
export function selectHeatmapActivities(
  activities: readonly ActivitySummary[],
  visibleStart: DateKey,
  visibleEnd: DateKey,
): ActivitySummary[] {
  return activities
    .filter((activity) => {
      if (activity.limited) return false;
      if (getSportGroup(activity.type) === "strength") return false;
      const date = getActivityDateKey(activity);
      return date !== null && date >= visibleStart && date <= visibleEnd;
    })
    .sort(
      (a, b) =>
        activityStart(b).localeCompare(activityStart(a)) ||
        a.id.localeCompare(b.id),
    )
    .slice(0, MAX_HEATMAP_ACTIVITIES);
}

export type HeatmapRoute = {
  activity: ActivitySummary;
  group: SportGroupId;
  date: DateKey | null;
  points: [number, number][];
};
