import type { CalendarView } from "@/lib/prefs";
import {
  addDays,
  addMonthsToKey,
  dateKeyFromDateTime,
  eachDayKey,
  endOfMonthKey,
  endOfWeekKey,
  startOfMonthKey,
  startOfWeekKey,
  type DateKey,
} from "@/lib/date-keys";
import type { ActivitySummary, CalendarEventSummary } from "@/lib/intervals/types";
import {
  getSportGroup,
  orderSportGroups,
  type SportGroupId,
} from "@/lib/sports";

export type DateRange = { from: DateKey; to: DateKey };

export type CalendarWindow = {
  visibleStart: DateKey;
  visibleEnd: DateKey;
  /** Visible range plus a one-week buffer on each side. */
  fetchStart: DateKey;
  fetchEnd: DateKey;
  /** Week starts that intersect the visible range. */
  weeks: DateKey[];
};

export function getWeekDays(anchorKey: DateKey, weekStartsOn: 0 | 1): DateKey[] {
  const start = startOfWeekKey(anchorKey, weekStartsOn);
  return eachDayKey(start, addDays(start, 6));
}

export function getMonthGridDays(
  anchorKey: DateKey,
  weekStartsOn: 0 | 1,
): DateKey[] {
  const gridStart = startOfWeekKey(startOfMonthKey(anchorKey), weekStartsOn);
  const gridEnd = endOfWeekKey(endOfMonthKey(anchorKey), weekStartsOn);
  return eachDayKey(gridStart, gridEnd);
}

export function getMonthDays(anchorKey: DateKey): DateKey[] {
  return eachDayKey(startOfMonthKey(anchorKey), endOfMonthKey(anchorKey));
}

export function getViewWindow(
  view: CalendarView,
  anchorKey: DateKey,
  weekStartsOn: 0 | 1,
): CalendarWindow {
  let visibleStart: DateKey;
  let visibleEnd: DateKey;

  if (view === "week") {
    visibleStart = startOfWeekKey(anchorKey, weekStartsOn);
    visibleEnd = addDays(visibleStart, 6);
  } else if (view === "month") {
    const grid = getMonthGridDays(anchorKey, weekStartsOn);
    visibleStart = grid[0] ?? startOfMonthKey(anchorKey);
    visibleEnd = grid[grid.length - 1] ?? endOfMonthKey(anchorKey);
  } else {
    visibleStart = startOfMonthKey(anchorKey);
    visibleEnd = endOfMonthKey(anchorKey);
  }

  const weeks: DateKey[] = [];
  let cursor =
    view === "week"
      ? visibleStart
      : startOfWeekKey(visibleStart, weekStartsOn);
  while (cursor <= visibleEnd) {
    weeks.push(cursor);
    cursor = addDays(cursor, 7);
  }

  return {
    visibleStart,
    visibleEnd,
    fetchStart: addDays(visibleStart, -7),
    fetchEnd: addDays(visibleEnd, 7),
    weeks,
  };
}

export function shiftCalendarAnchor(
  view: CalendarView,
  anchorKey: DateKey,
  direction: -1 | 1,
): DateKey {
  if (view === "week") return addDays(anchorKey, direction * 7);
  return addMonthsToKey(anchorKey, direction);
}

export function getActivityDateKey(activity: ActivitySummary): DateKey | null {
  return (
    dateKeyFromDateTime(activity.startDateLocal) ??
    dateKeyFromDateTime(activity.startDate)
  );
}

function byStartTime(
  a: { startDateLocal: string | null; startDate?: string | null; id: string },
  b: { startDateLocal: string | null; startDate?: string | null; id: string },
): number {
  const left = a.startDateLocal ?? a.startDate ?? "";
  const right = b.startDateLocal ?? b.startDate ?? "";
  return left.localeCompare(right) || a.id.localeCompare(b.id);
}

export function groupActivitiesByDate(
  activities: readonly ActivitySummary[],
): Map<DateKey, ActivitySummary[]> {
  const grouped = new Map<DateKey, ActivitySummary[]>();
  for (const activity of activities) {
    const key = getActivityDateKey(activity);
    if (!key) continue;
    const bucket = grouped.get(key);
    if (bucket) bucket.push(activity);
    else grouped.set(key, [activity]);
  }
  for (const bucket of grouped.values()) bucket.sort(byStartTime);
  return grouped;
}

export function getEventStartKey(
  event: Pick<CalendarEventSummary, "startDateLocal">,
): DateKey | null {
  return dateKeyFromDateTime(event.startDateLocal);
}

/**
 * Last local day an event covers. intervals.icu treats end_date_local as
 * exclusive (a single-day event ends at 00:00 the next day), so a multi-day
 * event that ends at 2026-12-21T00:00:00 covers December 18 through 20.
 * Multi-day spans are capped at 31 days as a guard against bad upstream data.
 */
export function getEventLastDay(
  event: Pick<CalendarEventSummary, "startDateLocal" | "endDateLocal">,
): DateKey | null {
  const start = getEventStartKey(event);
  if (!start) return null;
  const endExclusive = dateKeyFromDateTime(event.endDateLocal);
  if (!endExclusive || endExclusive <= start) return start;
  const last = addDays(endExclusive, -1);
  const cap = addDays(start, 30);
  return last > cap ? cap : last;
}

