import { buildDistanceAxis } from "@/lib/activity-analysis";
import { getSportGroup } from "@/lib/sports";
import {
  formatDuration,
  type UnitSystem,
} from "@/lib/units";
import type { ActivityStreams } from "@/lib/intervals/types";

/**
 * Pure helpers for the interactive activity overlay: align several workouts
 * on one shared x axis (elapsed time, distance, or percent of the total) and
 * interpolate each trace onto the same grid so charts can stack them.
 */

export type OverlayMetricId =
  | "heartrate"
  | "watts"
  | "speed"
  | "elevation"
  | "cadence";

export type OverlayXMode = "elapsed" | "distance" | "percent";

export type OverlayTraceSource = "library" | "activity" | "upload";

export type OverlayTrace = {
  id: string;
  label: string;
  source: OverlayTraceSource;
  sport: string | null;
  startedAt: string | null;
  durationSeconds: number | null;
  distanceMeters: number | null;
  averageHeartRate: number | null;
  averagePowerWatts: number | null;
  streams: ActivityStreams;
};

export const OVERLAY_MAX_TRACES = 4;

/** Line colors reused from the chart tokens so light and dark both contrast. */
export const OVERLAY_COLOR_VARS = [
  "--chart-power",
  "--chart-pace",
  "--chart-elevation",
  "--chart-hr",
  "--chart-temp",
  "--chart-cadence",
] as const;

export function overlayColorVar(index: number): string {
  return `var(${OVERLAY_COLOR_VARS[index % OVERLAY_COLOR_VARS.length]!})`;
}

export const OVERLAY_METRICS: readonly {
  id: OverlayMetricId;
  label: string;
}[] = [
  { id: "heartrate", label: "Heart rate" },
  { id: "watts", label: "Power" },
  { id: "speed", label: "Pace / speed" },
  { id: "elevation", label: "Elevation" },
  { id: "cadence", label: "Cadence" },
];

export const OVERLAY_X_MODES: readonly {
  id: OverlayXMode;
  label: string;
}[] = [
  { id: "elapsed", label: "Time" },
  { id: "distance", label: "Distance" },
  { id: "percent", label: "Percent" },
];

const METERS_PER_MILE = 1_609.344;
const FEET_PER_METER = 3.280_839_895;

function finiteOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function metricSeries(
  streams: ActivityStreams,
  metric: OverlayMetricId,
): (number | null)[] {
  switch (metric) {
    case "heartrate":
      return streams.heartrate;
    case "watts":
      return streams.watts;
    case "speed":
      return streams.speed;
    case "elevation":
      return streams.altitude;
    case "cadence":
      return streams.cadence;
  }
}

/** True when at least one trace has usable distance for a distance overlay. */
export function overlaySupportsDistance(traces: readonly OverlayTrace[]): boolean {
  return traces.some((trace) => buildDistanceAxis(trace.streams) !== null);
}

export type InterpolatedSeries = {
  xs: number[];
  ys: number[];
};

/**
 * Linear interpolation on a strictly increasing x series. Returns null when
 * target is outside the series range.
 */
export function interpolateAt(
  xs: readonly number[],
  ys: readonly number[],
  target: number,
): number | null {
  const count = Math.min(xs.length, ys.length);
  if (count === 0) return null;
  if (target < (xs[0] ?? 0) || target > (xs[count - 1] ?? 0)) return null;
  let low = 0;
  let high = count - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((xs[middle] ?? 0) < target) low = middle + 1;
    else high = middle;
  }
  const nextIndex = low;
  if ((xs[nextIndex] ?? 0) === target) return ys[nextIndex] ?? null;
  if (nextIndex === 0) return null;
  const previousX = xs[nextIndex - 1] ?? 0;
  const nextX = xs[nextIndex] ?? 0;
  const previousY = ys[nextIndex - 1] ?? 0;
  const nextY = ys[nextIndex] ?? 0;
  const span = nextX - previousX;
  if (!(span > 0)) return nextY;
  const fraction = (target - previousX) / span;
  return previousY + (nextY - previousY) * fraction;
}

