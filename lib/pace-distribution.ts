/**
 * Time in pace from activity streams. Used when an activity has speed data
 * but no pace zone times (for example a Garmin-only run). The bands work like
 * the zone chart: each row is a pace (or speed) range with the time spent in
 * it, from the slowest band to the fastest.
 */
import type {
  ActivityStreams,
  ActivityZoneBucket,
  ActivityZoneSet,
} from "@/lib/intervals/types";
import type { SportGroupId } from "@/lib/sports";
import type { UnitSystem } from "@/lib/units";

const EPSILON = 1e-6;
const MAX_SAMPLE_GAP_SECONDS = 30;
const MAX_BANDS = 6;
const MPS_PER_MPH = 0.447_04;

type PaceSport = "run" | "walk" | "swim";

/** Speeds outside these ranges (m/s) are stops, GPS spikes, or noise. */
const SPEED_LIMITS: Record<SportGroupId, { min: number; max: number }> = {
  run: { min: 1, max: 8.5 },
  walk: { min: 0.3, max: 4.5 },
  swim: { min: 0.2, max: 4 },
  ride: { min: 0.5, max: 35 },
  strength: { min: 0.5, max: 35 },
  other: { min: 0.5, max: 35 },
};

/** Band widths in seconds per km (run, walk) or per 100 m (swim). */
const PACE_STEPS: Record<PaceSport, readonly number[]> = {
  run: [10, 15, 20, 30, 60, 90, 120],
  walk: [15, 30, 60, 90, 120, 180, 240],
  swim: [1, 2, 3, 5, 10, 15, 20, 30],
};

/** Band widths in km/h (metric) or mph (imperial). */
const SPEED_STEPS: readonly number[] = [1, 2, 3, 5, 10, 20, 50];

type Sample = {
  /** Pace (seconds) or speed (display units), depending on the sport. */
  value: number;
  speed: number;
  weight: number;
};

function isPaceSport(group: SportGroupId): group is PaceSport {
  return group === "run" || group === "walk" || group === "swim";
}

function valueFromSpeed(
  speed: number,
  group: SportGroupId,
  unitSystem: UnitSystem,
): number {
  if (group === "run" || group === "walk") return 1_000 / speed;
  if (group === "swim") return 100 / speed;
  return unitSystem === "imperial" ? speed / MPS_PER_MPH : speed * 3.6;
}

/** Seconds each valid time sample covers, up to the next valid sample. */
function sampleWeights(
  times: readonly (number | null)[],
  count: number,
): (number | null)[] {
  const weights = new Array<number | null>(count).fill(null);
  let nextTime: number | null = null;
  let lastGap: number | null = null;
  for (let index = count - 1; index >= 0; index -= 1) {
    const raw = times[index];
    if (typeof raw !== "number" || !Number.isFinite(raw)) continue;
    let gap: number | null = null;
    if (nextTime !== null && nextTime > raw) gap = nextTime - raw;
    else if (lastGap !== null) gap = lastGap;
    if (gap !== null && gap > 0) {
      weights[index] = Math.min(gap, MAX_SAMPLE_GAP_SECONDS);
      lastGap = gap;
    }
    nextTime = raw;
  }
  return weights;
}

function collectSamples(
  streams: ActivityStreams,
  group: SportGroupId,
  unitSystem: UnitSystem,
): Sample[] {
  const count = Math.min(streams.time.length, streams.speed.length);
  if (count < 2) return [];
  const limits = SPEED_LIMITS[group];
  const weights = sampleWeights(streams.time, count);
  const samples: Sample[] = [];
  for (let index = 0; index < count; index += 1) {
    const speed = streams.speed[index];
    const weight = weights[index];
    if (typeof speed !== "number" || !Number.isFinite(speed)) continue;
    if (typeof weight !== "number" || weight <= 0) continue;
    if (speed < limits.min || speed > limits.max) continue;
    samples.push({
      value: valueFromSpeed(speed, group, unitSystem),
      speed,
      weight,
    });
  }
  return samples;
}

function weightedPercentile(samples: readonly Sample[], fraction: number): number {
  const sorted = [...samples].sort((a, b) => a.value - b.value);
  let total = 0;
  for (const sample of sorted) total += sample.weight;
  const target = total * fraction;
  let running = 0;
  for (const sample of sorted) {
    running += sample.weight;
    if (running >= target) return sample.value;
  }
  return sorted[sorted.length - 1]!.value;
}

