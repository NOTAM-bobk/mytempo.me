import type { GarminDay } from "@/lib/garmin/types";
import type { WellnessDay } from "@/lib/intervals/types";

export const DAY_METRIC_IDS = [
  "restingHeartRate",
  "hrv",
  "steps",
  "floors",
  "sleepSeconds",
  "calories",
] as const;

export type DayMetricId = (typeof DAY_METRIC_IDS)[number];

/** The six daily wellness figures shown on calendar day cards. */
export type DayMetrics = Record<DayMetricId, number | null>;

export type DayMetricDisplay = {
  id: DayMetricId;
  /** Short label for dense calendar cells. */
  label: string;
  /** Full label for day sheets and screen readers. */
  name: string;
  /** Value for wider cells, grouped with thousands separators. */
  value: string;
  /** Shorter value for narrow phone cells. */
  short: string;
  /** Value with its unit, for screen readers and inline lists. */
  spoken: string;
};

export const EMPTY_DAY_METRICS: DayMetrics = {
  restingHeartRate: null,
  hrv: null,
  steps: null,
  floors: null,
  sleepSeconds: null,
  calories: null,
};

const METRIC_META: Record<DayMetricId, { label: string; name: string }> = {
  restingHeartRate: { label: "RHR", name: "Resting heart rate" },
  hrv: { label: "HRV", name: "HRV" },
  steps: { label: "Steps", name: "Steps" },
  floors: { label: "Floors", name: "Floors" },
  sleepSeconds: { label: "Sleep", name: "Sleep" },
  calories: { label: "Cal", name: "Calories" },
};

function usable(
  value: number | null | undefined,
  allowZero = false,
): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  if (value < 0 || (!allowZero && value === 0)) return null;
  return value;
}

function allowsZero(id: DayMetricId): boolean {
  return id === "steps" || id === "floors";
}

export function metricsFromWellness(
  day: WellnessDay | null | undefined,
): Partial<DayMetrics> | null {
  if (!day) return null;
  return {
    restingHeartRate: day.restingHeartRate,
    hrv: day.hrv,
    steps: day.steps,
    sleepSeconds: day.sleepSeconds,
  };
}

export function metricsFromGarmin(
  day: GarminDay | null | undefined,
): Partial<DayMetrics> | null {
  if (!day) return null;
  return {
    restingHeartRate: day.restingHeartRate,
    hrv: day.hrv,
    steps: day.steps,
    floors: day.floors,
    sleepSeconds: day.sleepSeconds,
    calories: day.calories,
  };
}

/**
 * Merge metric sources in priority order. Earlier sources win; later sources
 * only fill gaps. Returns null when no metric has a value.
 */
export function mergeDayMetrics(
  ...sources: readonly (Partial<DayMetrics> | null | undefined)[]
): DayMetrics | null {
  const merged: DayMetrics = { ...EMPTY_DAY_METRICS };
  let any = false;

  for (const source of sources) {
    if (!source) continue;
    for (const id of DAY_METRIC_IDS) {
      if (merged[id] !== null) continue;
      const value = usable(source[id], allowsZero(id));
      if (value !== null) {
        merged[id] = value;
        any = true;
      }
    }
  }

  return any ? merged : null;
}

function compactCount(value: number): string {
  if (value < 1_000) return String(Math.round(value));
  const thousands = value / 1_000;
  // Phone cells are about 30px wide, so five-digit counts drop the decimal.
  if (thousands >= 10) return `${Math.round(thousands)}k`;
  return `${thousands.toFixed(1).replace(/\.0$/, "")}k`;
}

function sleepParts(seconds: number): { hours: number; minutes: number } {
  const totalMinutes = Math.round(seconds / 60);
  return {
    hours: Math.floor(totalMinutes / 60),
    minutes: totalMinutes % 60,
  };
}

function formatSleep(seconds: number): string {
  const { hours, minutes } = sleepParts(seconds);
  if (hours > 0) return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  return `${minutes}m`;
}

function formatSleepShort(seconds: number): string {
  const { hours, minutes } = sleepParts(seconds);
  if (hours > 0) {
    return minutes > 0
      ? `${hours}h${String(minutes).padStart(2, "0")}`
      : `${hours}h`;
  }
  return `${minutes}m`;
}

const numberFormat = new Intl.NumberFormat("en-US");

/** Format each non-null metric in the order the calendar shows them. */
export function getDayMetricItems(
  metrics: DayMetrics | null | undefined,
): DayMetricDisplay[] {
  if (!metrics) return [];
  const items: DayMetricDisplay[] = [];

  for (const id of DAY_METRIC_IDS) {
    const raw = metrics[id];
    if (raw === null || !Number.isFinite(raw)) continue;
    const meta = METRIC_META[id];
    let value: string;
    let short: string;
    let spoken: string;

    switch (id) {
      case "restingHeartRate":
        value = String(Math.round(raw));
        short = value;
        spoken = `${value} bpm`;
        break;
      case "hrv":
        value = String(Math.round(raw));
        short = value;
        spoken = `${value} ms`;
        break;
      case "steps":
        value = numberFormat.format(Math.round(raw));
        short = compactCount(raw);
        spoken = value;
        break;
      case "floors":
        value = String(Math.round(raw));
        short = value;
        spoken = value;
        break;
      case "sleepSeconds":
        value = formatSleep(raw);
        short = formatSleepShort(raw);
        spoken = value;
        break;
      case "calories":
        value = numberFormat.format(Math.round(raw));
        short = compactCount(raw);
        spoken = `${value} kcal`;
        break;
    }

    items.push({ id, ...meta, value, short, spoken });
  }

  return items;
}
