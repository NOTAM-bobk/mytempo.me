import {
  addDays,
  isValidDateKey,
  type DateKey,
} from "@/lib/date-keys";
import type { GarminDay } from "@/lib/garmin/types";
import type { WellnessDay } from "@/lib/intervals/types";
import type { RecoverySample } from "./types";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function average(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/**
 * Merge intervals.icu wellness and Garmin daily summaries into one recovery
 * sample per day. Garmin fields win where both exist because Garmin supplies
 * the HRV baseline range and status.
 */
export function buildRecoverySamples(
  wellness: readonly WellnessDay[],
  garminDays: readonly GarminDay[],
): RecoverySample[] {
  const byDate = new Map<DateKey, RecoverySample>();

  for (const day of wellness) {
    if (!isValidDateKey(day.date)) continue;
    byDate.set(day.date, {
      date: day.date,
      sleepSeconds: day.sleepSeconds,
      sleepScore: day.sleepScore,
      hrv: day.hrv,
      hrvStatus: null,
      hrvLow: null,
      hrvHigh: null,
      restingHeartRate: day.restingHeartRate,
    });
  }

  for (const day of garminDays) {
    if (!isValidDateKey(day.date)) continue;
    const existing = byDate.get(day.date);
    byDate.set(day.date, {
      date: day.date,
      sleepSeconds: day.sleepSeconds ?? existing?.sleepSeconds ?? null,
      sleepScore: day.sleepScore ?? existing?.sleepScore ?? null,
      hrv: day.hrv ?? existing?.hrv ?? null,
      hrvStatus: day.hrvStatus ?? existing?.hrvStatus ?? null,
      hrvLow: day.hrvBaselineLow ?? existing?.hrvLow ?? null,
      hrvHigh: day.hrvBaselineHigh ?? existing?.hrvHigh ?? null,
      restingHeartRate:
        day.restingHeartRate ?? existing?.restingHeartRate ?? null,
    });
  }

  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export type RecoveryScore = {
  score: number;
  sleepScore: number | null;
  hrvScore: number | null;
  rhrScore: number | null;
  hasData: boolean;
  /** True when Garmin supplied HRV status or baseline bounds. */
  hasGarminData: boolean;
};

const RECOVERY_WEIGHTS = { sleep: 0.45, hrv: 0.35, rhr: 0.2 } as const;

function sleepDayScore(sample: RecoverySample): number | null {
  if (sample.sleepSeconds !== null && sample.sleepSeconds > 0) {
    const hours = sample.sleepSeconds / 3_600;
    return clamp(((hours - 4) / 4) * 100, 0, 100);
  }
  if (sample.sleepScore !== null && sample.sleepScore > 0) {
    return clamp(sample.sleepScore, 0, 100);
  }
  return null;
}

function hrvDayScore(sample: RecoverySample): number | null {
  if (sample.hrv === null || sample.hrv <= 0) return null;
  const status = sample.hrvStatus?.toUpperCase() ?? null;
  if (status === "BALANCED") return 100;
  if (status === "LOW") return 45;
  if (status === "UNBALANCED") return 50;
  if (status === "POOR") return 35;
  if (sample.hrvLow !== null && sample.hrvLow > 0) {
    if (sample.hrv >= sample.hrvLow) return 100;
    return clamp(
      100 - ((sample.hrvLow - sample.hrv) / sample.hrvLow) * 300,
      20,
      100,
    );
  }
  return null;
}

function scoreHrv(samples: readonly RecoverySample[]): number | null {
  const scored: number[] = [];
  const raw: number[] = [];
  for (const sample of samples) {
    if (sample.hrv !== null && sample.hrv > 0) raw.push(sample.hrv);
    const score = hrvDayScore(sample);
    if (score !== null) scored.push(score);
  }
  const scoredAverage = average(scored);
  if (scoredAverage !== null) return scoredAverage;
  if (raw.length >= 3) {
    const mean = average(raw)!;
    if (mean <= 0) return null;
    const variance =
      raw.reduce((sum, value) => sum + (value - mean) ** 2, 0) / raw.length;
    const cv = Math.sqrt(variance) / mean;
    return clamp(100 - cv * 250, 0, 100);
  }
  // One or two readings with no baseline: neutral, not a penalty.
  if (raw.length > 0) return 75;
  return null;
}

function scoreRestingHeartRate(
  inWindow: readonly RecoverySample[],
  endDate: DateKey,
  windowDays: number,
): number | null {
  const recentDays = Math.min(7, windowDays);
  const recentFrom = addDays(endDate, -(recentDays - 1));
  const priorTo = addDays(recentFrom, -1);
  const priorFrom = addDays(priorTo, -(recentDays - 1));

  const recentValues: number[] = [];
  const priorValues: number[] = [];
  for (const sample of inWindow) {
    const rhr = sample.restingHeartRate;
    if (rhr === null || rhr <= 0) continue;
    if (sample.date >= recentFrom && sample.date <= endDate) {
      recentValues.push(rhr);
    } else if (sample.date >= priorFrom && sample.date <= priorTo) {
      priorValues.push(rhr);
    }
  }
  const recent = average(recentValues);
  const prior = average(priorValues);
  if (recent === null || prior === null || prior <= 0) return null;
  const diff = recent - prior;
  if (diff <= 0) return 100;
  return clamp(100 - diff * 15, 20, 100);
}

/**
 * Recovery score for the window ending on endDate: sleep duration, HRV
 * against the personal baseline, and resting heart rate trend. Returns null
 * when the window has no recovery readings.
 */
export function scoreRecoveryRange(
  samples: readonly RecoverySample[],
  endDate: DateKey,
  windowDays: number,
): RecoveryScore | null {
  if (windowDays <= 0) return null;
  const from = addDays(endDate, -(windowDays - 1));
  const inWindow = samples.filter(
    (sample) => sample.date >= from && sample.date <= endDate,
  );
  if (inWindow.length === 0) return null;

  const hasGarminData = inWindow.some(
    (sample) =>
      sample.hrvStatus !== null ||
      sample.hrvLow !== null ||
      sample.hrvHigh !== null,
  );

  const sleepValues = inWindow
    .map(sleepDayScore)
    .filter((value): value is number => value !== null);
  const sleepScore = average(sleepValues);
  const hrvScore = scoreHrv(inWindow);
  const rhrScore = scoreRestingHeartRate(inWindow, endDate, windowDays);

  let weighted = 0;
  let weightTotal = 0;
  if (sleepScore !== null) {
    weighted += sleepScore * RECOVERY_WEIGHTS.sleep;
    weightTotal += RECOVERY_WEIGHTS.sleep;
  }
  if (hrvScore !== null) {
    weighted += hrvScore * RECOVERY_WEIGHTS.hrv;
    weightTotal += RECOVERY_WEIGHTS.hrv;
  }
  if (rhrScore !== null) {
    weighted += rhrScore * RECOVERY_WEIGHTS.rhr;
    weightTotal += RECOVERY_WEIGHTS.rhr;
  }

  const hasData = weightTotal > 0;
  return {
    score: hasData ? Math.round(clamp(weighted / weightTotal, 0, 100)) : 0,
    sleepScore: sleepScore !== null ? Math.round(sleepScore) : null,
    hrvScore: hrvScore !== null ? Math.round(hrvScore) : null,
    rhrScore: rhrScore !== null ? Math.round(rhrScore) : null,
    hasData,
    hasGarminData,
  };
}

/**
 * A day counts as low readiness when Garmin reports low or unbalanced HRV,
 * HRV under the baseline floor, or poor sleep (score under 50), or when
 * intervals.icu wellness readiness is 40 or lower.
 */
export function isLowReadinessDay(
  day: DateKey,
  wellnessByDate: ReadonlyMap<DateKey, WellnessDay>,
  garminByDate: ReadonlyMap<DateKey, GarminDay>,
): boolean {
  const garmin = garminByDate.get(day);
  if (garmin) {
    const status = garmin.hrvStatus?.toUpperCase() ?? null;
    if (status === "LOW" || status === "POOR" || status === "UNBALANCED") {
      return true;
    }
    if (
      garmin.hrv !== null &&
      garmin.hrvBaselineLow !== null &&
      garmin.hrv < garmin.hrvBaselineLow
    ) {
      return true;
    }
    if (
      garmin.sleepScore !== null &&
      garmin.sleepScore > 0 &&
      garmin.sleepScore < 50
    ) {
      return true;
    }
  }
  const wellness = wellnessByDate.get(day);
  if (wellness && wellness.readiness !== null && wellness.readiness <= 40) {
    return true;
  }
  return false;
}
