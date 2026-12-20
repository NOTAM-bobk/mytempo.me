import { getActivityDateKey } from "@/lib/calendar";
import { formatMonthYear } from "@/lib/calendar-format";
import {
  isValidDateKey,
  startOfWeekKey,
  type DateKey,
} from "@/lib/date-keys";
import type { ActivitySummary, WellnessDay } from "@/lib/intervals/types";
import {
  formatDistanceShort,
  formatElevation,
  type UnitSystem,
} from "@/lib/units";

export type LifetimeActivityHighlight = {
  id: string;
  name: string;
  date: DateKey;
  distanceMeters: number | null;
  movingTimeSeconds: number | null;
  type: string | null;
};

export type LifetimeWeekHighlight = {
  weekStart: DateKey;
  distanceMeters: number;
  movingTimeSeconds: number;
};

/**
 * All-time totals from every completed activity and wellness day on record.
 * Limited Strava entries are skipped, matching the training volume charts.
 */
export type LifetimeTotals = {
  hasData: boolean;
  activityCount: number;
  distanceMeters: number;
  movingTimeSeconds: number;
  elevationGainMeters: number;
  trainingLoad: number;
  steps: number | null;
  stepDays: number;
  sleepSeconds: number | null;
  sleepDays: number;
  firstActivityDate: DateKey | null;
  lastActivityDate: DateKey | null;
  firstWellnessDate: DateKey | null;
  longestDistance: LifetimeActivityHighlight | null;
  longestDuration: LifetimeActivityHighlight | null;
  biggestWeek: LifetimeWeekHighlight | null;
};

function nonNegative(value: number | null | undefined): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : 0;
}

function usableSteps(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : null;
}

function usableSleep(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : null;
}

