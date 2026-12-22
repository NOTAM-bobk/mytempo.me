import { addDays } from "@/lib/date-keys";
import type {
  GarminDay,
  GarminRangeId,
  RecoveryAverages,
  RecoverySignal,
  RecoveryTip,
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

/** Range averages used by the recovery overview tiles. */
export function buildRecoveryAverages(
  days: readonly GarminDay[],
): RecoveryAverages {
  return {
    sleepSeconds: averageOf(days, (day) => day.sleepSeconds),
    sleepScore: averageOf(days, (day) => day.sleepScore),
    hrv: averageOf(days, (day) => day.hrv),
    restingHeartRate: averageOf(days, (day) => day.restingHeartRate),
    stress: averageOf(days, (day) => day.stress),
    bodyBattery: averageOf(days, (day) => day.bodyBattery),
    spo2: averageOf(days, (day) => day.spo2),
    steps: averageOf(days, (day) => day.steps),
    floors: averageOf(days, (day) => day.floors),
    calories: averageOf(days, (day) => day.calories),
  };
}

/**
 * Short, practical recovery tips built from the selected range. Tips cover
 * sleep, HRV, resting heart rate, stress, Body Battery, training form, and
 * blood oxygen, then fall back to general habits when data is thin.
 */
export function buildRecoveryTips(
  days: readonly GarminDay[],
  form: number | null,
): RecoveryTip[] {
  const tips: RecoveryTip[] = [];
  const averages = buildRecoveryAverages(days);
  const sleep = findLatestValue(days, (day) => day.sleepSeconds);
  const sleepScore = findLatestValue(days, (day) => day.sleepScore);
  const restingHr = findLatestValue(days, (day) => day.restingHeartRate);
  const stress = findLatestValue(days, (day) => day.stress);
  const battery = findLatestValue(days, (day) => day.bodyBattery);

  if (sleep !== null) {
    if (sleep.value < 6.5 * 3_600) {
      tips.push({
        id: "tip-sleep",
        tone: "watch",
        title: "Protect tonight's sleep",
        detail: `You slept ${formatSleep(sleep.value)} last night. Aim for 7 to 9 hours and start winding down 30 minutes earlier.`,
      });
    } else if (
      days.length >= 3 &&
      averages.sleepSeconds !== null &&
      averages.sleepSeconds < 7 * 3_600
    ) {
      tips.push({
        id: "tip-sleep",
        tone: "watch",
        title: "Add a little sleep",
        detail: `Your range average is ${formatSleep(averages.sleepSeconds)} a night. An extra 30 to 60 minutes helps HRV and resting heart rate.`,
      });
    } else if (sleep.value >= 7.5 * 3_600) {
      tips.push({
        id: "tip-sleep",
        tone: "good",
        title: "Keep your sleep routine",
        detail: `Last night you slept ${formatSleep(sleep.value)}. Keep a steady bedtime and wake time to hold this up.`,
      });
    }
  }

  if (sleepScore !== null && sleepScore.value < 60) {
    tips.push({
      id: "tip-sleep-quality",
      tone: "watch",
      title: "Sleep quality was low",
      detail: `Your sleep score was ${Math.round(sleepScore.value)}. Keep the room cool and dark, and skip screens before bed.`,
    });
  }

  const hrv = hrvSignal(days);
  const latestHrv = findLatestValue(days, (day) => day.hrv);
  if (hrv !== null) {
    if (hrv.tone === "watch" || hrv.tone === "neutral") {
      tips.push({
        id: "tip-hrv",
        tone: "watch",
        title: "Make today easier",
        detail:
          latestHrv !== null
            ? `Your HRV is ${formatHrv(latestHrv.value)} and below your usual range. Keep intensity easy, hydrate, and skip extra hard efforts.`
            : "Your HRV is below your usual range. Keep intensity easy, hydrate, and skip extra hard efforts.",
      });
    } else {
      tips.push({
        id: "tip-hrv",
        tone: "good",
        title: "HRV is steady",
        detail:
          latestHrv !== null
            ? `Your HRV is ${formatHrv(latestHrv.value)} and in your usual range. Follow your planned session.`
            : "Your HRV is in your usual range. Follow your planned session.",
      });
    }
  }

  if (restingHr !== null) {
    const earlierAverage = averageOf(
      days.filter((day) => day.date !== restingHr.date),
      (day) => day.restingHeartRate,
    );
    if (earlierAverage !== null) {
      const delta = restingHr.value - earlierAverage;
      if (delta >= 3) {
        tips.push({
          id: "tip-resting-hr",
          tone: "watch",
          title: "Resting heart rate is up",
          detail: `It is ${Math.round(delta)} bpm above your range average of ${Math.round(earlierAverage)} bpm. Poor sleep, heat, alcohol, or illness can raise it. Keep today gentle.`,
        });
      } else if (delta <= -2) {
        tips.push({
          id: "tip-resting-hr",
          tone: "good",
          title: "Resting heart rate is low",
          detail: `It is ${Math.abs(Math.round(delta))} bpm below your range average of ${Math.round(earlierAverage)} bpm. Recovery looks strong.`,
        });
      }
    }
  }

  const stressValue = averages.stress ?? stress?.value ?? null;
  if (stressValue !== null) {
    if (stressValue >= 45) {
      tips.push({
        id: "tip-stress",
        tone: "watch",
        title: "Lower stress today",
        detail: `Your stress average is ${Math.round(stressValue)}. Try a two-minute breathing break and keep the hardest work for another day.`,
      });
    } else if (stressValue <= 25) {
      tips.push({
        id: "tip-stress",
        tone: "good",
        title: "Stress is low",
        detail: `Your stress average is ${Math.round(stressValue)}. A calm day helps your Body Battery recharge.`,
      });
    }
  }

  if (battery !== null) {
    if (battery.value < 30) {
      tips.push({
        id: "tip-battery",
        tone: "watch",
        title: "Body Battery is low",
        detail: `You are at ${Math.round(battery.value)} out of 100. Choose an easy session or a rest day.`,
      });
    } else if (battery.value >= 70) {
      tips.push({
        id: "tip-battery",
        tone: "good",
        title: "Body Battery is charged",
        detail: `You are at ${Math.round(battery.value)} out of 100. You have energy for today's session.`,
      });
    }
  }

  if (form !== null) {
    if (form <= -15) {
      tips.push({
        id: "tip-form",
        tone: "watch",
        title: "Fatigue is high",
        detail: `Form is ${formatSigned(form)}. Keep today easy until it rises.`,
      });
    } else if (form >= 5) {
      tips.push({
        id: "tip-form",
        tone: "good",
        title: "You are fresh",
        detail: `Form is ${formatSigned(form)}. A good day for a key session or a long run.`,
      });
    }
  }

  if (averages.spo2 !== null && averages.spo2 < 94) {
    tips.push({
      id: "tip-spo2",
      tone: "watch",
      title: "Blood oxygen is low",
      detail: `Your average blood oxygen is ${Math.round(averages.spo2)} percent. Check that your watch fits well, and talk to a doctor if it stays low.`,
    });
  }

  const general: RecoveryTip[] = [
    {
      id: "tip-sleep-window",
      tone: "good",
      title: "Keep a steady sleep window",
      detail: "Going to bed and waking at about the same time each day helps HRV and resting heart rate.",
    },
    {
      id: "tip-easy-days",
      tone: "neutral",
      title: "Pair hard days with easy days",
      detail: "Recovery happens between sessions. Follow a hard day with an easy day or rest.",
    },
    {
      id: "tip-check-in",
      tone: "neutral",
      title: "Check in before you train",
      detail: "Read sleep, HRV, and resting heart rate together before you pick today's intensity.",
    },
  ];
  for (const tip of general) {
    if (tips.length >= 2) break;
    if (!tips.some((existing) => existing.id === tip.id)) tips.push(tip);
  }

  return tips.slice(0, 4);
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