/** Resample a numeric point series onto a uniform grid of `count` x values. */
export function resampleSeries(
  points: readonly { x: number; y: number }[],
  minX: number,
  maxX: number,
  count: number,
): { xs: number[]; ys: (number | null)[] } {
  const xs: number[] = [];
  const ys: (number | null)[] = [];
  const steps = Math.max(2, Math.floor(count));
  for (let index = 0; index < steps; index += 1) {
    const x = minX + ((maxX - minX) * index) / (steps - 1);
    xs.push(x);
    let match: number | null = null;
    for (const point of points) {
      if (point.x === x) {
        match = point.y;
        break;
      }
    }
    if (match !== null) {
      ys.push(match);
      continue;
    }
    let previous: { x: number; y: number } | null = null;
    let found: number | null = null;
    for (const point of points) {
      if (point.x === x) {
        found = point.y;
        break;
      }
      if (point.x > x) {
        if (previous) {
          const span = point.x - previous.x;
          const fraction = span > 0 ? (x - previous.x) / span : 0;
          found = previous.y + (point.y - previous.y) * fraction;
        }
        break;
      }
      previous = point;
    }
    ys.push(found);
  }
  return { xs, ys };
}

function traceXAxis(
  streams: ActivityStreams,
  xMode: OverlayXMode,
  unitSystem: UnitSystem,
): number[] | null {
  const count = streams.time.length;
  if (xMode === "elapsed") return streams.time.slice(0, count);
  const distance = buildDistanceAxis(streams);
  if (xMode === "percent") {
    const totalDistance = distance ? (distance[distance.length - 1] ?? 0) : 0;
    if (distance && totalDistance > 0) {
      return distance.map((value) => (value / totalDistance) * 100);
    }
    const totalTime = streams.time[count - 1] ?? 0;
    if (!(totalTime > 0)) return null;
    return streams.time.map((value) => (value / totalTime) * 100);
  }
  if (!distance || distance.length !== count) return null;
  const factor = unitSystem === "imperial" ? 1 / METERS_PER_MILE : 1 / 1_000;
  return distance.map((value) => value * factor);
}

function usesPace(
  traces: readonly OverlayTrace[],
  metric: OverlayMetricId,
): boolean {
  if (metric !== "speed" || traces.length === 0) return false;
  return traces.every((trace) => {
    const group = getSportGroup(trace.sport);
    return group === "run" || group === "walk";
  });
}

type YConfig = {
  unit: string;
  reversed: boolean;
  convert: (value: number) => number | null;
  format: (value: number) => string;
};

