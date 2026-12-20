import { getActivityDateKey } from "@/lib/calendar";
import {
  addDays,
  MIN_DATE_KEY,
  type DateKey,
} from "@/lib/date-keys";
import type { ActivitySummary } from "@/lib/intervals/types";
import { getSportGroup, type SportGroupId } from "@/lib/sports";

/** Limit stream requests so a busy month stays quick to load. */
export const MAX_HEATMAP_ACTIVITIES = 40;

/** Upper limit for the all-activities map so the browser stays responsive. */
export const MAX_HEATMAP_ALL_ACTIVITIES = 500;

/** Days added to the map range each time the athlete loads older activities. */
export const HEATMAP_OLDER_STEP_DAYS = 30;

/**
 * Widest range the intervals proxy accepts (40 years), with a small margin.
 * "Load all" asks for this window so every stored activity is fetched.
 */
export const HEATMAP_ALL_RANGE_DAYS = 366 * 40 - 2;

/** Earlier start date for the next map range, clamped to the earliest allowed day. */
export function olderHeatmapStart(
  from: DateKey,
  stepDays: number = HEATMAP_OLDER_STEP_DAYS,
): DateKey {
  const next = addDays(from, -Math.max(1, Math.round(stepDays)));
  return next < MIN_DATE_KEY ? MIN_DATE_KEY : next;
}

/** Earliest start date for the all-activities map, clamped to the allowed range. */
export function allHeatmapStart(
  end: DateKey,
  rangeDays: number = HEATMAP_ALL_RANGE_DAYS,
): DateKey {
  const next = addDays(end, -Math.max(1, Math.round(rangeDays)));
  return next < MIN_DATE_KEY ? MIN_DATE_KEY : next;
}

function activityStart(activity: ActivitySummary): string {
  return activity.startDateLocal ?? activity.startDate ?? "";
}

/** True when an activity can usually carry a GPS route to show on the map. */
export function isHeatmapCandidate(activity: ActivitySummary): boolean {
  if (activity.limited) return false;
  if (getSportGroup(activity.type) === "strength") return false;
  return true;
}

function byNewestFirst(a: ActivitySummary, b: ActivitySummary): number {
  return (
    activityStart(b).localeCompare(activityStart(a)) || a.id.localeCompare(b.id)
  );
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
  limit: number = MAX_HEATMAP_ACTIVITIES,
): ActivitySummary[] {
  return activities
    .filter((activity) => {
      if (!isHeatmapCandidate(activity)) return false;
      const date = getActivityDateKey(activity);
      return date !== null && date >= visibleStart && date <= visibleEnd;
    })
    .sort(byNewestFirst)
    .slice(0, Math.max(0, limit));
}

/**
 * Pick route candidates for the all-activities map across the whole loaded
 * range. Newest activities win when the safety cap applies.
 */
export function selectAllHeatmapActivities(
  activities: readonly ActivitySummary[],
  start: DateKey,
  end: DateKey,
  limit: number = MAX_HEATMAP_ALL_ACTIVITIES,
): ActivitySummary[] {
  return activities
    .filter((activity) => {
      if (!isHeatmapCandidate(activity)) return false;
      const date = getActivityDateKey(activity);
      return date !== null && date >= start && date <= end;
    })
    .sort(byNewestFirst)
    .slice(0, Math.max(0, limit));
}

/** Number of route candidates in a date range, before any cap is applied. */
export function countHeatmapCandidates(
  activities: readonly ActivitySummary[],
  start: DateKey,
  end: DateKey,
): number {
  let count = 0;
  for (const activity of activities) {
    if (!isHeatmapCandidate(activity)) continue;
    const date = getActivityDateKey(activity);
    if (date !== null && date >= start && date <= end) count += 1;
  }
  return count;
}

/**
 * Pick routes for the map when older ranges are loaded. Each 30-day window
 * gets its own cap, so an older range still shows its routes even when the
 * current period already holds MAX_HEATMAP_ACTIVITIES routes.
 */
export function selectHeatmapActivitiesWithOlder(
  activities: readonly ActivitySummary[],
  visibleStart: DateKey,
  visibleEnd: DateKey,
  olderStart: DateKey | null,
  perWindow: number = MAX_HEATMAP_ACTIVITIES,
  windowDays: number = HEATMAP_OLDER_STEP_DAYS,
): ActivitySummary[] {
  const current = selectHeatmapActivities(
    activities,
    visibleStart,
    visibleEnd,
    perWindow,
  );
  if (!olderStart || olderStart >= visibleStart) return current;

  const older: ActivitySummary[] = [];
  let windowEnd = addDays(visibleStart, -1);
  while (windowEnd >= olderStart) {
    const candidate = addDays(windowEnd, -(windowDays - 1));
    const windowStart = candidate < olderStart ? olderStart : candidate;
    older.push(
      ...selectHeatmapActivities(activities, windowStart, windowEnd, perWindow),
    );
    windowEnd = addDays(windowStart, -1);
  }

  return [...current, ...older].sort(byNewestFirst);
}

export type HeatmapRoute = {
  activity: ActivitySummary;
  group: SportGroupId;
  date: DateKey | null;
  points: [number, number][];
};
