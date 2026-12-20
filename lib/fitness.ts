import {
  addDays,
  addMonthsToKey,
  dateKeyToUtcMs,
  diffDays,
  isValidDateKey,
  MIN_DATE_KEY,
  startOfMonthKey,
  startOfWeekKey,
  type DateKey,
} from "@/lib/date-keys";
import {
  formatDateRange,
  formatDayMonth,
  formatMonthShortYear,
  formatMonthYear,
} from "@/lib/calendar-format";
import { getActivityDateKey, type DateRange } from "@/lib/calendar";
import type {
  ActivitySummary,
  ActivityZoneBucket,
  ActivityZoneKind,
  ActivityZonePaceUnit,
  ActivityZoneSet,
  ActivityZoneSummary,
  WellnessDay,
} from "@/lib/intervals/types";
import {
  getSportGroup,
  SPORT_GROUP_IDS,
  type SportGroupId,
} from "@/lib/sports";
import {
  formatDistanceShort,
  formatDurationShort,
  formatElevation,
  type UnitSystem,
} from "@/lib/units";

export const FITNESS_RANGE_IDS = ["6w", "3m", "6m", "1y", "all"] as const;
export type FitnessRangeId = (typeof FITNESS_RANGE_IDS)[number];

export const FITNESS_RANGE_OPTIONS: readonly {
  value: FitnessRangeId;
  label: string;
}[] = [
  { value: "6w", label: "6 wk" },
  { value: "3m", label: "3 mo" },
  { value: "6m", label: "6 mo" },
  { value: "1y", label: "1 yr" },
  { value: "all", label: "All" },
];

/** Inclusive date range for a fitness or wellness preset. */
export function getFitnessRange(id: FitnessRangeId, today: DateKey): DateRange {
  let from: DateKey;
  if (id === "6w") from = addDays(today, -41);
  else if (id === "3m") from = addMonthsToKey(today, -3);
  else if (id === "6m") from = addMonthsToKey(today, -6);
  else if (id === "1y") from = addMonthsToKey(today, -12);
  else from = MIN_DATE_KEY;
  if (from > today) from = today;
  return { from, to: today };
}

/** Extra lookback days so 7-day rolling averages are complete at range start. */
export const WELLNESS_LOOKBACK_DAYS = 6;