export function buildLifetimeTotals({
  activities,
  wellness,
  today,
  weekStartsOn = 1,
}: {
  activities: readonly ActivitySummary[];
  wellness: readonly WellnessDay[];
  today: DateKey;
  weekStartsOn?: 0 | 1;
}): LifetimeTotals {
  let activityCount = 0;
  let distanceMeters = 0;
  let movingTimeSeconds = 0;
  let elevationGainMeters = 0;
  let trainingLoad = 0;
  let firstActivityDate: DateKey | null = null;
  let lastActivityDate: DateKey | null = null;
  let longestDistance: LifetimeActivityHighlight | null = null;
  let longestDuration: LifetimeActivityHighlight | null = null;
  const weekTotals = new Map<
    DateKey,
    { distanceMeters: number; movingTimeSeconds: number }
  >();

  for (const activity of activities) {
    if (activity.limited) continue;
    const date = getActivityDateKey(activity);
    if (!date || date > today) continue;

    activityCount += 1;
    if (firstActivityDate === null || date < firstActivityDate) {
      firstActivityDate = date;
    }
    if (lastActivityDate === null || date > lastActivityDate) {
      lastActivityDate = date;
    }

    const distance = nonNegative(activity.distanceMeters);
    const time = nonNegative(activity.movingTimeSeconds);
    const elevation = nonNegative(activity.elevationGainMeters);
    const load = nonNegative(activity.trainingLoad);

    distanceMeters += distance;
    movingTimeSeconds += time;
    elevationGainMeters += elevation;
    trainingLoad += load;

    if (distance > 0 || time > 0) {
      const weekStart = startOfWeekKey(date, weekStartsOn);
      const bucket = weekTotals.get(weekStart) ?? {
        distanceMeters: 0,
        movingTimeSeconds: 0,
      };
      bucket.distanceMeters += distance;
      bucket.movingTimeSeconds += time;
      weekTotals.set(weekStart, bucket);
    }

    const highlight: LifetimeActivityHighlight = {
      id: activity.id,
      name: activity.name,
      date,
      distanceMeters: distance > 0 ? distance : null,
      movingTimeSeconds: time > 0 ? time : null,
      type: activity.type,
    };
    if (
      distance > 0 &&
      (longestDistance === null ||
        distance > (longestDistance.distanceMeters ?? 0))
    ) {
      longestDistance = highlight;
    }
    if (
      time > 0 &&
      (longestDuration === null ||
        time > (longestDuration.movingTimeSeconds ?? 0))
    ) {
      longestDuration = highlight;
    }
  }

  let biggestWeek: LifetimeWeekHighlight | null = null;
  for (const [weekStart, bucket] of weekTotals) {
    if (biggestWeek === null) {
      biggestWeek = { weekStart, ...bucket };
      continue;
    }
    if (
      bucket.distanceMeters > biggestWeek.distanceMeters ||
      (bucket.distanceMeters === biggestWeek.distanceMeters &&
        bucket.movingTimeSeconds > biggestWeek.movingTimeSeconds)
    ) {
      biggestWeek = { weekStart, ...bucket };
    }
  }

  let stepsTotal = 0;
  let stepDays = 0;
  let sleepTotal = 0;
  let sleepDays = 0;
  let firstWellnessDate: DateKey | null = null;
  const seenDays = new Set<DateKey>();

  for (const record of wellness) {
    if (!isValidDateKey(record.date) || record.date > today) continue;
    if (seenDays.has(record.date)) continue;
    seenDays.add(record.date);

    const daySteps = usableSteps(record.steps);
    const daySleep = usableSleep(record.sleepSeconds);
    if (daySteps === null && daySleep === null) continue;

    if (firstWellnessDate === null || record.date < firstWellnessDate) {
      firstWellnessDate = record.date;
    }
    if (daySteps !== null) {
      stepsTotal += daySteps;
      stepDays += 1;
    }
    if (daySleep !== null) {
      sleepTotal += daySleep;
      sleepDays += 1;
    }
  }

  return {
    hasData: activityCount > 0 || stepDays > 0 || sleepDays > 0,
    activityCount,
    distanceMeters,
    movingTimeSeconds,
    elevationGainMeters,
    trainingLoad,
    steps: stepDays > 0 ? stepsTotal : null,
    stepDays,
    sleepSeconds: sleepDays > 0 ? sleepTotal : null,
    sleepDays,
    firstActivityDate,
    lastActivityDate,
    firstWellnessDate,
    longestDistance,
    longestDuration,
    biggestWeek,
  };
}

const integerFormat = new Intl.NumberFormat("en-US");

/** Whole-number grouping for lifetime counts, load, and steps. */
export function formatLifetimeCount(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0";
  return integerFormat.format(Math.round(value));
}

/** All-time mileage, e.g. "12,480 km" or "7,754 mi". */
export function formatLifetimeDistance(
  meters: number,
  unitSystem: UnitSystem,
): string {
  return formatDistanceShort(Math.max(0, meters), unitSystem);
}

/** All-time moving or sleep time, e.g. "412h 30m" or "1,204h". */
export function formatLifetimeDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0m";
  const totalMinutes = Math.round(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours >= 1000) return `${integerFormat.format(hours)}h`;
  if (hours > 0) {
    return minutes > 0
      ? `${integerFormat.format(hours)}h ${minutes}m`
      : `${integerFormat.format(hours)}h`;
  }
  return `${minutes}m`;
}

/** All-time elevation gain in metres or feet. */
export function formatLifetimeElevation(
  meters: number,
  unitSystem: UnitSystem,
): string {
  return formatElevation(Math.max(0, meters), unitSystem);
}

/** Month and year of the first recorded activity or wellness day. */
export function formatLifetimeSince(
  totals: Pick<LifetimeTotals, "firstActivityDate" | "firstWellnessDate">,
): string | null {
  const candidates = [totals.firstActivityDate, totals.firstWellnessDate].filter(
    (value): value is DateKey => value !== null,
  );
  if (candidates.length === 0) return null;
  const earliest = candidates.reduce((a, b) => (a < b ? a : b));
  return formatMonthYear(earliest);
}