function formatPaceSeconds(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${minutes}:${String(secs).padStart(2, "0")}`;
}

function yConfig(
  metric: OverlayMetricId,
  unitSystem: UnitSystem,
  pace: boolean,
): YConfig {
  switch (metric) {
    case "heartrate":
      return {
        unit: "bpm",
        reversed: false,
        convert: (value) => value,
        format: (value) => `${Math.round(value)} bpm`,
      };
    case "watts":
      return {
        unit: "W",
        reversed: false,
        convert: (value) => value,
        format: (value) => `${Math.round(value)} W`,
      };
    case "elevation": {
      const factor = unitSystem === "imperial" ? FEET_PER_METER : 1;
      const unit = unitSystem === "imperial" ? "ft" : "m";
      return {
        unit,
        reversed: false,
        convert: (value) => value * factor,
        format: (value) => `${Math.round(value)} ${unit}`,
      };
    }
    case "cadence":
      return {
        unit: "rpm",
        reversed: false,
        convert: (value) => value,
        format: (value) => `${Math.round(value)} rpm`,
      };
    case "speed": {
      if (pace) {
        const perMile = unitSystem === "imperial";
        const factor = perMile ? METERS_PER_MILE / 1_000 : 1;
        const unit = perMile ? "min/mi" : "min/km";
        return {
          unit,
          reversed: true,
          convert: (value) => (value > 0 ? (1_000 / value) * factor : null),
          format: (value) => `${formatPaceSeconds(value)} /${perMile ? "mi" : "km"}`,
        };
      }
      const factor = unitSystem === "imperial" ? 1 / 1.609_344 : 1;
      const unit = unitSystem === "imperial" ? "mph" : "km/h";
      return {
        unit,
        reversed: false,
        convert: (value) => value * 3.6 * factor,
        format: (value) => `${value.toFixed(1)} ${unit}`,
      };
    }
  }
}

function buildTraceSeries(
  trace: OverlayTrace,
  metric: OverlayMetricId,
  xMode: OverlayXMode,
  unitSystem: UnitSystem,
  config: YConfig,
): InterpolatedSeries {
  const streams = trace.streams;
  const xAxis = traceXAxis(streams, xMode, unitSystem);
  if (!xAxis) return { xs: [], ys: [] };
  const rawValues = metricSeries(streams, metric);
  const count = Math.min(xAxis.length, rawValues.length);
  const xs: number[] = [];
  const ys: number[] = [];
  for (let index = 0; index < count; index += 1) {
    const x = finiteOrNull(xAxis[index]);
    const raw = finiteOrNull(rawValues[index]);
    if (x === null || raw === null) continue;
    const y = config.convert(raw);
    if (y === null || !Number.isFinite(y)) continue;
    const lastX = xs[xs.length - 1];
    // Keep x strictly increasing so interpolation is stable.
    if (lastX !== undefined && x <= lastX) continue;
    xs.push(x);
    ys.push(y);
  }
  return { xs, ys };
}

export type OverlayChartModel = {
  rows: Array<Record<string, number | null>>;
  series: Array<{ id: string; label: string; color: string }>;
  xUnit: string;
  yUnit: string;
  reversed: boolean;
  pace: boolean;
  formatX: (value: number) => string;
  formatY: (value: number) => string;
  hasData: boolean;
};

/** Build aligned rows for a Recharts line chart from several traces. */
export function buildOverlayChart(input: {
  traces: readonly OverlayTrace[];
  metric: OverlayMetricId;
  xMode: OverlayXMode;
  unitSystem: UnitSystem;
  points?: number;
}): OverlayChartModel {
  const { traces, metric, unitSystem } = input;
  const pace = usesPace(traces, metric);
  const config = yConfig(metric, unitSystem, pace);
  const xMode: OverlayXMode =
    input.xMode === "distance" && !overlaySupportsDistance(traces)
      ? "elapsed"
      : input.xMode;
  const gridCount = Math.max(40, Math.min(320, Math.floor(input.points ?? 220)));

  const series: OverlayChartModel["series"] = [];
  const perTrace: Array<{
    id: string;
    data: InterpolatedSeries;
  }> = [];
  let maxX = 0;

  traces.forEach((trace, index) => {
    const data = buildTraceSeries(trace, metric, xMode, unitSystem, config);
    if (data.xs.length < 2) return;
    series.push({
      id: trace.id,
      label: trace.label,
      color: overlayColorVar(index),
    });
    perTrace.push({ id: trace.id, data });
    maxX = Math.max(maxX, data.xs[data.xs.length - 1] ?? 0);
  });

  let formatX: (value: number) => string;
  let xUnit: string;
  if (xMode === "elapsed") {
    formatX = (value) => formatDuration(Math.max(0, Math.round(value)));
    xUnit = "time";
  } else if (xMode === "percent") {
    formatX = (value) => `${Math.round(value)}%`;
    xUnit = "percent of total";
  } else {
    const imperial = unitSystem === "imperial";
    formatX = (value) => `${value.toFixed(1)} ${imperial ? "mi" : "km"}`;
    xUnit = imperial ? "mi" : "km";
  }

  if (perTrace.length === 0) {
    return {
      rows: [],
      series,
      xUnit,
      yUnit: config.unit,
      reversed: config.reversed,
      pace,
      formatX,
      formatY: config.format,
      hasData: false,
    };
  }

  const upperX = xMode === "percent" ? 100 : maxX;
  const rows: Array<Record<string, number | null>> = [];
  for (let step = 0; step < gridCount; step += 1) {
    const x = (upperX * step) / (gridCount - 1);
    const row: Record<string, number | null> = {
      x: roundTo(x, xMode === "elapsed" ? 1 : 3),
    };
    for (const entry of perTrace) {
      const value = interpolateAt(entry.data.xs, entry.data.ys, x);
      row[entry.id] = value === null ? null : roundTo(value, 2);
    }
    rows.push(row);
  }

  const hasData = rows.some((row) =>
    series.some((item) => typeof row[item.id] === "number"),
  );

  return {
    rows,
    series,
    xUnit,
    yUnit: config.unit,
    reversed: config.reversed,
    pace,
    formatX,
    formatY: config.format,
    hasData,
  };
}