export function getWellnessFetchRange(range: DateRange): DateRange {
  const buffered = addDays(range.from, -WELLNESS_LOOKBACK_DAYS);
  return {
    from: buffered < MIN_DATE_KEY ? MIN_DATE_KEY : buffered,
    to: range.to,
  };
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function formatSigned(value: number, digits = 1): string {
  const rounded = Number(value.toFixed(digits));
  if (rounded === 0) return (0).toFixed(digits);
  return `${rounded > 0 ? "+" : ""}${rounded.toFixed(digits)}`;
}

export function formatOneDecimal(value: number | null): string {
  return value === null ? "—" : value.toFixed(1);
}

function downsampleEvenly<T>(points: readonly T[], maxPoints: number): T[] {
  if (points.length <= maxPoints) return [...points];
  const result: T[] = [];
  const last = points.length - 1;
  for (let index = 0; index < maxPoints; index += 1) {
    const sourceIndex = Math.round((index * last) / (maxPoints - 1));
    const point = points[sourceIndex];
    if (point !== undefined && result[result.length - 1] !== point) {
      result.push(point);
    }
  }
  return result;
}

/* -------------------------------------------------------------------------- */
/* Performance management                                                     */
/* -------------------------------------------------------------------------- */

export type PmcPoint = {
  date: DateKey;
  timeMs: number;
  ctl: number | null;
  atl: number | null;
  form: number | null;
};

const MAX_PMC_POINTS = 600;

/** Up to this many points, form is drawn as bars; longer ranges use a line. */
export const PMC_FORM_BAR_MAX_POINTS = 180;

export function shouldDrawPmcFormBars(pointCount: number): boolean {
  return pointCount <= PMC_FORM_BAR_MAX_POINTS;
}

/**
 * Build the fitness (CTL), fatigue (ATL), and form (TSB) series for a range.
 * Form is fitness minus fatigue because intervals.icu does not return it
 * directly. Missing days stay missing so the chart shows real gaps.
 */
export function buildPmcSeries(
  records: readonly WellnessDay[],
  range: DateRange,
): PmcPoint[] {
  const byDate = new Map<DateKey, WellnessDay>();
  for (const record of records) {
    if (!isValidDateKey(record.date)) continue;
    if (record.date < range.from || record.date > range.to) continue;
    byDate.set(record.date, record);
  }

  const points: PmcPoint[] = [];
  for (const date of [...byDate.keys()].sort()) {
    const record = byDate.get(date);
    if (!record) continue;
    if (record.ctl === null && record.atl === null) continue;
    points.push({
      date,
      timeMs: dateKeyToUtcMs(date),
      ctl: record.ctl,
      atl: record.atl,
      form:
        record.ctl !== null && record.atl !== null
          ? round1(record.ctl - record.atl)
          : null,
    });
  }

  return downsampleEvenly(points, MAX_PMC_POINTS);
}

export type PmcSummary = {
  date: DateKey;
  ctl: number | null;
  atl: number | null;
  form: number | null;
  rampRate: number | null;
};

/**
 * Latest fitness values up to today. Ramp rate comes from intervals.icu when
 * present; otherwise it falls back to the change in CTL over the last week.
 */
export function getLatestPmc(
  records: readonly WellnessDay[],
  today: DateKey,
): PmcSummary | null {
  const sorted = records
    .filter(
      (record) =>
        isValidDateKey(record.date) &&
        record.date <= today &&
        (record.ctl !== null ||
          record.atl !== null ||
          record.rampRate !== null),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  const latest = sorted[sorted.length - 1];
  if (!latest) return null;

  const form =
    latest.ctl !== null && latest.atl !== null
      ? round1(latest.ctl - latest.atl)
      : null;

  let rampRate = latest.rampRate;
  if (rampRate === null && latest.ctl !== null) {
    const target = addDays(latest.date, -7);
    for (let index = sorted.length - 2; index >= 0; index -= 1) {
      const earlier = sorted[index];
      if (!earlier || earlier.date > target) continue;
      if (earlier.ctl === null) continue;
      const days = diffDays(latest.date, earlier.date);
      if (days > 0) {
        rampRate = round1(((latest.ctl - earlier.ctl) * 7) / days);
      }
      break;
    }
  }

  return {
    date: latest.date,
    ctl: latest.ctl,
    atl: latest.atl,
    form,
    rampRate,
  };
}

export type FormTone = "fresh" | "neutral" | "working" | "overloaded";

export function describeForm(
  form: number | null,
): { label: string; tone: FormTone } | null {
  if (form === null) return null;
  if (form > 5) return { label: "Fresh", tone: "fresh" };
  if (form >= -10) return { label: "Neutral", tone: "neutral" };
  if (form >= -30) return { label: "Working", tone: "working" };
  return { label: "Overloaded", tone: "overloaded" };
}

export type RampTone = "building" | "steady" | "easing" | "fast";

export function describeRampRate(
  rampRate: number | null,
): { label: string; tone: RampTone } | null {
  if (rampRate === null) return null;
  if (rampRate > 8) return { label: "Rising fast", tone: "fast" };
  if (rampRate > 1) return { label: "Building", tone: "building" };
  if (rampRate >= -2) return { label: "Steady", tone: "steady" };
  return { label: "Easing", tone: "easing" };
}

/* -------------------------------------------------------------------------- */
/* Training volume                                                            */
/* -------------------------------------------------------------------------- */

export const VOLUME_METRICS = [
  "time",
  "distance",
  "load",
  "elevation",
] as const;
export type VolumeMetric = (typeof VOLUME_METRICS)[number];

export const VOLUME_GRANULARITIES = ["week", "month"] as const;
export type VolumeGranularity = (typeof VOLUME_GRANULARITIES)[number];

export const VOLUME_METRIC_OPTIONS: readonly {
  value: VolumeMetric;
  label: string;
}[] = [
  { value: "time", label: "Time" },
  { value: "distance", label: "Distance" },
  { value: "load", label: "Load" },
  { value: "elevation", label: "Elevation" },
];

export const VOLUME_GRANULARITY_OPTIONS: readonly {
  value: VolumeGranularity;
  label: string;
}[] = [
  { value: "week", label: "Weekly" },
  { value: "month", label: "Monthly" },
];

export type VolumeBucket = {
  key: DateKey;
  label: string;
  fullLabel: string;
  values: Record<SportGroupId, number>;
  total: number;
};

export type VolumeSeries = {
  buckets: VolumeBucket[];
  groups: SportGroupId[];
  total: number;
  maxValue: number;
  granularity: VolumeGranularity;
  /** True when a long weekly range was switched to monthly bars. */
  autoMonthly: boolean;
};

const MAX_WEEKLY_BUCKETS = 156;
const MAX_VOLUME_BUCKETS = 600;

function emptySportValues(): Record<SportGroupId, number> {
  return { run: 0, ride: 0, swim: 0, strength: 0, walk: 0, other: 0 };
}

function getVolumeValue(
  activity: ActivitySummary,
  metric: VolumeMetric,
): number {
  if (activity.limited) return 0;
  if (metric === "time") return activity.movingTimeSeconds ?? 0;
  if (metric === "distance") return activity.distanceMeters ?? 0;
  if (metric === "elevation") return activity.elevationGainMeters ?? 0;
  return activity.trainingLoad ?? 0;
}

/**
 * Bucket completed activities by week or month and stack them by sport group.
 * Limited Strava entries contribute nothing. For the all-time range, buckets
 * start at the earliest activity with data instead of year 2000.
 */
export function buildVolumeSeries(
  activities: readonly ActivitySummary[],
  range: DateRange,
  requestedGranularity: VolumeGranularity,
  weekStartsOn: 0 | 1,
  metric: VolumeMetric,
): VolumeSeries {
  const inRange: { activity: ActivitySummary; date: DateKey; value: number }[] =
    [];
  for (const activity of activities) {
    if (activity.limited) continue;
    const date = getActivityDateKey(activity);
    if (!date || date < range.from || date > range.to) continue;
    const value = getVolumeValue(activity, metric);
    if (value <= 0) continue;
    inRange.push({ activity, date, value });
  }

  const isAllRange = range.from <= MIN_DATE_KEY;
  let startDate = range.from;
  if (isAllRange) {
    let earliest: DateKey | null = null;
    for (const item of inRange) {
      if (earliest === null || item.date < earliest) earliest = item.date;
    }
    if (earliest === null) {
      return {
        buckets: [],
        groups: [],
        total: 0,
        maxValue: 0,
        granularity: requestedGranularity,
        autoMonthly: false,
      };
    }
    startDate = earliest;
  }

  let granularity = requestedGranularity;
  let autoMonthly = false;
  if (granularity === "week") {
    const firstWeek = startOfWeekKey(startDate, weekStartsOn);
    const lastWeek = startOfWeekKey(range.to, weekStartsOn);
    const weekCount = Math.floor(diffDays(lastWeek, firstWeek) / 7) + 1;
    if (weekCount > MAX_WEEKLY_BUCKETS) {
      granularity = "month";
      autoMonthly = true;
    }
  }

  const bucketKeys: DateKey[] = [];
  if (granularity === "week") {
    let cursor = startOfWeekKey(startDate, weekStartsOn);
    const last = startOfWeekKey(range.to, weekStartsOn);
    while (cursor <= last && bucketKeys.length < MAX_VOLUME_BUCKETS) {
      bucketKeys.push(cursor);
      cursor = addDays(cursor, 7);
    }
  } else {
    let cursor = startOfMonthKey(startDate);
    const last = startOfMonthKey(range.to);
    while (cursor <= last && bucketKeys.length < MAX_VOLUME_BUCKETS) {
      bucketKeys.push(cursor);
      cursor = addMonthsToKey(cursor, 1);
    }
  }

  const bucketMap = new Map<DateKey, VolumeBucket>();
  for (const key of bucketKeys) {
    bucketMap.set(key, {
      key,
      label:
        granularity === "week"
          ? formatDayMonth(key)
          : formatMonthShortYear(key),
      fullLabel:
        granularity === "week"
          ? `Week of ${formatDateRange(key, addDays(key, 6))}`
          : formatMonthYear(key),
      values: emptySportValues(),
      total: 0,
    });
  }

  for (const item of inRange) {
    const key =
      granularity === "week"
        ? startOfWeekKey(item.date, weekStartsOn)
        : startOfMonthKey(item.date);
    const bucket = bucketMap.get(key);
    if (!bucket) continue;
    const group = getSportGroup(item.activity.type);
    bucket.values[group] += item.value;
    bucket.total += item.value;
  }

  const buckets = bucketKeys
    .map((key) => bucketMap.get(key))
    .filter((bucket): bucket is VolumeBucket => bucket !== undefined);
  const groups = SPORT_GROUP_IDS.filter((group) =>
    buckets.some((bucket) => bucket.values[group] > 0),
  );
  let total = 0;
  let maxValue = 0;
  for (const bucket of buckets) {
    total += bucket.total;
    if (bucket.total > maxValue) maxValue = bucket.total;
  }

  return { buckets, groups, total, maxValue, granularity, autoMonthly };
}

export type VolumeChartRow = {
  key: DateKey;
  label: string;
  fullLabel: string;
  total: number;
} & Record<SportGroupId, number>;

export function toVolumeChartRows(
  buckets: readonly VolumeBucket[],
): VolumeChartRow[] {
  return buckets.map((bucket) => ({
    key: bucket.key,
    label: bucket.label,
    fullLabel: bucket.fullLabel,
    total: bucket.total,
    ...bucket.values,
  }));
}

const integerFormat = new Intl.NumberFormat("en-US");

export function formatVolumeValue(
  metric: VolumeMetric,
  value: number,
  unitSystem: UnitSystem,
): string {
  if (metric === "time") return formatDurationShort(value);
  if (metric === "distance") return formatDistanceShort(value, unitSystem);
  if (metric === "elevation") return formatElevation(value, unitSystem);
  return integerFormat.format(Math.round(value));
}

export function formatVolumeAxisTick(
  metric: VolumeMetric,
  value: number,
  unitSystem: UnitSystem,
): string {
  if (metric === "time") {
    const hours = value / 3_600;
    if (hours <= 0) return "0";
    if (hours >= 10) return `${Math.round(hours)}h`;
    if (hours >= 1) {
      return `${hours.toFixed(hours % 1 === 0 ? 0 : 1)}h`;
    }
    return `${hours.toFixed(1)}h`;
  }
  if (metric === "distance") {
    const converted =
      unitSystem === "imperial" ? value / 1_609.344 : value / 1_000;
    if (converted <= 0) return "0";
    if (converted >= 10) return String(Math.round(converted));
    return converted.toFixed(1).replace(/\.0$/, "");
  }
  if (metric === "elevation") {
    const converted =
      unitSystem === "imperial" ? value * 3.280_839_895 : value;
    if (converted <= 0) return "0";
    if (converted >= 10_000) return `${Math.round(converted / 1_000)}k`;
    if (converted >= 1_000) {
      return `${(converted / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
    }
    return String(Math.round(converted));
  }
  return integerFormat.format(Math.round(value));
}

/* -------------------------------------------------------------------------- */
/* Workload ratio                                                             */
/* -------------------------------------------------------------------------- */

export type WorkloadRatioPoint = {
  date: DateKey;
  timeMs: number;
  /** 7-day load divided by the 4-week weekly average load. */
  ratio: number | null;
  /** Training load from the 7 days ending on this date. */
  acuteLoad: number;
  /** 28-day training load divided by 4. */
  chronicWeeklyLoad: number | null;
};

/** Common acute:chronic workload target range. */
export const WORKLOAD_RATIO_TARGET = { min: 0.8, max: 1.3 } as const;

export function describeWorkloadRatio(
  ratio: number | null,
): { label: string; tone: "good" | "watch" | "neutral" } | null {
  if (ratio === null || !Number.isFinite(ratio)) return null;
  if (ratio > WORKLOAD_RATIO_TARGET.max) {
    return { label: "Above target", tone: "watch" };
  }
  if (ratio < WORKLOAD_RATIO_TARGET.min) {
    return { label: "Below target", tone: "neutral" };
  }
  return { label: "In target range", tone: "good" };
}

/**
 * Compare each day's 7-day training load with the 28-day weekly average.
 * Activities limited by Strava and sessions without load are skipped. The
 * caller should include about four weeks before the range start so the first
 * point already has a full 28-day window.
 */
export function buildWorkloadRatioSeries(
  activities: readonly ActivitySummary[],
  range: DateRange,
): WorkloadRatioPoint[] {
  const loadByDate = new Map<DateKey, number>();
  let earliest: DateKey | null = null;
  for (const activity of activities) {
    if (activity.limited) continue;
    const date = getActivityDateKey(activity);
    if (!date || date > range.to) continue;
    const load = activity.trainingLoad ?? 0;
    if (load <= 0) continue;
    loadByDate.set(date, (loadByDate.get(date) ?? 0) + load);
    if (earliest === null || date < earliest) earliest = date;
  }
  if (earliest === null) return [];

  const displayStart = range.from <= MIN_DATE_KEY ? earliest : range.from;
  if (displayStart > range.to) return [];

  // Daily loads from 27 days before the first visible day, with prefix sums
  // so each 7-day and 28-day window is exact.
  const dates: DateKey[] = [];
  const prefix: number[] = [0];
  for (
    let cursor = addDays(displayStart, -27);
    cursor <= range.to;
    cursor = addDays(cursor, 1)
  ) {
    dates.push(cursor);
    prefix.push((prefix[prefix.length - 1] ?? 0) + (loadByDate.get(cursor) ?? 0));
  }
  const windowSum = (endIndex: number, days: number): number =>
    (prefix[endIndex + 1] ?? 0) -
    (prefix[Math.max(0, endIndex + 1 - days)] ?? 0);

  const points: WorkloadRatioPoint[] = [];
  for (let index = 0; index < dates.length; index += 1) {
    const date = dates[index]!;
    if (date < displayStart) continue;
    const acute = windowSum(index, 7);
    const chronic = windowSum(index, 28);
    const chronicWeekly = chronic > 0 ? round1(chronic / 4) : null;
    points.push({
      date,
      timeMs: dateKeyToUtcMs(date),
      ratio:
        chronicWeekly !== null && chronicWeekly > 0
          ? Math.round((acute / chronicWeekly) * 100) / 100
          : null,
      acuteLoad: round1(Math.max(0, acute)),
      chronicWeeklyLoad: chronicWeekly,
    });
  }

  return downsampleEvenly(points, MAX_PMC_POINTS);
}

/* -------------------------------------------------------------------------- */
/* Zone distribution                                                          */
/* -------------------------------------------------------------------------- */

const ZONE_KIND_ORDER: readonly ActivityZoneKind[] = [
  "heartRate",
  "power",
  "pace",
];

type ZoneAccumulator = {
  totals: Map<number, number>;
  bounds: Map<number, { lower: number | null; upper: number | null }>;
  latestBasis?: "pace" | "gap";
  hasAny: boolean;
};

function createZoneAccumulator(): ZoneAccumulator {
  return {
    totals: new Map(),
    bounds: new Map(),
    hasAny: false,
  };
}

function addZoneSet(accumulator: ZoneAccumulator, set: ActivityZoneSet): void {
  accumulator.hasAny = true;
  if (set.kind === "pace" && set.basis) accumulator.latestBasis = set.basis;
  for (const bucket of set.buckets) {
    if (bucket.seconds > 0) {
      accumulator.totals.set(
        bucket.zone,
        (accumulator.totals.get(bucket.zone) ?? 0) + bucket.seconds,
      );
    }
    if (bucket.lower !== null || bucket.upper !== null) {
      accumulator.bounds.set(bucket.zone, {
        lower: bucket.lower,
        upper: bucket.upper,
      });
    }
  }
}

function toZoneSet(
  kind: ActivityZoneKind,
  accumulator: ZoneAccumulator,
  paceUnit?: ActivityZonePaceUnit,
): ActivityZoneSet | null {
  if (!accumulator.hasAny || accumulator.totals.size === 0) return null;
  const zoneNumbers = [...accumulator.totals.keys()].sort((a, b) => a - b);
  const maxZone = zoneNumbers[zoneNumbers.length - 1] ?? 0;
  if (maxZone <= 0) return null;

  const buckets: ActivityZoneBucket[] = [];
  for (let zone = 1; zone <= maxZone; zone += 1) {
    const rangeBounds = accumulator.bounds.get(zone);
    buckets.push({
      zone,
      seconds: accumulator.totals.get(zone) ?? 0,
      lower: rangeBounds?.lower ?? null,
      upper: rangeBounds?.upper ?? null,
    });
  }
  const totalSeconds = buckets.reduce(
    (sum, bucket) => sum + bucket.seconds,
    0,
  );
  if (totalSeconds <= 0) return null;

  return {
    kind,
    totalSeconds,
    buckets,
    ...(kind === "pace" && accumulator.latestBasis
      ? { basis: accumulator.latestBasis }
      : {}),
    ...(kind === "pace" && paceUnit ? { paceUnit } : {}),
  };
}

/**
 * Sum zone time across activities in a range. Zones are matched by zone
 * number; range labels and the pace basis come from the most recent activity
 * that has bounds for that zone. Swim pace zones stay separate from other
 * pace zones so each is formatted in its own units.
 */
export function aggregateZoneSets(
  activities: readonly ActivityZoneSummary[],
  range: DateRange,
): ActivityZoneSet[] {
  const filtered = activities
    .filter(
      (activity) =>
        activity.date !== null &&
        activity.date >= range.from &&
        activity.date <= range.to,
    )
    .sort(
      (a, b) =>
        (a.date ?? "").localeCompare(b.date ?? "") ||
        a.id.localeCompare(b.id),
    );

  const results: ActivityZoneSet[] = [];

  for (const kind of ZONE_KIND_ORDER) {
    if (kind === "pace") {
      const distance = createZoneAccumulator();
      const swim = createZoneAccumulator();
      for (const activity of filtered) {
        const isSwim = getSportGroup(activity.type) === "swim";
        for (const set of activity.zoneSets) {
          if (set.kind !== "pace") continue;
          addZoneSet(isSwim ? swim : distance, set);
        }
      }
      const distanceSet = toZoneSet("pace", distance, "distance");
      if (distanceSet) results.push(distanceSet);
      const swimSet = toZoneSet("pace", swim, "swim");
      if (swimSet) results.push(swimSet);
      continue;
    }

    const accumulator = createZoneAccumulator();
    for (const activity of filtered) {
      for (const set of activity.zoneSets) {
        if (set.kind !== kind) continue;
        addZoneSet(accumulator, set);
      }
    }
    const zoneSet = toZoneSet(kind, accumulator);
    if (zoneSet) results.push(zoneSet);
  }

  return results;
}
