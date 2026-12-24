/**
 * Power and pace curve math. The site computes best efforts from activity
 * streams so Garmin-only athletes get curves without intervals.icu.
 *
 * A power curve point is { x: seconds, y: best mean watts }.
 * A pace curve point is { x: metres, y: best time in seconds for that distance }.
 * Both approximate the curves intervals.icu builds from the same streams.
 */
import type {
  AthleteCurve,
  CurveKind,
  CurvePoint,
} from "@/lib/intervals/types";

/** Durations sampled for power curves, in seconds. */
export const POWER_CURVE_SECONDS: readonly number[] = [
  1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 30, 45, 60, 90, 120, 180, 240, 300, 420,
  600, 720, 900, 1200, 1800, 2400, 3000, 3600, 5400, 7200, 10800, 14400,
];

/** Distances sampled for pace curves, in metres. */
export const PACE_CURVE_METERS: readonly number[] = [
  100, 200, 400, 800, 1000, 1500, 1609.34, 2000, 3000, 5000, 8000, 10000,
  15000, 21097.5, 42195,
];

const SECONDS_PER_DAY = 86_400_000;

function finite(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function roundCurveY(value: number): number {
  return Math.max(1, Math.round(value));
}

/** Inclusive day count for an r.oldest.newest curve spec. */
export function curveSpecRange(
  spec: string,
): { oldest: string; newest: string; days: number } | null {
  const match = /^r\.(\d{4}-\d{2}-\d{2})\.(\d{4}-\d{2}-\d{2})$/.exec(spec);
  if (!match) return null;
  const oldest = match[1]!;
  const newest = match[2]!;
  const start = Date.parse(`${oldest}T00:00:00Z`);
  const end = Date.parse(`${newest}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) {
    return null;
  }
  return {
    oldest,
    newest,
    days: Math.round((end - start) / SECONDS_PER_DAY) + 1,
  };
}

export function curveLabel(spec: string): string {
  if (spec === "all") return "All time";
  const match = /^r\.(\d{4}-\d{2}-\d{2})\.(\d{4}-\d{2}-\d{2})$/.exec(spec);
  return match ? `${match[1]} to ${match[2]}` : spec;
}

/**
 * Best mean power for each duration, using a step model over the stream
 * samples. Null or negative power samples count as zero. Returns an empty
 * list when the stream has no positive power.
 */
export function computePowerCurvePoints(
  time: readonly (number | null)[],
  watts: readonly (number | null)[],
  activityId: string | null = null,
  durations: readonly number[] = POWER_CURVE_SECONDS,
): CurvePoint[] {
  const count = Math.min(time.length, watts.length);
  const t: number[] = [];
  const p: number[] = [];
  let hasPower = false;

  for (let index = 0; index < count; index += 1) {
    const stamp = finite(time[index]);
    if (stamp === null || stamp < 0) continue;
    if (t.length > 0 && stamp <= t[t.length - 1]!) continue;
    const raw = finite(watts[index]);
    const power = raw !== null && raw > 0 ? raw : 0;
    if (power > 0) hasPower = true;
    t.push(stamp);
    p.push(power);
  }
  if (!hasPower || t.length < 2) return [];

  const samples = t.length;
  const total = t[samples - 1]! - t[0]!;
  if (total <= 0) return [];

  // Prefix elapsed time and energy at every sample boundary. Each sample's
  // power is held until the next sample.
  const prefixT = new Float64Array(samples);
  const prefixE = new Float64Array(samples);
  for (let index = 1; index < samples; index += 1) {
    const dt = t[index]! - t[index - 1]!;
    prefixT[index] = prefixT[index - 1]! + dt;
    prefixE[index] = prefixE[index - 1]! + p[index - 1]! * dt;
  }
  const finish = prefixT[samples - 1]!;
  const points: CurvePoint[] = [];

  for (const duration of durations) {
    if (!(duration > 0) || duration > finish + 1e-9) continue;
    let j = 0;
    let best = 0;
    for (let i = 0; i < samples - 1; i += 1) {
      const start = prefixT[i]!;
      if (start + duration > finish + 1e-9) break;
      const target = start + duration;
      while (j < samples - 1 && prefixT[j + 1]! <= target) j += 1;
      let energy = prefixE[j]! - prefixE[i]!;
      if (j < samples - 1) {
        energy += p[j]! * (target - prefixT[j]!);
      }
      const average = energy / duration;
      if (average > best) best = average;
    }
    if (best > 0) {
      points.push({ x: duration, y: roundCurveY(best), activityId });
    }
  }
  return points;
}

/**
 * Best time to cover each distance. Uses the distance stream when present and
 * integrates speed when distance samples are missing. Shortest window wins,
 * and linear interpolation between samples keeps times smooth.
 */
export function computePaceCurvePoints(
  time: readonly (number | null)[],
  distance: readonly (number | null)[],
  speed: readonly (number | null)[] = [],
  activityId: string | null = null,
  distances: readonly number[] = PACE_CURVE_METERS,
): CurvePoint[] {
  const count = Math.min(time.length, distance.length);
  const rawSamples: { t: number; d: number }[] = [];
  let lastTime: number | null = null;
  let lastDistance: number | null = null;

  for (let index = 0; index < count; index += 1) {
    const stamp = finite(time[index]);
    if (stamp === null || stamp < 0) continue;
    if (lastTime !== null && stamp <= lastTime) continue;
    const dt = lastTime === null ? 0 : stamp - lastTime;
    const rawDistance = finite(distance[index]);
    let meters: number | null = null;
    if (rawDistance !== null && rawDistance >= 0) {
      meters = rawDistance;
    } else {
      const rawSpeed = finite(speed[index]);
      if (rawSpeed !== null && rawSpeed >= 0) {
        meters = (lastDistance ?? 0) + rawSpeed * dt;
      }
    }
    lastTime = stamp;
    if (meters === null) continue;
    // GPS noise can move distance backwards a little. Hold the previous
    // value so the series stays non-decreasing.
    if (lastDistance !== null && meters < lastDistance) meters = lastDistance;
    lastDistance = meters;
    rawSamples.push({ t: stamp, d: meters });
  }
  if (rawSamples.length < 2) return [];

  const origin = rawSamples[0]!.t;
  const t = rawSamples.map((sample) => sample.t - origin);
  const d = rawSamples.map((sample) => sample.d);
  const samples = rawSamples.length;
  const total = d[samples - 1]! - d[0]!;
  if (total <= 0) return [];

  const points: CurvePoint[] = [];
  for (const target of distances) {
    if (!(target > 0) || target > total + 0.5) continue;
    let best = Infinity;

    // Forward pass: windows that start on a sample. The end time is
    // interpolated between samples.
    let j = 1;
    for (let i = 0; i < samples - 1; i += 1) {
      if (j <= i) j = i + 1;
      const goal = d[i]! + target;
      while (j < samples && d[j]! < goal) j += 1;
      if (j >= samples) break;
      const d0 = d[j - 1]!;
      const d1 = d[j]!;
      const t0 = t[j - 1]!;
      const t1 = t[j]!;
      const fraction =
        d1 > d0 ? Math.min(1, Math.max(0, (goal - d0) / (d1 - d0))) : 0;
      const finish = t0 + fraction * (t1 - t0);
      const duration = finish - t[i]!;
      if (duration > 0 && duration < best) best = duration;
    }

    // Backward pass: windows that end on a sample. This catches efforts that
    // begin inside a faster segment even when the start is not a sample.
    let i = 0;
    for (let end = 1; end < samples; end += 1) {
      const goal = d[end]! - target;
      if (goal < d[0]!) continue;
      while (i < samples - 1 && d[i + 1]! <= goal) i += 1;
      if (d[i + 1]! < goal) break;
      const d0 = d[i]!;
      const d1 = d[i + 1]!;
      const t0 = t[i]!;
      const t1 = t[i + 1]!;
      const fraction =
        d1 > d0 ? Math.min(1, Math.max(0, (goal - d0) / (d1 - d0))) : 0;
      const start = t0 + fraction * (t1 - t0);
      const duration = t[end]! - start;
      if (duration > 0 && duration < best) best = duration;
    }

    if (Number.isFinite(best) && best > 0) {
      points.push({ x: target, y: roundCurveY(best), activityId });
    }
  }
  return points;
}

export type CurveContribution = {
  activityId: string | null;
  points: readonly CurvePoint[];
};

/**
 * Combine per-activity curves into one best-effort curve. Power keeps the
 * highest watts for each x; pace keeps the shortest time.
 */
export function mergeCurvePoints(
  kind: CurveKind,
  contributions: readonly CurveContribution[],
): CurvePoint[] {
  const best = new Map<number, CurvePoint>();
  for (const contribution of contributions) {
    for (const point of contribution.points) {
      if (!(point.x > 0) || !(point.y > 0)) continue;
      const existing = best.get(point.x);
      const better =
        existing === undefined ||
        (kind === "power" ? point.y > existing.y : point.y < existing.y);
      if (better) {
        best.set(point.x, {
          x: point.x,
          y: point.y,
          activityId: contribution.activityId ?? point.activityId ?? null,
        });
      }
    }
  }
  return [...best.values()].sort((a, b) => a.x - b.x);
}

export type CurveMeta = {
  label?: string;
  startDateLocal?: string | null;
  endDateLocal?: string | null;
  days?: number | null;
  movingTimeSeconds?: number | null;
  trainingLoad?: number | null;
};

/** Build one allowlisted athlete curve from per-activity contributions. */
export function buildAthleteCurve(
  spec: string,
  kind: CurveKind,
  contributions: readonly CurveContribution[],
  meta: CurveMeta = {},
): AthleteCurve | null {
  const points = mergeCurvePoints(kind, contributions);
  if (points.length === 0) return null;
  return {
    id: spec,
    label: meta.label ?? curveLabel(spec),
    startDateLocal: meta.startDateLocal ?? null,
    endDateLocal: meta.endDateLocal ?? null,
    days: meta.days ?? null,
    movingTimeSeconds: meta.movingTimeSeconds ?? null,
    trainingLoad: meta.trainingLoad ?? null,
    points,
  };
}

function addOptional(a: number | null, b: number | null): number | null {
  if (a === null && b === null) return null;
  return a === null ? b : b === null ? a : a + b;
}

/**
 * Merge curves from two sources (for example intervals.icu or Garmin plus
 * uploaded activity files). Curves with the same id share one best-effort
 * line; moving time and training load add up.
 */
export function combineCurveSets(
  kind: CurveKind,
  primary: readonly AthleteCurve[],
  extra: readonly AthleteCurve[],
): AthleteCurve[] {
  if (extra.length === 0) return [...primary];
  const combined = new Map<string, AthleteCurve>();
  const order: string[] = [];
  for (const curve of primary) {
    if (!combined.has(curve.id)) order.push(curve.id);
    combined.set(curve.id, curve);
  }
  for (const curve of extra) {
    const existing = combined.get(curve.id);
    if (!existing) {
      order.push(curve.id);
      combined.set(curve.id, curve);
      continue;
    }
    const points = mergeCurvePoints(kind, [
      { activityId: null, points: existing.points },
      { activityId: null, points: curve.points },
    ]);
    const starts = [existing.startDateLocal, curve.startDateLocal].filter(
      (value): value is string => value !== null,
    );
    const ends = [existing.endDateLocal, curve.endDateLocal].filter(
      (value): value is string => value !== null,
    );
    const startDateLocal =
      starts.length > 0 ? starts.reduce((a, b) => (a < b ? a : b)) : null;
    const endDateLocal =
      ends.length > 0 ? ends.reduce((a, b) => (a > b ? a : b)) : null;
    let days = existing.days;
    if (existing.id === "all" && startDateLocal && endDateLocal) {
      days = daysBetweenKeys(startDateLocal, endDateLocal) ?? existing.days;
    }
    combined.set(curve.id, {
      ...existing,
      startDateLocal,
      endDateLocal,
      days,
      movingTimeSeconds: addOptional(
        existing.movingTimeSeconds,
        curve.movingTimeSeconds,
      ),
      trainingLoad: addOptional(existing.trainingLoad, curve.trainingLoad),
      points,
    });
  }
  return order.map((id) => combined.get(id)!);
}

/** Inclusive UTC day count between two date keys, or null when invalid. */
export function daysBetweenKeys(oldest: string, newest: string): number | null {
  const start = Date.parse(`${oldest}T00:00:00Z`);
  const end = Date.parse(`${newest}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) {
    return null;
  }
  return Math.round((end - start) / SECONDS_PER_DAY) + 1;
}
