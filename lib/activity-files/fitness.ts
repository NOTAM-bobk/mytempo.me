import {
  addDays,
  dateKeyToUtcMs,
  isValidDateKey,
  type DateKey,
} from "@/lib/date-keys";
import type { DailyFitnessRow } from "@/lib/activity-files/types";
import type { PmcPoint } from "@/lib/fitness";

/**
 * Daily fitness scores from uploaded files.
 *
 * Each day's training load feeds two exponential moving averages, the same
 * impulse-response model used by training software:
 * - Fitness (CTL): 42-day time constant.
 * - Fatigue (ATL): 7-day time constant.
 * - Form (TSB): fitness minus fatigue.
 */

export const FITNESS_TIME_CONSTANT_DAYS = 42;
export const FATIGUE_TIME_CONSTANT_DAYS = 7;
const MAX_DAILY_ROWS = 4_000;

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export type FitnessLoadInput = {
  /** Calendar day in YYYY-MM-DD form. */
  day: DateKey;
  load: number;
};

/**
 * Build one row per day from the first activity through `todayKey`.
 * Days without a workout still decay toward zero, so rest days show up.
 */
export function computeDailyFitness(
  loads: readonly FitnessLoadInput[],
  todayKey: DateKey,
): DailyFitnessRow[] {
  const byDay = new Map<DateKey, number>();
  for (const item of loads) {
    if (!isValidDateKey(item.day)) continue;
    if (typeof item.load !== "number" || !Number.isFinite(item.load)) continue;
    if (item.load <= 0) continue;
    byDay.set(item.day, (byDay.get(item.day) ?? 0) + item.load);
  }
  if (byDay.size === 0) return [];

  const sortedDays = [...byDay.keys()].sort();
  const first = sortedDays[0]!;
  let last = sortedDays[sortedDays.length - 1]!;
  if (isValidDateKey(todayKey) && todayKey > last) last = todayKey;
  if (!isValidDateKey(first) || !isValidDateKey(last)) return [];

  const fitnessDecay = 1 - Math.exp(-1 / FITNESS_TIME_CONSTANT_DAYS);
  const fatigueDecay = 1 - Math.exp(-1 / FATIGUE_TIME_CONSTANT_DAYS);
  let fitness = 0;
  let fatigue = 0;
  const rows: DailyFitnessRow[] = [];
  let day = first;
  for (let guard = 0; day <= last && guard < MAX_DAILY_ROWS; guard += 1) {
    const load = byDay.get(day) ?? 0;
    fitness += (load - fitness) * fitnessDecay;
    fatigue += (load - fatigue) * fatigueDecay;
    rows.push({
      day,
      trainingLoad: round1(load),
      fitness: round1(fitness),
      fatigue: round1(fatigue),
      form: round1(fitness - fatigue),
    });
    day = addDays(day, 1);
  }
  return rows;
}

/**
 * Continue stored daily rows through `todayKey` so rest days after the last
 * upload still show decaying fitness and fatigue. Returns a new array and
 * leaves the stored rows unchanged.
 */
export function extendDailyFitnessRows(
  rows: readonly DailyFitnessRow[],
  todayKey: DateKey,
): DailyFitnessRow[] {
  const valid = rows
    .filter((row) => isValidDateKey(row.day))
    .map((row) => ({ ...row }))
    .sort((a, b) => a.day.localeCompare(b.day));
  const last = valid[valid.length - 1];
  if (!last || !isValidDateKey(todayKey) || todayKey <= last.day) return valid;

  const fitnessDecay = 1 - Math.exp(-1 / FITNESS_TIME_CONSTANT_DAYS);
  const fatigueDecay = 1 - Math.exp(-1 / FATIGUE_TIME_CONSTANT_DAYS);
  let fitness = last.fitness;
  let fatigue = last.fatigue;
  let day = last.day;
  for (let guard = 0; guard < MAX_DAILY_ROWS - valid.length; guard += 1) {
    day = addDays(day, 1);
    fitness += (0 - fitness) * fitnessDecay;
    fatigue += (0 - fatigue) * fatigueDecay;
    valid.push({
      day,
      trainingLoad: 0,
      fitness: round1(fitness),
      fatigue: round1(fatigue),
      form: round1(fitness - fatigue),
    });
    if (day >= todayKey) break;
  }
  return valid;
}

/** Shape stored daily rows for the fitness and form chart. */
export function buildDailyFitnessSeries(
  rows: readonly DailyFitnessRow[],
): {
  points: PmcPoint[];
  latest: DailyFitnessRow | null;
  rangeStartMs: number;
  latestMs: number;
} {
  const valid = rows
    .filter((row) => isValidDateKey(row.day))
    .map((row) => ({ ...row }))
    .sort((a, b) => a.day.localeCompare(b.day));
  const points: PmcPoint[] = valid.map((row) => ({
    date: row.day,
    timeMs: dateKeyToUtcMs(row.day),
    ctl: row.fitness,
    atl: row.fatigue,
    form: row.form,
  }));
  const first = points[0];
  const last = points[points.length - 1];
  const rangeStartMs = first ? first.timeMs : Date.now();
  const latestMs = last ? last.timeMs : rangeStartMs;
  return {
    points,
    latest: valid[valid.length - 1] ?? null,
    rangeStartMs,
    latestMs,
  };
}
