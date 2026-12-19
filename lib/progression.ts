import { getActivityDateKey, type DateRange } from "@/lib/calendar";
import {
  formatDateRange,
  formatDayMonth,
  formatMonthShortYear,
  formatMonthYear,
  formatWeekLabel,
} from "@/lib/calendar-format";
import {
  addDays,
  addMonthsToKey,
  diffDays,
  isValidDateKey,
  MIN_DATE_KEY,
  startOfMonthKey,
  startOfWeekKey,
  type DateKey,
} from "@/lib/date-keys";
import { formatVolumeAxisTick } from "@/lib/fitness";
import type { ActivitySummary, WellnessDay } from "@/lib/intervals/types";
import {
  getSportGroup,
  SPORT_GROUP_IDS,
  type SportGroupId,
} from "@/lib/sports";
import {
  formatDistanceShort,
  formatDurationShort,
  formatPace,
  formatSpeed,
  formatSwimPace,
  type UnitSystem,
} from "@/lib/units";

export type ProgressionGranularity = "week" | "month";

const MAX_WEEKLY_BUCKETS = 104;
const MAX_BUCKETS = 400;
const TREND_BUCKETS = 4;
const MAX_SPORT_WEEKLY_BUCKETS = 13;

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function positiveOrNull(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : null;
}

function nonNegativeOrNull(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : null;
}

function bucketKeysFor(
  start: DateKey,
  end: DateKey,
  granularity: ProgressionGranularity,
  weekStartsOn: 0 | 1,
): DateKey[] {
  const keys: DateKey[] = [];
  if (granularity === "week") {
    let cursor = startOfWeekKey(start, weekStartsOn);
    const last = startOfWeekKey(end, weekStartsOn);
    while (cursor <= last && keys.length < MAX_BUCKETS) {
      keys.push(cursor);
      cursor = addDays(cursor, 7);
    }
  } else {
    let cursor = startOfMonthKey(start);
    const last = startOfMonthKey(end);
    while (cursor <= last && keys.length < MAX_BUCKETS) {
      keys.push(cursor);
      cursor = addMonthsToKey(cursor, 1);
    }
  }
  return keys;
}

function bucketMeta(
  key: DateKey,
  granularity: ProgressionGranularity,
): { label: string; fullLabel: string } {
  if (granularity === "week") {
    return {
      label: formatDayMonth(key),
      fullLabel: formatWeekLabel(key),
    };
  }
  return {
    label: formatMonthShortYear(key),
    fullLabel: formatMonthYear(key),
  };
}

/* -------------------------------------------------------------------------- */
/* Fitness progression                                                        */
/* -------------------------------------------------------------------------- */

export type FitnessProgressionPoint = {
  key: DateKey;
  label: string;
  fullLabel: string;
  /** Total training load in the bucket. */
  load: number;
  /** Average CTL across wellness readings in the bucket. */
  ctl: number | null;
  /** Trailing four-bucket average of the CTL values. */
  ctlTrend: number | null;
  sessions: number;
};

export type FitnessProgression = {
  granularity: ProgressionGranularity;
  /** Number of buckets in the trailing average. */
  trendWindow: number;
  points: FitnessProgressionPoint[];
  totalLoad: number;
  hasLoad: boolean;
  hasCtl: boolean;
  firstCtl: number | null;
  latestCtl: number | null;
  ctlChange: number | null;
  bestLoad: { key: DateKey; fullLabel: string; load: number } | null;
};

function emptyFitnessProgression(
  granularity: ProgressionGranularity,
): FitnessProgression {
  return {
    granularity,
    trendWindow: TREND_BUCKETS,
    points: [],
    totalLoad: 0,
    hasLoad: false,
    hasCtl: false,
    firstCtl: null,
    latestCtl: null,
    ctlChange: null,
    bestLoad: null,
  };
}

/**
 * Weekly (or monthly for long ranges) training load and fitness (CTL)
 * progression. Load comes from completed activities; CTL comes from wellness
 * readings. A trailing four-bucket average smooths the fitness trend.
 */