/**
 * Build a pace zone set from the speed stream. Bounds are stored in m/s so
 * the zone chart formats them in the chosen units. Zone 1 is the slowest
 * band and the last zone is the fastest. Returns null when the stream has
 * no usable speed data.
 */
export function buildPaceDistribution(
  streams: ActivityStreams | null | undefined,
  group: SportGroupId,
  unitSystem: UnitSystem,
): ActivityZoneSet | null {
  if (!streams) return null;
  const paceSport = isPaceSport(group);
  const samples = collectSamples(streams, group, unitSystem);
  if (samples.length < 2) return null;
  const totalSeconds = samples.reduce((sum, sample) => sum + sample.weight, 0);
  if (!(totalSeconds > 0)) return null;

  // Trim the tails so a few noisy samples do not stretch the chart. Values
  // outside the outer bands land in the open first or last band.
  const low = weightedPercentile(samples, 0.05);
  const high = weightedPercentile(samples, 0.95);
  const candidates = paceSport ? PACE_STEPS[group] : SPEED_STEPS;

  // Speed bands are labelled [low, high): a value on a band edge belongs
  // to the faster band, so the top edge rounds up past an exact multiple.
  const top = paceSport ? high - EPSILON : high + EPSILON;
  const maxEdges = MAX_BANDS - 2;
  let step = candidates[candidates.length - 1]!;
  let start = 0;
  let end = 0;
  let bands = 0;
  for (const candidate of candidates) {
    // Keep the near edge at one step or more so a pace bound never divides
    // by zero, and round the far edge out past the data.
    const first = Math.max(
      candidate,
      Math.floor((low + EPSILON) / candidate) * candidate,
    );
    let last = Math.ceil(top / candidate) * candidate;
    if (last <= first) last = first + candidate;
    step = candidate;
    start = first;
    end = last;
    bands = Math.round((last - first) / candidate) + 2;
    if (bands <= MAX_BANDS) break;
  }
  if (bands > MAX_BANDS) {
    // A very wide spread can outgrow every preset width. Widen the last
    // preset instead of emitting more bands than the chart colors.
    const unit = paceSport ? (group === "swim" ? 1 : 10) : 1;
    step = Math.ceil((end - start) / maxEdges / unit) * unit;
    bands = Math.round((end - start) / step) + 2;
  }

  const toSpeed = paceSport
    ? (value: number) => (group === "swim" ? 100 / value : 1_000 / value)
    : (value: number) =>
        unitSystem === "imperial" ? value * MPS_PER_MPH : value / 3.6;

  const bounds: Array<{ lower: number | null; upper: number | null }> = [];
  for (let zone = 1; zone <= bands; zone += 1) {
    if (paceSport) {
      // Pace grows as speed drops, so count from the slow end.
      const lower = zone === 1 ? null : toSpeed(end - (zone - 2) * step);
      const upper = zone === bands ? null : toSpeed(end - (zone - 1) * step);
      bounds.push({ lower, upper });
    } else {
      const lower = zone === 1 ? null : toSpeed(start + (zone - 2) * step);
      const upper = zone === bands ? null : toSpeed(start + (zone - 1) * step);
      bounds.push({ lower, upper });
    }
  }

  const buckets: ActivityZoneBucket[] = bounds.map((bound, index) => ({
    zone: index + 1,
    seconds: 0,
    lower: bound.lower,
    upper: bound.upper,
  }));

  for (const sample of samples) {
    let target = bounds.length - 1;
    for (let index = 0; index < bounds.length; index += 1) {
      const upper = bounds[index]!.upper;
      if (upper === null) {
        target = index;
        break;
      }
      const fits = paceSport
        ? sample.speed <= upper + EPSILON
        : sample.speed < upper;
      if (fits) {
        target = index;
        break;
      }
    }
    buckets[target]!.seconds += sample.weight;
  }

  const rounded = buckets.map((bucket) => ({
    ...bucket,
    seconds: Math.round(bucket.seconds),
  }));
  const total = rounded.reduce((sum, bucket) => sum + bucket.seconds, 0);
  if (total <= 0) return null;

  return {
    kind: "pace",
    totalSeconds: total,
    buckets: rounded,
    ...(group === "swim" ? { paceUnit: "swim" as const } : {}),
    ...(paceSport ? { basis: "pace" as const } : {}),
  };
}
