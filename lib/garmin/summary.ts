import { addDays } from "@/lib/date-keys";
import type {
  GarminDay,
  GarminRangeId,
  RecoverySignal,
} from "@/lib/garmin/types";
import { formatSigned } from "@/lib/fitness";
import { formatDurationShort } from "@/lib/units";

export const GARMIN_RANGE_OPTIONS: readonly {
  value: GarminRangeId;
  label: string;
}[] = [
  { value: "7d", label: "7 days" },
  { value: "14d", label: "14 days" },
  { value: "30d", label: "30 days" },
];

export function getGarminRange(
  rangeId: GarminRangeId,
  today: string,
): { start: string; end: string } {
  const days = rangeId === "7d" ? 7 : rangeId === "14d" ? 14 : 30;
  return { start: addDays(today, -(days - 1)), end: today };
}

export function formatHrv(value: number | null): string {
  return value === null ? "—" : `${Math.round(value)} ms`;
}

export function formatSleep(seconds: number | null): string {
  return seconds === null ? "—" : formatDurationShort(seconds);
}

export function formatSteps(value: number | null): string {
  return value === null ? "—" : new Intl.NumberFormat("en-US").format(Math.round(value));
}

export function findLatestValue(
  days: readonly GarminDay[],
  pick: (day: GarminDay) => number | null,
): { date: string; value: number } | null {
  for (let index = days.length - 1; index >= 0; index -= 1) {
    const day = days[index]!;
    const value = pick(day);
    if (value !== null && Number.isFinite(value)) {
      return { date: day.date, value };
    }
  }
  return null;
}

export function averageOf(
  days: readonly GarminDay[],
  pick: (day: GarminDay) => number | null,
): number | null {
  let sum = 0;
  let count = 0;
  for (const day of days) {
    const value = pick(day);
    if (value !== null && Number.isFinite(value)) {
      sum += value;
      count += 1;
    }
  }
  return count > 0 ? sum / count : null;
}

export function formatSignedValue(value: number | null): string {
  return value === null ? "—" : formatSigned(value);
}

function hrvSignal(days: readonly GarminDay[]): RecoverySignal | null {
  for (let index = days.length - 1; index >= 0; index -= 1) {
    const day = days[index]!;
    const status = day.hrvStatus?.toUpperCase() ?? null;
    if (status) {
      if (status === "BALANCED") {
        return {
          id: "hrv",
          tone: "good",
          title: "HRV is balanced",
          detail:
            day.hrv !== null
              ? `Last night ${formatHrv(day.hrv)}.`
              : "Within your usual range.",
        };
      }
      if (status === "LOW" || status === "POOR" || status === "UNBALANCED") {
        const label =
          status === "UNBALANCED" ? "HRV is unbalanced" : "HRV is below baseline";
        return {
          id: "hrv",
          tone: status === "UNBALANCED" ? "neutral" : "watch",
          title: label,
          detail:
            day.hrv !== null
              ? `Last night ${formatHrv(day.hrv)}.`
              : "Give recovery priority today.",
        };
      }
    }
    if (day.hrv !== null && day.hrvBaselineLow !== null) {
      if (day.hrv < day.hrvBaselineLow) {
        return {
          id: "hrv",
          tone: "watch",
          title: "HRV is below baseline",
          detail: `Last night ${formatHrv(day.hrv)}.`,
        };
      }
      return {
        id: "hrv",
        tone: "good",
        title: "HRV is in range",
        detail: `Last night ${formatHrv(day.hrv)}.`,
      };
    }
  }
  return null;
}

export function buildRecoverySignals(
  days: readonly GarminDay[],
  form: number | null,
): RecoverySignal[] {
  const signals: RecoverySignal[] = [];

  const sleep = findLatestValue(days, (day) => day.sleepSeconds);
  const shortSleep = sleep !== null && sleep.value < 6.5 * 3_600;
  const goodSleep = sleep !== null && sleep.value >= 7.5 * 3_600;
  if (sleep !== null) {
    signals.push({
      id: "sleep",
      tone: shortSleep ? "watch" : goodSleep ? "good" : "neutral",
      title: shortSleep
        ? "Short sleep"
        : goodSleep
          ? "Solid sleep"
          : "Adequate sleep",
      detail: `${formatSleep(sleep.value)}.`,
    });
  }

  const hrv = hrvSignal(days);
  if (hrv) signals.push(hrv);

  if (form !== null) {
    const recoveryLow =
      shortSleep || (hrv !== null && hrv.tone === "watch");
    if (form <= -15 && recoveryLow) {
      signals.push({
        id: "load",
        tone: "watch",
        title: "High load and low recovery",
        detail: `Form ${formatSigned(form)}. Keep today easy.`,
      });
    } else if (form <= -10) {
      signals.push({
        id: "load",
        tone: "watch",
        title: "Carrying fatigue",
        detail: `Form ${formatSigned(form)}.`,
      });
    } else if (form >= 5) {
      signals.push({
        id: "load",
        tone: "good",
        title: "Fresh and recovered",
        detail: `Form ${formatSigned(form)}.`,
      });
    }
  }

  return signals.slice(0, 3);
}

const GARMIN_SPORT_LABELS: Record<string, string> = {
  running: "Run",
  trail_running: "Trail run",
  treadmill_running: "Treadmill run",
  cycling: "Ride",
  road_biking: "Ride",
  mountain_biking: "Mountain bike",
  indoor_cycling: "Indoor ride",
  virtual_ride: "Virtual ride",
  lap_swimming: "Swim",
  open_water_swimming: "Open water swim",
  walking: "Walk",
  hiking: "Hike",
  strength_training: "Strength",
  yoga: "Yoga",
  pilates: "Pilates",
  rowing: "Row",
  elliptical: "Elliptical",
  stair_climbing: "Stairs",
  hiit: "HIIT",
  other: "Activity",
};

export function getGarminSportLabel(sport: string): string {
  const key = sport.toLowerCase();
  if (GARMIN_SPORT_LABELS[key]) return GARMIN_SPORT_LABELS[key];
  if (key.includes("run")) return "Run";
  if (key.includes("cycl") || key.includes("bik")) return "Ride";
  if (key.includes("swim")) return "Swim";
  if (key.includes("walk")) return "Walk";
  if (key.includes("hik")) return "Hike";
  if (key.includes("strength") || key.includes("weight")) return "Strength";
  return sport
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export type GarminSportGroup = "run" | "ride" | "swim" | "strength" | "walk" | "other";

export function getGarminSportGroup(sport: string): GarminSportGroup {
  const key = sport.toLowerCase();
  if (key.includes("run")) return "run";
  if (key.includes("cycl") || key.includes("bik") || key.includes("ride")) return "ride";
  if (key.includes("swim")) return "swim";
  if (key.includes("walk") || key.includes("hik")) return "walk";
  if (
    key.includes("strength") ||
    key.includes("weight") ||
    key.includes("hiit") ||
    key.includes("yoga") ||
    key.includes("pilates")
  ) {
    return "strength";
  }
  return "other";
}