/** Every local day an event covers, capped at 31 days. */
export function getEventCoveredDays(
  event: Pick<CalendarEventSummary, "startDateLocal" | "endDateLocal">,
): DateKey[] {
  const start = getEventStartKey(event);
  const last = getEventLastDay(event);
  if (!start || !last) return [];
  return eachDayKey(start, last);
}

/**
 * Group events on every day they cover (multi-day notes and races show on
 * each day). Intervals.icu end dates are exclusive; see getEventLastDay.
 */
export function groupEventsByDate(
  events: readonly CalendarEventSummary[],
): Map<DateKey, CalendarEventSummary[]> {
  const grouped = new Map<DateKey, CalendarEventSummary[]>();
  for (const event of events) {
    for (const key of getEventCoveredDays(event)) {
      const bucket = grouped.get(key);
      if (bucket) bucket.push(event);
      else grouped.set(key, [event]);
    }
  }
  for (const bucket of grouped.values()) bucket.sort(byStartTime);
  return grouped;
}

export function filterActivitiesBySports(
  activities: readonly ActivitySummary[],
  selectedSports: ReadonlySet<SportGroupId>,
): ActivitySummary[] {
  if (selectedSports.size === 0) return [...activities];
  return activities.filter((activity) =>
    selectedSports.has(getSportGroup(activity.type)),
  );
}

/** Untyped events (notes, goals without a sport) stay visible for every sport filter. */
export function filterEventsBySports(
  events: readonly CalendarEventSummary[],
  selectedSports: ReadonlySet<SportGroupId>,
): CalendarEventSummary[] {
  if (selectedSports.size === 0) return [...events];
  return events.filter(
    (event) =>
      !event.type || selectedSports.has(getSportGroup(event.type)),
  );
}

export function collectSportGroups(
  activities: readonly ActivitySummary[],
  events: readonly CalendarEventSummary[],
): SportGroupId[] {
  const found = new Set<SportGroupId>();
  for (const activity of activities) found.add(getSportGroup(activity.type));
  for (const event of events) {
    if (event.type) found.add(getSportGroup(event.type));
  }
  return orderSportGroups(found);
}

export function isWorkoutEvent(event: CalendarEventSummary): boolean {
  return (
    event.category === "WORKOUT" ||
    event.category.startsWith("RACE") ||
    event.category === "GOAL" ||
    event.category === "TARGET"
  );
}

export type WeekSummary = {
  weekStart: DateKey;
  weekEnd: DateKey;
  completedCount: number;
  timeSeconds: number;
  distanceMeters: number;
  elevationMeters: number;
  load: number;
  plannedCount: number;
  plannedTimeSeconds: number | null;
  plannedDistanceMeters: number | null;
  plannedLoad: number | null;
};

export function summarizeRange(
  activities: readonly ActivitySummary[],
  events: readonly CalendarEventSummary[],
  start: DateKey,
  end: DateKey,
): WeekSummary {
  const summary: WeekSummary = {
    weekStart: start,
    weekEnd: end,
    completedCount: 0,
    timeSeconds: 0,
    distanceMeters: 0,
    elevationMeters: 0,
    load: 0,
    plannedCount: 0,
    plannedTimeSeconds: null,
    plannedDistanceMeters: null,
    plannedLoad: null,
  };

  for (const activity of activities) {
    const key = getActivityDateKey(activity);
    if (!key || key < start || key > end) continue;
    summary.completedCount += 1;
    summary.timeSeconds += activity.movingTimeSeconds ?? 0;
    summary.distanceMeters += activity.distanceMeters ?? 0;
    summary.elevationMeters += activity.elevationGainMeters ?? 0;
    summary.load += activity.trainingLoad ?? 0;
  }

  let plannedTime = 0;
  let plannedDistance = 0;
  let plannedLoad = 0;
  let hasPlannedTime = false;
  let hasPlannedDistance = false;
  let hasPlannedLoad = false;

  for (const event of events) {
    if (!isWorkoutEvent(event)) continue;
    // Count an event in every week or range it visibly covers, including
    // multi-day races whose exclusive end date crosses a week boundary.
    const touchesRange = getEventCoveredDays(event).some(
      (day) => day >= start && day <= end,
    );
    if (!touchesRange) continue;
    summary.plannedCount += 1;

    if (event.plannedTimeSeconds !== null) {
      plannedTime += event.plannedTimeSeconds;
      hasPlannedTime = true;
    }
    if (event.plannedDistanceMeters !== null) {
      plannedDistance += event.plannedDistanceMeters;
      hasPlannedDistance = true;
    }
    if (event.plannedLoad !== null) {
      plannedLoad += event.plannedLoad;
      hasPlannedLoad = true;
    }
  }

  if (hasPlannedTime) summary.plannedTimeSeconds = plannedTime;
  if (hasPlannedDistance) summary.plannedDistanceMeters = plannedDistance;
  if (hasPlannedLoad) summary.plannedLoad = plannedLoad;

  return summary;
}

export function summarizeWeek(
  activities: readonly ActivitySummary[],
  events: readonly CalendarEventSummary[],
  weekStart: DateKey,
): WeekSummary {
  return summarizeRange(activities, events, weekStart, addDays(weekStart, 6));
}

export function summarizeWeeks(
  activities: readonly ActivitySummary[],
  events: readonly CalendarEventSummary[],
  weekStarts: readonly DateKey[],
): WeekSummary[] {
  return weekStarts.map((weekStart) =>
    summarizeWeek(activities, events, weekStart),
  );
}
