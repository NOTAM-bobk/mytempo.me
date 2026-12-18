import { getActivityDateKey } from "@/lib/calendar";
import {
  addDays,
  addMonthsToKey,
  isValidDateKey,
  MIN_DATE_KEY,
  type DateKey,
} from "@/lib/date-keys";
import type { ActivitySummary } from "@/lib/intervals/types";
import { getSportGroup, type SportGroupId } from "@/lib/sports";
import {
  formatPace,
  formatSpeed,
  formatSwimPace,
  type UnitSystem,
} from "@/lib/units";

export const ACTIVITY_PAGE_SIZE = 25;

export const ACTIVITY_RANGE_PRESETS = [
  { value: "30d", label: "30 days" },
  { value: "3m", label: "3 months" },
  { value: "6m", label: "6 months" },
  { value: "1y", label: "1 year" },
  { value: "all", label: "All time" },
  { value: "custom", label: "Custom" },
] as const;

export type ActivityRangePreset =
  (typeof ACTIVITY_RANGE_PRESETS)[number]["value"];
export type BuiltInRangePreset = Exclude<ActivityRangePreset, "custom">;

export const ACTIVITY_SORT_OPTIONS = [
  { value: "date-desc", label: "Newest first" },
  { value: "date-asc", label: "Oldest first" },
  { value: "distance-desc", label: "Longest distance" },
  { value: "duration-desc", label: "Longest duration" },
  { value: "load-desc", label: "Highest load" },
] as const;

export type ActivitySort = (typeof ACTIVITY_SORT_OPTIONS)[number]["value"];

export type ActivityDateRange = { from: DateKey; to: DateKey };

export function getPresetRange(
  preset: BuiltInRangePreset,
  todayKey: DateKey,
): ActivityDateRange {
  let from: DateKey;
  switch (preset) {
    case "30d":
      from = addDays(todayKey, -29);
      break;
    case "3m":
      from = addMonthsToKey(todayKey, -3);
      break;
    case "6m":
      from = addMonthsToKey(todayKey, -6);
      break;
    case "1y":
      from = addMonthsToKey(todayKey, -12);
      break;
    case "all":
      from = MIN_DATE_KEY;
      break;
  }
  if (from < MIN_DATE_KEY) from = MIN_DATE_KEY;
  return { from, to: todayKey };
}

export function resolveActivityDateRange(
  preset: ActivityRangePreset,
  todayKey: DateKey,
  customFrom: string,
  customTo: string,
): ActivityDateRange | null {
  if (preset !== "custom") return getPresetRange(preset, todayKey);
  if (!isValidDateKey(customFrom) || !isValidDateKey(customTo)) return null;
  if (customFrom > customTo) return null;
  return { from: customFrom, to: customTo };
}

export function filterActivities(
  activities: readonly ActivitySummary[],
  options: {
    from: DateKey;
    to: DateKey;
    search: string;
    sports: ReadonlySet<SportGroupId>;
  },
): ActivitySummary[] {
  const query = options.search.trim().toLowerCase();

  return activities.filter((activity) => {
    const day = getActivityDateKey(activity);
    if (!day || day < options.from || day > options.to) return false;
    if (
      options.sports.size > 0 &&
      !options.sports.has(getSportGroup(activity.type))
    ) {
      return false;
    }
    if (query) {
      const haystack = [
        activity.name,
        activity.type ?? "",
        activity.limited ? "limited strava" : "",
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
}

function startStamp(activity: ActivitySummary): string {
  return activity.startDateLocal ?? activity.startDate ?? "";
}

function numeric(value: number | null): number {
  return typeof value === "number" && Number.isFinite(value) ? value : -1;
}

export function sortActivities(
  activities: readonly ActivitySummary[],
  sort: ActivitySort,
): ActivitySummary[] {
  const byDateDesc = (a: ActivitySummary, b: ActivitySummary) =>
    startStamp(b).localeCompare(startStamp(a)) ||
    a.id.localeCompare(b.id) ||
    a.name.localeCompare(b.name);
  const byDateAsc = (a: ActivitySummary, b: ActivitySummary) =>
    startStamp(a).localeCompare(startStamp(b)) ||
    a.id.localeCompare(b.id) ||
    a.name.localeCompare(b.name);

  const copy = [...activities];
  switch (sort) {
    case "date-desc":
      copy.sort(byDateDesc);
      break;
    case "date-asc":
      copy.sort(byDateAsc);
      break;
    case "distance-desc":
      copy.sort(
        (a, b) =>
          numeric(b.distanceMeters) - numeric(a.distanceMeters) ||
          byDateDesc(a, b),
      );
      break;
    case "duration-desc":
      copy.sort(
        (a, b) =>
          numeric(b.movingTimeSeconds) - numeric(a.movingTimeSeconds) ||
          byDateDesc(a, b),
      );
      break;
    case "load-desc":
      copy.sort(
        (a, b) =>
          numeric(b.trainingLoad) - numeric(a.trainingLoad) ||
          byDateDesc(a, b),
      );
      break;
  }
  return copy;
}

export type SecondaryMetric = { label: string; value: string };

/**
 * Pick the extra list metric for a sport: pace for runs and walks, pace/100m
 * for swims, power or speed for rides, and whatever exists for other sports.
 */
export function getSecondaryMetric(
  activity: ActivitySummary,
  unitSystem: UnitSystem,
): SecondaryMetric | null {
  const group = getSportGroup(activity.type);
  const speed = activity.averageSpeedMps;
  const watts = activity.averageWatts;
  const hasSpeed = typeof speed === "number" && speed > 0;
  const hasWatts = typeof watts === "number" && watts > 0;

  if ((group === "run" || group === "walk") && hasSpeed) {
    return { label: "Pace", value: formatPace(1000 / speed, unitSystem) };
  }
  if (group === "swim" && hasSpeed) {
    return { label: "Pace", value: formatSwimPace(100 / speed, unitSystem) };
  }
  if (hasWatts) {
    return { label: "Power", value: `${Math.round(watts)} W` };
  }
  if (hasSpeed) {
    return { label: "Speed", value: formatSpeed(speed, unitSystem) };
  }
  return null;
}

/** Short label describing the current activity date range. */
export function describeActivityRange(
  preset: ActivityRangePreset,
  range: ActivityDateRange,
): string {
  if (preset !== "custom") {
    const found = ACTIVITY_RANGE_PRESETS.find(
      (option) => option.value === preset,
    );
    return found?.label ?? "Custom";
  }
  return `${range.from} to ${range.to}`;
}
