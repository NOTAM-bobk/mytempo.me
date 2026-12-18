import { formatDateRange } from "@/lib/calendar-format";
import {
  addDays,
  MIN_DATE_KEY,
  type DateKey,
} from "@/lib/date-keys";
import type {
  AthleteCurve,
  CurveKind,
  CurvePoint,
  SportZoneGroup,
  TrainingZone,
} from "@/lib/intervals/types";
import { getSportGroup } from "@/lib/sports";
import {
  formatDistanceShort,
  formatDuration,
  formatPace,
  formatSwimPace,
  METERS_PER_KM,
  METERS_PER_MILE,
  type UnitSystem,
} from "@/lib/units";

/* -------------------------------------------------------------------------- */
/* Curve periods                                                              */
/* -------------------------------------------------------------------------- */

export const CURVE_RANGE_IDS = ["42d", "90d", "6m", "1y", "all"] as const;
export type CurveRangeId = (typeof CURVE_RANGE_IDS)[number];

export const CURVE_RANGE_OPTIONS: readonly {
  value: CurveRangeId;
  label: string;
}[] = [
  { value: "42d", label: "42d" },
  { value: "90d", label: "90d" },
  { value: "6m", label: "6 mo" },
  { value: "1y", label: "1 yr" },
  { value: "all", label: "All" },
];

export const RACE_RANGE_IDS = ["42d", "90d", "6m", "1y"] as const;
export type RaceRangeId = (typeof RACE_RANGE_IDS)[number];

export const RACE_RANGE_OPTIONS: readonly {
  value: RaceRangeId;
  label: string;
}[] = [
  { value: "42d", label: "42d" },
  { value: "90d", label: "90d" },
  { value: "6m", label: "6 mo" },
  { value: "1y", label: "1 yr" },
];

const CURVE_RANGE_DAYS: Record<Exclude<CurveRangeId, "all">, number> = {
  "42d": 42,
  "90d": 90,
  "6m": 180,
  "1y": 365,
};

const CURVE_RANGE_LABELS: Record<CurveRangeId, string> = {
  "42d": "Last 42 days",
  "90d": "Last 90 days",
  "6m": "Last 6 months",
  "1y": "Last year",
  all: "All time",
};

const PREVIOUS_RANGE_LABELS: Record<Exclude<CurveRangeId, "all">, string> = {
  "42d": "Previous 42 days",
  "90d": "Previous 90 days",
  "6m": "Previous 6 months",
  "1y": "Previous year",
};

export type CurvePeriod = {
  /** Curve spec sent to intervals.icu and used to match the response. */
  spec: string;
  label: string;
  from: DateKey | null;
  to: DateKey | null;
};

function clampMinDate(key: DateKey): DateKey {
  return key < MIN_DATE_KEY ? MIN_DATE_KEY : key;
}

/** Inclusive date range for a curve preset, or all time. */
export function getCurvePeriod(
  rangeId: CurveRangeId,
  today: DateKey,
): CurvePeriod {
  if (rangeId === "all") {
    return {
      spec: "all",
      label: CURVE_RANGE_LABELS.all,
      from: null,
      to: null,
    };
  }
  const days = CURVE_RANGE_DAYS[rangeId];
  const from = clampMinDate(addDays(today, -(days - 1)));
  const to = today;
  const spec = `r.${from}.${to}`;
  return {
    spec,
    label: CURVE_RANGE_LABELS[rangeId],
    from,
    to,
  };
}

/** Equal-length period directly before the selected range. Null for all time. */
export function getPreviousCurvePeriod(
  rangeId: CurveRangeId,
  today: DateKey,
): CurvePeriod | null {
  if (rangeId === "all") return null;
  const days = CURVE_RANGE_DAYS[rangeId];
  const current = getCurvePeriod(rangeId, today);
  if (!current.from) return null;
  const to = addDays(current.from, -1);
  if (to < MIN_DATE_KEY) return null;
  const from = clampMinDate(addDays(to, -(days - 1)));
  const spec = `r.${from}.${to}`;
  return {
    spec,
    label: PREVIOUS_RANGE_LABELS[rangeId],
    from,
    to,
  };
}