export function buildFitnessProgression(
  wellness: readonly WellnessDay[],
  activities: readonly ActivitySummary[],
  range: DateRange,
  weekStartsOn: 0 | 1,
): FitnessProgression {
  const isAllRange = range.from <= MIN_DATE_KEY;
  const ctlRecords = wellness
    .filter(
      (record) =>
        isValidDateKey(record.date) &&
        record.ctl !== null &&
        Number.isFinite(record.ctl) &&
        record.date >= range.from &&
        record.date <= range.to,
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  const inRangeActivities = activities.filter((activity) => {
    if (activity.limited) return false;
    const date = getActivityDateKey(activity);
    return date !== null && date >= range.from && date <= range.to;
  });

  let start: DateKey = range.from;
  if (isAllRange) {
    let earliest: DateKey | null = null;
    for (const record of ctlRecords) {
      if (earliest === null || record.date < earliest) earliest = record.date;
    }
    for (const activity of inRangeActivities) {
      const date = getActivityDateKey(activity);
      if (date && (earliest === null || date < earliest)) earliest = date;
    }
    if (earliest === null) return emptyFitnessProgression("week");
    start = earliest;
  }

  let granularity: ProgressionGranularity = "week";
  const weekCount =
    Math.floor(
      diffDays(
        startOfWeekKey(range.to, weekStartsOn),
        startOfWeekKey(start, weekStartsOn),
      ) / 7,
    ) + 1;
  if (weekCount > MAX_WEEKLY_BUCKETS) granularity = "month";

  const keys = bucketKeysFor(start, range.to, granularity, weekStartsOn);
  if (keys.length === 0) return emptyFitnessProgression(granularity);

  const bucketOf = (date: DateKey): DateKey =>
    granularity === "week"
      ? startOfWeekKey(date, weekStartsOn)
      : startOfMonthKey(date);

  const ctlTotals = new Map<DateKey, { sum: number; count: number }>();
  for (const record of ctlRecords) {
    if (record.ctl === null) continue;
    const key = bucketOf(record.date);
    const entry = ctlTotals.get(key) ?? { sum: 0, count: 0 };
    entry.sum += record.ctl;
    entry.count += 1;
    ctlTotals.set(key, entry);
  }

  const loads = new Map<DateKey, number>();
  const sessions = new Map<DateKey, number>();
  for (const activity of inRangeActivities) {
    const date = getActivityDateKey(activity);
    if (!date) continue;
    const key = bucketOf(date);
    const load = nonNegativeOrNull(activity.trainingLoad) ?? 0;
    loads.set(key, (loads.get(key) ?? 0) + load);
    sessions.set(key, (sessions.get(key) ?? 0) + 1);
  }

  const points: FitnessProgressionPoint[] = [];
  const ctlValues: (number | null)[] = [];
  let totalLoad = 0;
  let hasLoad = false;
  let hasCtl = false;
  let bestLoad: FitnessProgression["bestLoad"] = null;

  for (const key of keys) {
    const meta = bucketMeta(key, granularity);
    const ctlEntry = ctlTotals.get(key);
    const ctl =
      ctlEntry && ctlEntry.count > 0
        ? round1(ctlEntry.sum / ctlEntry.count)
        : null;
    if (ctl !== null) hasCtl = true;
    const load = round1(loads.get(key) ?? 0);
    if (load > 0) hasLoad = true;
    totalLoad += load;
    if (!bestLoad || load > bestLoad.load) {
      bestLoad = { key, fullLabel: meta.fullLabel, load };
    }
    points.push({
      key,
      label: meta.label,
      fullLabel: meta.fullLabel,
      load,
      ctl,
      ctlTrend: null,
      sessions: sessions.get(key) ?? 0,
    });
    ctlValues.push(ctl);
  }

  // Trailing average of CTL values over the last few buckets.
  for (let index = 0; index < points.length; index += 1) {
    let sum = 0;
    let count = 0;
    for (
      let offset = 0;
      offset < TREND_BUCKETS && index - offset >= 0;
      offset += 1
    ) {
      const value = ctlValues[index - offset];
      if (value !== null && value !== undefined) {
        sum += value;
        count += 1;
      }
    }
    const point = points[index];
    if (point) point.ctlTrend = count > 0 ? round1(sum / count) : null;
  }

  let firstCtl: number | null = null;
  let latestCtl: number | null = null;
  for (const point of points) {
    if (point.ctl !== null) {
      if (firstCtl === null) firstCtl = point.ctl;
      latestCtl = point.ctl;
    }
  }
  if (totalLoad === 0) bestLoad = null;

  return {
    granularity,
    trendWindow: TREND_BUCKETS,
    points,
    totalLoad: round1(totalLoad),
    hasLoad,
    hasCtl,
    firstCtl,
    latestCtl,
    ctlChange:
      firstCtl !== null && latestCtl !== null
        ? round1(latestCtl - firstCtl)
        : null,
    bestLoad,
  };
}

/* -------------------------------------------------------------------------- */
/* Sport progression                                                          */
/* -------------------------------------------------------------------------- */

export type SportPerformanceMetric =
  | "pace"
  | "swimPace"
  | "power"
  | "speed"
  | "heartRate";

export type SportProgressionPoint = {
  key: DateKey;
  label: string;
  fullLabel: string;
  /** Distance in metres or moving time in seconds, depending on volumeKind. */
  volume: number;
  sessions: number;
  /** Raw performance value: s/km, s/100m, W, m/s, or bpm. */
  performance: number | null;
};

export type SportProgression = {
  group: SportGroupId;
  granularity: ProgressionGranularity;
  volumeKind: "distance" | "time";
  totalVolume: number;
  totalSessions: number;
  metric: SportPerformanceMetric | null;
  metricLabel: string;
  metricBetter: "lower" | "higher";
  points: SportProgressionPoint[];
  firstPerformance: number | null;
  latestPerformance: number | null;
  bestPerformance: number | null;
};

type MetricChoice = {
  metric: SportPerformanceMetric;
  label: string;
  better: "lower" | "higher";
};

function pickSportMetric(
  group: SportGroupId,
  activities: readonly ActivitySummary[],
): MetricChoice | null {
  const hasDistance = activities.some(
    (item) => (positiveOrNull(item.distanceMeters) ?? 0) > 0,
  );
  const hasTime = activities.some(
    (item) => (positiveOrNull(item.movingTimeSeconds) ?? 0) > 0,
  );
  const hasWatts = activities.some(
    (item) => (positiveOrNull(item.averageWatts) ?? 0) > 0,
  );
  const hasSpeed = activities.some(
    (item) => (positiveOrNull(item.averageSpeedMps) ?? 0) > 0,
  );
  const hasHeartRate = activities.some(
    (item) => (positiveOrNull(item.averageHeartRate) ?? 0) > 0,
  );
  const heartRate: MetricChoice = {
    metric: "heartRate",
    label: "Avg heart rate",
    better: "higher",
  };

  if (group === "run" || group === "walk") {
    if (hasDistance && hasTime) {
      return { metric: "pace", label: "Avg pace", better: "lower" };
    }
    if (hasSpeed) {
      return { metric: "speed", label: "Avg speed", better: "higher" };
    }
    return hasHeartRate ? heartRate : null;
  }
  if (group === "swim") {
    if (hasDistance && hasTime) {
      return { metric: "swimPace", label: "Avg pace", better: "lower" };
    }
    return hasHeartRate ? heartRate : null;
  }
  if (group === "ride") {
    if (hasWatts) {
      return { metric: "power", label: "Avg power", better: "higher" };
    }
    if (hasDistance && hasTime) {
      return { metric: "speed", label: "Avg speed", better: "higher" };
    }
    return hasHeartRate ? heartRate : null;
  }
  // Strength has no speed or distance; other sports use speed when present.
  if (group === "other" && hasDistance && hasTime) {
    return { metric: "speed", label: "Avg speed", better: "higher" };
  }
  return hasHeartRate ? heartRate : null;
}

type MetricAccumulator = {
  time: number;
  distance: number;
  weightedValue: number;
  weight: number;
  count: number;
};

function createAccumulator(): MetricAccumulator {
  return { time: 0, distance: 0, weightedValue: 0, weight: 0, count: 0 };
}

function addToAccumulator(
  accumulator: MetricAccumulator,
  activity: ActivitySummary,
  metric: SportPerformanceMetric,
): void {
  const time = positiveOrNull(activity.movingTimeSeconds);
  const distance = positiveOrNull(activity.distanceMeters);
  if (metric === "pace" || metric === "swimPace" || metric === "speed") {
    if (time !== null && distance !== null) {
      accumulator.time += time;
      accumulator.distance += distance;
      accumulator.count += 1;
    }
    return;
  }
  const value =
    metric === "power"
      ? positiveOrNull(activity.averageWatts)
      : positiveOrNull(activity.averageHeartRate);
  if (value === null) return;
  const weight = time ?? 1;
  accumulator.weightedValue += value * weight;
  accumulator.weight += weight;
  accumulator.count += 1;
}

function resolveAccumulator(
  accumulator: MetricAccumulator,
  metric: SportPerformanceMetric,
): number | null {
  if (metric === "pace") {
    return accumulator.distance > 0 && accumulator.time > 0
      ? round1(accumulator.time / (accumulator.distance / 1000))
      : null;
  }
  if (metric === "swimPace") {
    return accumulator.distance > 0 && accumulator.time > 0
      ? round1((accumulator.time / accumulator.distance) * 100)
      : null;
  }
  if (metric === "speed") {
    return accumulator.distance > 0 && accumulator.time > 0
      ? round1(accumulator.distance / accumulator.time)
      : null;
  }
  return accumulator.weight > 0 && accumulator.count > 0
    ? round1(accumulator.weightedValue / accumulator.weight)
    : null;
}

/**
 * One progression series per sport group with completed activities in the
 * range. Volume picks distance for distance sports and time otherwise. The
 * performance metric adapts to the sport: pace for runs and walks, swim pace,
 * power for rides (speed when power is missing), speed where available, and
 * heart rate for strength work.
 */
export function buildSportProgressions(
  activities: readonly ActivitySummary[],
  range: DateRange,
  weekStartsOn: 0 | 1,
): SportProgression[] {
  const isAllRange = range.from <= MIN_DATE_KEY;
  const inRange = activities.filter((activity) => {
    if (activity.limited) return false;
    const date = getActivityDateKey(activity);
    return date !== null && date >= range.from && date <= range.to;
  });
  if (inRange.length === 0) return [];

  const byGroup = new Map<
    SportGroupId,
    { activity: ActivitySummary; date: DateKey }[]
  >();
  for (const activity of inRange) {
    const date = getActivityDateKey(activity);
    if (!date) continue;
    const group = getSportGroup(activity.type);
    const bucket = byGroup.get(group) ?? [];
    bucket.push({ activity, date });
    byGroup.set(group, bucket);
  }

  const result: SportProgression[] = [];

  for (const group of SPORT_GROUP_IDS) {
    const items = byGroup.get(group);
    if (!items || items.length === 0) continue;

    let start: DateKey = range.from;
    if (isAllRange) {
      let earliest = items[0]!.date;
      for (const item of items) {
        if (item.date < earliest) earliest = item.date;
      }
      start = earliest;
    }

    const weekCount =
      Math.floor(
        diffDays(
          startOfWeekKey(range.to, weekStartsOn),
          startOfWeekKey(start, weekStartsOn),
        ) / 7,
      ) + 1;
    const granularity: ProgressionGranularity =
      isAllRange || weekCount > MAX_SPORT_WEEKLY_BUCKETS ? "month" : "week";

    const keys = bucketKeysFor(start, range.to, granularity, weekStartsOn);
    if (keys.length === 0) continue;

    const bucketOf = (date: DateKey): DateKey =>
      granularity === "week"
        ? startOfWeekKey(date, weekStartsOn)
        : startOfMonthKey(date);

    const volumeKind: "distance" | "time" = items.some(
      (item) => (positiveOrNull(item.activity.distanceMeters) ?? 0) > 0,
    )
      ? "distance"
      : "time";
    const metricChoice = pickSportMetric(
      group,
      items.map((item) => item.activity),
    );

    const buckets = new Map<
      DateKey,
      { volume: number; sessions: number; accumulator: MetricAccumulator }
    >();
    for (const key of keys) {
      buckets.set(key, {
        volume: 0,
        sessions: 0,
        accumulator: createAccumulator(),
      });
    }

    for (const item of items) {
      const bucket = buckets.get(bucketOf(item.date));
      if (!bucket) continue;
      bucket.sessions += 1;
      bucket.volume +=
        volumeKind === "distance"
          ? (positiveOrNull(item.activity.distanceMeters) ?? 0)
          : (positiveOrNull(item.activity.movingTimeSeconds) ?? 0);
      if (metricChoice) {
        addToAccumulator(bucket.accumulator, item.activity, metricChoice.metric);
      }
    }

    const points: SportProgressionPoint[] = keys.flatMap((key) => {
      const bucket = buckets.get(key);
      if (!bucket) return [];
      const meta = bucketMeta(key, granularity);
      return [
        {
          key,
          label: meta.label,
          fullLabel: meta.fullLabel,
          volume: round1(bucket.volume),
          sessions: bucket.sessions,
          performance: metricChoice
            ? resolveAccumulator(bucket.accumulator, metricChoice.metric)
            : null,
        },
      ];
    });

    let totalVolume = 0;
    let totalSessions = 0;
    let firstPerformance: number | null = null;
    let latestPerformance: number | null = null;
    let bestPerformance: number | null = null;
    for (const point of points) {
      totalVolume += point.volume;
      totalSessions += point.sessions;
      if (point.performance !== null) {
        if (firstPerformance === null) firstPerformance = point.performance;
        latestPerformance = point.performance;
        if (
          bestPerformance === null ||
          (metricChoice?.better === "lower"
            ? point.performance < bestPerformance
            : point.performance > bestPerformance)
        ) {
          bestPerformance = point.performance;
        }
      }
    }

    result.push({
      group,
      granularity,
      volumeKind,
      totalVolume: round1(totalVolume),
      totalSessions,
      metric: metricChoice?.metric ?? null,
      metricLabel: metricChoice?.label ?? "",
      metricBetter: metricChoice?.better ?? "higher",
      points,
      firstPerformance,
      latestPerformance,
      bestPerformance,
    });
  }

  return result;
}

/* -------------------------------------------------------------------------- */
/* Formatting                                                                 */
/* -------------------------------------------------------------------------- */

export function formatSportVolume(
  kind: "distance" | "time",
  value: number,
  unitSystem: UnitSystem,
): string {
  return kind === "distance"
    ? formatDistanceShort(value, unitSystem)
    : formatDurationShort(value);
}

export function formatSportVolumeAxis(
  kind: "distance" | "time",
  value: number,
  unitSystem: UnitSystem,
): string {
  if (kind === "time") return formatVolumeAxisTick("time", value, unitSystem);
  const converted =
    unitSystem === "imperial" ? value / 1609.344 : value / 1000;
  if (converted <= 0) return "0";
  if (converted >= 10) return String(Math.round(converted));
  return converted.toFixed(1).replace(/\.0$/, "");
}

export function formatSportPerformance(
  metric: SportPerformanceMetric | null,
  value: number | null,
  unitSystem: UnitSystem,
): string {
  if (metric === null || value === null) return "—";
  if (metric === "pace") return formatPace(value, unitSystem);
  if (metric === "swimPace") return formatSwimPace(value, unitSystem);
  if (metric === "power") return `${Math.round(value)} W`;
  if (metric === "speed") return formatSpeed(value, unitSystem);
  return `${Math.round(value)} bpm`;
}

function timeTick(seconds: number): string {
  const total = Math.round(seconds);
  const minutes = Math.floor(total / 60);
  const remaining = total % 60;
  return `${minutes}:${String(remaining).padStart(2, "0")}`;
}

export function formatSportPerformanceTick(
  metric: SportPerformanceMetric | null,
  value: number,
  unitSystem: UnitSystem,
): string {
  if (metric === "pace") {
    return timeTick(
      unitSystem === "imperial" ? value * 1.609_344 : value,
    );
  }
  if (metric === "swimPace") {
    return timeTick(
      unitSystem === "imperial" ? value * (100 / 109.361_33) : value,
    );
  }
  if (metric === "power") return String(Math.round(value));
  if (metric === "heartRate") return String(Math.round(value));
  if (metric === "speed") {
    const kmh = value * 3.6;
    const converted = unitSystem === "imperial" ? kmh / 1.609_344 : kmh;
    return converted >= 10
      ? String(Math.round(converted))
      : converted.toFixed(1).replace(/\.0$/, "");
  }
  return String(Math.round(value));
}

/** Compact prose summary for screen readers. */
export function describeProgressionRange(range: DateRange): string {
  return formatDateRange(range.from, range.to);
}