export function formatCurvePeriodRange(period: CurvePeriod): string {
  if (!period.from || !period.to) return "All recorded activities";
  return formatDateRange(period.from, period.to);
}

export function findCurve(
  curves: readonly AthleteCurve[] | undefined,
  spec: string,
): AthleteCurve | null {
  if (!curves) return null;
  return curves.find((curve) => curve.id === spec) ?? null;
}

/* -------------------------------------------------------------------------- */
/* Curve chart data                                                           */
/* -------------------------------------------------------------------------- */

export type CurveChartPoint = {
  /** Seconds for power curves; display distance (km or mi) for pace curves. */
  x: number;
  /** Watts for power curves; pace in seconds per display unit for pace curves. */
  primary: number | null;
  comparison: number | null;
  /** Best time in seconds for pace curves; null for power curves. */
  primarySeconds: number | null;
  comparisonSeconds: number | null;
};

type MergedCurveRow = {
  x: number;
  primary: number | null;
  comparison: number | null;
};

function mergeCurvePoints(
  primary: AthleteCurve | null,
  comparison: AthleteCurve | null,
): MergedCurveRow[] {
  const rows = new Map<number, MergedCurveRow>();
  for (const point of primary?.points ?? []) {
    rows.set(point.x, { x: point.x, primary: point.y, comparison: null });
  }
  for (const point of comparison?.points ?? []) {
    const existing = rows.get(point.x);
    if (existing) existing.comparison = point.y;
    else rows.set(point.x, { x: point.x, primary: null, comparison: point.y });
  }
  return [...rows.values()].sort((a, b) => a.x - b.x);
}

function downsampleRows(
  rows: readonly MergedCurveRow[],
  maxPoints: number,
): MergedCurveRow[] {
  if (rows.length <= maxPoints) return [...rows];
  const result: MergedCurveRow[] = [];
  const last = rows.length - 1;
  for (let index = 0; index < maxPoints; index += 1) {
    const sourceIndex = Math.round((index * last) / (maxPoints - 1));
    const row = rows[sourceIndex];
    if (row && result[result.length - 1] !== row) result.push(row);
  }
  return result;
}

const MAX_CURVE_CHART_POINTS = 240;

/**
 * Merge one or two curves into chart rows. Power curves keep seconds and
 * watts. Pace curves convert distance to the selected unit and best time to
 * pace per unit, so faster paces sit lower on a reversed axis.
 */
export function buildCurveChartData(
  primary: AthleteCurve | null,
  comparison: AthleteCurve | null,
  kind: CurveKind,
  unitSystem: UnitSystem,
): CurveChartPoint[] {
  const rows = downsampleRows(
    mergeCurvePoints(primary, comparison),
    MAX_CURVE_CHART_POINTS,
  );
  if (kind === "power") {
    return rows.map((row) => ({
      x: row.x,
      primary: row.primary,
      comparison: row.comparison,
      primarySeconds: null,
      comparisonSeconds: null,
    }));
  }

  const unitMeters = unitSystem === "imperial" ? METERS_PER_MILE : METERS_PER_KM;
  return rows.map((row) => {
    const displayDistance = row.x / unitMeters;
    return {
      x: displayDistance,
      primary:
        row.primary !== null && displayDistance > 0
          ? row.primary / displayDistance
          : null,
      comparison:
        row.comparison !== null && displayDistance > 0
          ? row.comparison / displayDistance
          : null,
      primarySeconds: row.primary,
      comparisonSeconds: row.comparison,
    };
  });
}

export function formatPowerDuration(seconds: number): string {
  if (seconds < 60) return `${Math.round(seconds)} sec`;
  if (seconds < 3600) {
    const minutes = seconds / 60;
    return `${Number.isInteger(minutes) ? minutes : minutes.toFixed(1)} min`;
  }
  const hours = seconds / 3600;
  return `${Number.isInteger(hours) ? hours : hours.toFixed(1)} hr`;
}

export function formatPowerDurationTick(seconds: number): string {
  if (seconds < 60) return `${Math.round(seconds)}s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}m`;
  const hours = seconds / 3600;
  return `${Number.isInteger(hours) ? hours : hours.toFixed(1)}h`;
}

export function formatPaceTick(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${minutes}:${String(secs).padStart(2, "0")}`;
}

export function formatPacePerUnit(
  secondsPerUnit: number,
  unitSystem: UnitSystem,
): string {
  return `${formatPaceTick(secondsPerUnit)} /${unitSystem === "imperial" ? "mi" : "km"}`;
}

export function formatCurveDistance(
  meters: number,
  unitSystem: UnitSystem,
): string {
  return formatDistanceShort(meters, unitSystem);
}

export type CurveBenchmark = {
  id: string;
  label: string;
  /** Native x: seconds for power, metres for pace. */
  x: number;
  /** Native y: watts for power, seconds for pace. */
  value: number;
  comparisonValue: number | null;
  /** Positive means the main period is better. */
  deltaPercent: number | null;
};

const POWER_BENCHMARKS: readonly { id: string; label: string; seconds: number }[] =
  [
    { id: "5s", label: "5 sec", seconds: 5 },
    { id: "1m", label: "1 min", seconds: 60 },
    { id: "5m", label: "5 min", seconds: 300 },
    { id: "20m", label: "20 min", seconds: 1200 },
    { id: "1h", label: "1 hr", seconds: 3600 },
  ];

const PACE_BENCHMARKS: readonly { id: string; label: string; meters: number }[] =
  [
    { id: "1k", label: "1 km", meters: 1000 },
    { id: "5k", label: "5 km", meters: 5000 },
    { id: "10k", label: "10 km", meters: 10000 },
    { id: "half", label: "Half marathon", meters: 21097.5 },
  ];

function nearestCurvePoint(
  curve: AthleteCurve | null,
  target: number,
  toleranceRatio: number,
): CurvePoint | null {
  if (!curve) return null;
  const tolerance = Math.max(target * toleranceRatio, 1);
  let best: CurvePoint | null = null;
  let bestDiff = Infinity;
  for (const point of curve.points) {
    const diff = Math.abs(point.x - target);
    if (diff <= tolerance && diff < bestDiff) {
      best = point;
      bestDiff = diff;
    }
  }
  return best;
}

/**
 * Pick standard-duration (power) or standard-distance (pace) points from the
 * main curve and compare them with the comparison curve when present.
 */
export function getCurveBenchmarks(
  primary: AthleteCurve | null,
  comparison: AthleteCurve | null,
  kind: CurveKind,
): CurveBenchmark[] {
  if (!primary) return [];
  const results: CurveBenchmark[] = [];

  if (kind === "power") {
    for (const benchmark of POWER_BENCHMARKS) {
      const point = nearestCurvePoint(primary, benchmark.seconds, 0.02);
      if (!point) continue;
      const other = nearestCurvePoint(comparison, benchmark.seconds, 0.02);
      results.push({
        id: benchmark.id,
        label: benchmark.label,
        x: point.x,
        value: point.y,
        comparisonValue: other?.y ?? null,
        deltaPercent:
          other && other.y > 0
            ? ((point.y - other.y) / other.y) * 100
            : null,
      });
    }
    return results;
  }

  for (const benchmark of PACE_BENCHMARKS) {
    const point = nearestCurvePoint(primary, benchmark.meters, 0.015);
    if (!point) continue;
    const other = nearestCurvePoint(comparison, benchmark.meters, 0.015);
    results.push({
      id: benchmark.id,
      label: benchmark.label,
      x: point.x,
      value: point.y,
      comparisonValue: other?.y ?? null,
      deltaPercent:
        other && other.y > 0
          ? ((other.y - point.y) / other.y) * 100
          : null,
    });
  }
  return results;
}

export function formatDeltaPercent(value: number | null): string | null {
  if (value === null || !Number.isFinite(value)) return null;
  const rounded = Math.round(value * 10) / 10;
  if (rounded === 0) return "0%";
  return `${rounded > 0 ? "+" : ""}${rounded.toFixed(1)}%`;
}

export function summarizeCurveChart(
  kind: CurveKind,
  primary: AthleteCurve | null,
  comparison: AthleteCurve | null,
  unitSystem: UnitSystem,
): string {
  const parts: string[] = [];
  const describe = (curve: AthleteCurve, label: string) => {
    const first = curve.points[0];
    const last = curve.points[curve.points.length - 1];
    if (!first || !last) return;
    if (kind === "power") {
      parts.push(
        `${label} power curve with ${curve.points.length} points from ${formatPowerDuration(
          first.x,
        )} to ${formatPowerDuration(last.x)}.`,
      );
    } else {
      parts.push(
        `${label} pace curve with ${curve.points.length} points from ${formatCurveDistance(
          first.x,
          unitSystem,
        )} to ${formatCurveDistance(last.x, unitSystem)}.`,
      );
    }
  };

  if (primary) describe(primary, "Main");
  if (comparison) describe(comparison, "Comparison");
  if (parts.length === 0) return "No curve data in this period.";

  const benchmarks = getCurveBenchmarks(primary, comparison, kind);
  const key = benchmarks.find((item) =>
    kind === "power" ? item.id === "20m" : item.id === "5k",
  );
  if (key) {
    if (kind === "power") {
      parts.push(`20 min power ${Math.round(key.value)} W.`);
    } else {
      parts.push(`Best 5 km time ${formatDuration(Math.round(key.value))}.`);
    }
    const delta = formatDeltaPercent(key.deltaPercent);
    if (delta) parts.push(`Change versus comparison ${delta}.`);
  }
  return parts.join(" ");
}

/* -------------------------------------------------------------------------- */
/* Zones viewer                                                               */
/* -------------------------------------------------------------------------- */

export type ZoneDisplayRow = {
  zone: number;
  name: string;
  range: string;
  hint: string | null;
};

export function getZoneColorClass(zone: number): string {
  const index = ((Math.max(1, Math.round(zone)) - 1) % 7) + 1;
  return `zone-bg-${index}`;
}

function formatPercentValue(value: number): string {
  return Number.isInteger(value)
    ? String(value)
    : value.toFixed(1).replace(/\.0$/, "");
}

function formatBpmRange(zone: TrainingZone): string {
  if (zone.lower !== null && zone.upper !== null) {
    return `${Math.round(zone.lower)}–${Math.round(zone.upper)} bpm`;
  }
  if (zone.upper !== null) return `≤ ${Math.round(zone.upper)} bpm`;
  if (zone.lower !== null) return `≥ ${Math.round(zone.lower)} bpm`;
  return "—";
}

function formatPercentBand(
  lower: number | null,
  upper: number | null,
  suffix: string,
): string {
  if (lower !== null && upper !== null) {
    return `${formatPercentValue(lower)}–${formatPercentValue(upper)}${suffix}`;
  }
  if (upper !== null) return `< ${formatPercentValue(upper)}${suffix}`;
  if (lower !== null) return `> ${formatPercentValue(lower)}${suffix}`;
  return "—";
}

function formatPacePercentBand(
  lower: number | null,
  upper: number | null,
): string {
  if (lower !== null && upper !== null) {
    return `${formatPercentValue(lower)}–${formatPercentValue(upper)}% of threshold speed`;
  }
  if (upper !== null) {
    return `Up to ${formatPercentValue(upper)}% of threshold speed`;
  }
  if (lower !== null) {
    return `Over ${formatPercentValue(lower)}% of threshold speed`;
  }
  return "—";
}

export function formatHeartRateZoneRows(
  group: SportZoneGroup,
): ZoneDisplayRow[] {
  return group.heartRateZones.map((zone) => ({
    zone: zone.zone,
    name: zone.name ?? `Zone ${zone.zone}`,
    range: formatBpmRange(zone),
    hint: null,
  }));
}

export function formatPowerZoneRows(group: SportZoneGroup): ZoneDisplayRow[] {
  const ftp = group.ftpWatts;
  return group.powerZones.map((zone) => {
    const percentBand = formatPercentBand(zone.lower, zone.upper, "% FTP");
    if (ftp === null) {
      return {
        zone: zone.zone,
        name: zone.name ?? `Zone ${zone.zone}`,
        range: percentBand,
        hint: null,
      };
    }
    const lowerWatts =
      zone.lower !== null ? Math.round((ftp * zone.lower) / 100) : null;
    const upperWatts =
      zone.upper !== null ? Math.round((ftp * zone.upper) / 100) : null;
    let range = "—";
    if (lowerWatts !== null && upperWatts !== null) {
      range = `${lowerWatts}–${upperWatts} W`;
    } else if (upperWatts !== null) {
      range = `< ${upperWatts} W`;
    } else if (lowerWatts !== null) {
      range = `> ${lowerWatts} W`;
    }
    return {
      zone: zone.zone,
      name: zone.name ?? `Zone ${zone.zone}`,
      range,
      hint: percentBand,
    };
  });
}

function isSwimGroup(group: SportZoneGroup): boolean {
  return group.types.some((type) => getSportGroup(type) === "swim");
}

function paceParts(
  speedMps: number,
  swim: boolean,
  unitSystem: UnitSystem,
): { text: string; unit: string } | null {
  if (!Number.isFinite(speedMps) || speedMps <= 0) return null;
  const label = swim
    ? formatSwimPace(100 / speedMps, unitSystem)
    : formatPace(1000 / speedMps, unitSystem);
  if (label === "—") return null;
  const [text, unit] = label.split(" ");
  if (!text || !unit) return null;
  return { text, unit };
}

export function formatThresholdPace(
  group: SportZoneGroup,
  unitSystem: UnitSystem,
): string | null {
  if (group.thresholdPaceMps === null) return null;
  const parts = paceParts(
    group.thresholdPaceMps,
    isSwimGroup(group),
    unitSystem,
  );
  return parts ? `${parts.text} ${parts.unit}` : null;
}

export function formatPaceZoneRows(
  group: SportZoneGroup,
  unitSystem: UnitSystem,
): ZoneDisplayRow[] {
  const threshold = group.thresholdPaceMps;
  const swim = isSwimGroup(group);
  return group.paceZones.map((zone) => {
    const percentBand = formatPacePercentBand(zone.lower, zone.upper);
    if (threshold === null) {
      return {
        zone: zone.zone,
        name: zone.name ?? `Zone ${zone.zone}`,
        range: percentBand,
        hint: null,
      };
    }

    const lowerSpeed =
      zone.lower !== null ? (threshold * zone.lower) / 100 : null;
    const upperSpeed =
      zone.upper !== null ? (threshold * zone.upper) / 100 : null;
    const lowerParts =
      lowerSpeed !== null ? paceParts(lowerSpeed, swim, unitSystem) : null;
    const upperParts =
      upperSpeed !== null ? paceParts(upperSpeed, swim, unitSystem) : null;

    let range = "—";
    if (lowerParts && upperParts) {
      range = `${lowerParts.text}–${upperParts.text} ${upperParts.unit}`;
    } else if (upperParts) {
      range = `Slower than ${upperParts.text} ${upperParts.unit}`;
    } else if (lowerParts) {
      range = `Faster than ${lowerParts.text} ${lowerParts.unit}`;
    }
    return {
      zone: zone.zone,
      name: zone.name ?? `Zone ${zone.zone}`,
      range,
      hint: percentBand,
    };
  });
}

/* -------------------------------------------------------------------------- */
/* Race time predictor                                                        */
/* -------------------------------------------------------------------------- */

export const RIEGEL_EXPONENT = 1.06;

export const RACE_TARGETS = [
  { id: "5k", label: "5K", meters: 5000 },
  { id: "10k", label: "10K", meters: 10000 },
  { id: "half", label: "Half marathon", meters: 21097.5 },
  { id: "marathon", label: "Marathon", meters: 42195 },
] as const;

export type RaceTargetId = (typeof RACE_TARGETS)[number]["id"];

export const EFFORT_ANCHORS = [
  { id: "1k", label: "1 km", meters: 1000 },
  { id: "1mi", label: "1 mile", meters: 1609.344 },
  { id: "5k", label: "5K", meters: 5000 },
  { id: "10k", label: "10K", meters: 10000 },
  { id: "15k", label: "15 km", meters: 15000 },
  { id: "10mi", label: "10 mile", meters: 16093.44 },
  { id: "half", label: "Half marathon", meters: 21097.5 },
] as const;

export type RecentEffort = {
  id: string;
  label: string;
  distanceMeters: number;
  timeSeconds: number;
  paceSecondsPerKm: number;
};

/**
 * Read standard-distance best efforts from a pace curve. Each anchor uses the
 * nearest grid point within 1.5% of the standard distance, and the actual
 * distance is kept so the Riegel calculation stays consistent.
 */
export function extractRecentEfforts(
  curve: AthleteCurve | null,
): RecentEffort[] {
  if (!curve) return [];
  const efforts: RecentEffort[] = [];
  for (const anchor of EFFORT_ANCHORS) {
    const point = nearestCurvePoint(curve, anchor.meters, 0.015);
    if (!point) continue;
    efforts.push({
      id: anchor.id,
      label: anchor.label,
      distanceMeters: point.x,
      timeSeconds: point.y,
      paceSecondsPerKm: point.y / (point.x / 1000),
    });
  }
  return efforts;
}

const PREFERRED_ANCHOR_IDS = [
  "5k",
  "10k",
  "half",
  "1mi",
  "1k",
  "15k",
  "10mi",
] as const;

export function pickDefaultEffort(
  efforts: readonly RecentEffort[],
): RecentEffort | null {
  for (const id of PREFERRED_ANCHOR_IDS) {
    const match = efforts.find((effort) => effort.id === id);
    if (match) return match;
  }
  return efforts[0] ?? null;
}

/** Riegel race-time equivalence: T2 = T1 × (D2 / D1) ^ 1.06. */
export function riegelTime(
  anchorTimeSeconds: number,
  anchorMeters: number,
  targetMeters: number,
): number {
  if (anchorTimeSeconds <= 0 || anchorMeters <= 0 || targetMeters <= 0) {
    return 0;
  }
  return anchorTimeSeconds * Math.pow(targetMeters / anchorMeters, RIEGEL_EXPONENT);
}

export type RacePrediction = {
  id: RaceTargetId;
  label: string;
  distanceMeters: number;
  timeSeconds: number;
  paceSecondsPerKm: number;
  /** True when the target matches the anchor distance, so no projection is used. */
  isAnchor: boolean;
};

export function predictRaceTimes(
  anchor: RecentEffort | null,
): RacePrediction[] {
  if (!anchor) return [];
  return RACE_TARGETS.map((target) => {
    const isAnchor =
      Math.abs(anchor.distanceMeters - target.meters) <=
      Math.max(1, target.meters * 0.005);
    const timeSeconds = isAnchor
      ? anchor.timeSeconds
      : riegelTime(anchor.timeSeconds, anchor.distanceMeters, target.meters);
    return {
      id: target.id,
      label: target.label,
      distanceMeters: target.meters,
      timeSeconds,
      paceSecondsPerKm: timeSeconds / (target.meters / 1000),
      isAnchor,
    };
  });
}

export function formatRaceTime(seconds: number): string {
  return formatDuration(Math.round(seconds));
}

export function formatEffortPace(
  effort: RecentEffort,
  unitSystem: UnitSystem,
): string {
  return formatPace(effort.paceSecondsPerKm, unitSystem);
}
