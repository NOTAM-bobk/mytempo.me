import {
  addDays,
  diffDays,
  isValidDateKey,
  startOfWeekKey,
  weekdayOfKey,
  type DateKey,
} from "@/lib/date-keys";
import { eventWriteSchema, type EventWriteInput } from "@/lib/planning";
import { displayDistanceToMeters, type UnitSystem } from "@/lib/units";

export const PLAN_TEMPLATE_IDS = ["5k", "10k", "half", "marathon"] as const;
export type PlanTemplateId = (typeof PLAN_TEMPLATE_IDS)[number];

export type PlanTemplate = {
  id: PlanTemplateId;
  name: string;
  distanceMeters: number;
  tagline: string;
  description: string;
  /** A plan shorter than this cannot build safely. */
  minWeeks: number;
  /** A plan longer than this starts later so it stays focused. */
  maxWeeks: number;
  defaultWeeks: number;
  /** Suggested current weekly distance in kilometres for each level. */
  baseWeeklyKm: Record<PlanLevel, number>;
  /** Suggested peak long run in metres for each level. */
  peakLongMeters: Record<PlanLevel, number>;
  /** Long run share of the weekly distance. */
  longRunShare: number;
  /** Sample target time used in form hints. */
  targetTimeExample: string;
};

export const PLAN_TEMPLATES: readonly PlanTemplate[] = [
  {
    id: "5k",
    name: "5K",
    distanceMeters: 5_000,
    tagline: "Get quicker over 5 km.",
    description:
      "Short intervals, tempo runs, and easy miles that build speed without burning out.",
    minWeeks: 4,
    maxWeeks: 16,
    defaultWeeks: 8,
    baseWeeklyKm: { beginner: 12, intermediate: 18, advanced: 25 },
    peakLongMeters: { beginner: 9_000, intermediate: 11_000, advanced: 13_000 },
    longRunShare: 0.32,
    targetTimeExample: "25:00",
  },
  {
    id: "10k",
    name: "10K",
    distanceMeters: 10_000,
    tagline: "Go from 5K to a strong 10K.",
    description:
      "A balance of easy miles, tempo efforts, and intervals that ends with a two-week taper.",
    minWeeks: 6,
    maxWeeks: 20,
    defaultWeeks: 10,
    baseWeeklyKm: { beginner: 20, intermediate: 30, advanced: 40 },
    peakLongMeters: { beginner: 12_000, intermediate: 16_000, advanced: 19_000 },
    longRunShare: 0.34,
    targetTimeExample: "50:00",
  },
  {
    id: "half",
    name: "Half Marathon",
    distanceMeters: 21_097.5,
    tagline: "Build endurance for 21.1 km.",
    description:
      "A steady long-run build with tempo and interval work to prepare you for 21.1 km.",
    minWeeks: 8,
    maxWeeks: 24,
    defaultWeeks: 12,
    baseWeeklyKm: { beginner: 28, intermediate: 40, advanced: 52 },
    peakLongMeters: { beginner: 18_000, intermediate: 22_000, advanced: 25_000 },
    longRunShare: 0.38,
    targetTimeExample: "1:45",
  },
  {
    id: "marathon",
    name: "Marathon",
    distanceMeters: 42_195,
    tagline: "Train for 42.2 km with a full taper.",
    description:
      "A gradual long-run build, marathon-pace work, cutback weeks, and a three-week taper.",
    minWeeks: 12,
    maxWeeks: 30,
    defaultWeeks: 16,
    baseWeeklyKm: { beginner: 38, intermediate: 52, advanced: 68 },
    peakLongMeters: { beginner: 27_000, intermediate: 32_000, advanced: 36_000 },
    longRunShare: 0.4,
    targetTimeExample: "3:45",
  },
];

export function getPlanTemplate(id: PlanTemplateId): PlanTemplate {
  return PLAN_TEMPLATES.find((template) => template.id === id) ?? PLAN_TEMPLATES[1]!;
}

export const PLAN_LEVELS = ["beginner", "intermediate", "advanced"] as const;
export type PlanLevel = (typeof PLAN_LEVELS)[number];

export const PLAN_LEVEL_OPTIONS: readonly { value: PlanLevel; label: string }[] = [
  { value: "beginner", label: "Beginner" },
  { value: "intermediate", label: "Intermediate" },
  { value: "advanced", label: "Advanced" },
];

/** Monday-based weekday indexes used by plan forms and calendar helpers. */
export const LONG_RUN_DAY_OPTIONS: readonly { value: number; label: string }[] = [
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
  { value: 6, label: "Saturday" },
  { value: 0, label: "Sunday" },
];

export type PlanSessionType =
  | "easy"
  | "long"
  | "tempo"
  | "intervals"
  | "cross"
  | "rest"
  | "race"
  | "strength";

export type PlanSport = "Run" | "Ride" | "Swim" | "Other";

export type PlanSession = {
  date: DateKey;
  type: PlanSessionType;
  sport: PlanSport;
  name: string;
  description: string;
  durationMinutes: number | null;
  distanceMeters: number | null;
};

export type PlanPhase = "base" | "build" | "peak" | "taper" | "race";

export type PlanWeek = {
  weekNumber: number;
  startDate: DateKey;
  endDate: DateKey;
  phase: PlanPhase;
  focus: string;
  targetDistanceMeters: number;
  sessions: PlanSession[];
};

export type TrainingPlan = {
  templateId: PlanTemplateId;
  title: string;
  goalDistanceMeters: number;
  raceDate: DateKey;
  startDate: DateKey;
  weeks: PlanWeek[];
  summary: {
    totalWeeks: number;
    totalDistanceMeters: number;
    peakWeekMeters: number;
    sessionsPerWeek: number;
  };
  notes: string[];
};

export type PlanFormValues = {
  templateId: PlanTemplateId;
  raceDate: string;
  daysPerWeek: string;
  /** Current weekly distance in the athlete's display units. */
  weeklyDistance: string;
  level: PlanLevel;
  /** Optional goal time, such as "50:00" for a 10K or "3:45" for a marathon. */
  targetTime: string;
  /** 0 = Sunday, 1 = Monday, ... 6 = Saturday. */
  longRunDay: string;
};

export type PlanFormField =
  | "raceDate"
  | "daysPerWeek"
  | "weeklyDistance"
  | "level"
  | "targetTime"
  | "longRunDay";

export type PlanFormErrors = Partial<Record<PlanFormField, string>>;

export type PlanBuildResult =
  | { ok: true; plan: TrainingPlan }
  | { ok: false; errors: PlanFormErrors };

export const PHASE_LABELS: Record<PlanPhase, string> = {
  base: "Base",
  build: "Build",
  peak: "Peak",
  taper: "Taper",
  race: "Race week",
};

const PHASE_FOCUS: Record<PlanPhase, string> = {
  base: "Build an aerobic base with relaxed easy miles.",
  build: "Add steady quality while the long run grows.",
  peak: "Peak volume with race-specific work.",
  taper: "Reduce volume and arrive fresh on race day.",
  race: "Sharpen, rest, and race.",
};

/* -------------------------------------------------------------------------- */
/* Goal time helpers                                                          */
/* -------------------------------------------------------------------------- */

const GOAL_TIME_RANGES: Record<PlanTemplateId, { min: number; max: number }> = {
  "5k": { min: 11 * 60, max: 90 * 60 },
  "10k": { min: 24 * 60, max: 150 * 60 },
  half: { min: 55 * 60, max: 4 * 3_600 },
  marathon: { min: 2 * 3_600, max: 8 * 3_600 },
};

export type TargetTimeResult =
  | { ok: true; seconds: number | null }
  | { ok: false; message: string };

/** Parse a goal time for a race template. Empty input means no goal time. */
export function parseTargetTimeInput(
  value: string,
  templateId: PlanTemplateId,
): TargetTimeResult {
  const template = getPlanTemplate(templateId);
  const trimmed = value.trim();
  if (!trimmed) return { ok: true, seconds: null };

  const parts = trimmed.split(":");
  if (parts.some((part) => !/^\d{1,3}$/.test(part))) {
    return {
      ok: false,
      message: `Enter a goal time like ${template.targetTimeExample}.`,
    };
  }

  let seconds: number;
  if (parts.length === 3) {
    const [hours, minutes, secs] = parts.map(Number) as [number, number, number];
    if (minutes > 59 || secs > 59) {
      return {
        ok: false,
        message: `Enter a goal time like ${template.targetTimeExample}.`,
      };
    }
    seconds = hours * 3_600 + minutes * 60 + secs;
  } else if (parts.length === 2) {
    const [first, second] = parts.map(Number) as [number, number];
    if (templateId === "5k" || templateId === "10k") {
      if (second > 59) {
        return {
          ok: false,
          message: `Enter a goal time like ${template.targetTimeExample}.`,
        };
      }
      seconds = first * 60 + second;
    } else {
      if (second > 59) {
        return {
          ok: false,
          message: `Enter a goal time like ${template.targetTimeExample}.`,
        };
      }
      seconds = first * 3_600 + second * 60;
    }
  } else {
    return {
      ok: false,
      message: `Enter a goal time like ${template.targetTimeExample}.`,
    };
  }

  const range = GOAL_TIME_RANGES[templateId];
  if (seconds < range.min || seconds > range.max) {
    return {
      ok: false,
      message: `Enter a realistic ${template.name} goal time, like ${template.targetTimeExample}.`,
    };
  }
  return { ok: true, seconds };
}

/** Format a goal time in seconds, e.g. "50:00", "1:45", or "3:45:30". */
export function formatTargetTime(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const hours = Math.floor(total / 3_600);
  const minutes = Math.floor((total % 3_600) / 60);
  const secs = total % 60;
  if (hours > 0) {
    const base = `${hours}:${String(minutes).padStart(2, "0")}`;
    return secs > 0 ? `${base}:${String(secs).padStart(2, "0")}` : base;
  }
  return `${minutes}:${String(secs).padStart(2, "0")}`;
}

/* -------------------------------------------------------------------------- */
/* Defaults                                                                   */
/* -------------------------------------------------------------------------- */

/** Suggested form values for one template, in the athlete's display units. */
export function defaultPlanForm(
  templateId: PlanTemplateId,
  today: DateKey,
  units: UnitSystem,
): PlanFormValues {
  const template = getPlanTemplate(templateId);
  const startWeek = startOfWeekKey(today, 1);
  const raceDate = addDays(startWeek, template.defaultWeeks * 7 - 1);
  const weeklyMeters = template.baseWeeklyKm.intermediate * 1_000;
  const unitMeters = units === "imperial" ? 1_609.344 : 1_000;
  const weeklyDisplay = Math.round(weeklyMeters / unitMeters);
  return {
    templateId,
    raceDate,
    daysPerWeek: "4",
    weeklyDistance: String(weeklyDisplay),
    level: "intermediate",
    targetTime: "",
    longRunDay: "0",
  };
}

/* -------------------------------------------------------------------------- */
/* Plan builder                                                               */
/* -------------------------------------------------------------------------- */

const EASY_PACE_ADJUST: Record<PlanLevel, number> = {
  beginner: 0.55,
  intermediate: 0,
  advanced: -0.45,
};

const TEMPLATE_RACE_PACE: Record<PlanTemplateId, Record<PlanLevel, number>> = {
  "5k": { beginner: 5.7, intermediate: 5.0, advanced: 4.4 },
  "10k": { beginner: 6.2, intermediate: 5.5, advanced: 4.9 },
  half: { beginner: 6.8, intermediate: 6.0, advanced: 5.3 },
  marathon: { beginner: 7.6, intermediate: 6.7, advanced: 6.0 },
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundMeters(value: number): number {
  return Math.max(0, Math.round(value / 100) * 100);
}

function formatRepDistance(meters: number): string {
  return meters >= 1_000
    ? `${meters / 1_000} km`
    : `${meters} m`;
}

function easyPace(templateId: PlanTemplateId, level: PlanLevel): number {
  const base = templateId === "marathon" ? 6.9 : templateId === "half" ? 6.7 : 6.5;
  return base + EASY_PACE_ADJUST[level];
}

function racePace(templateId: PlanTemplateId, level: PlanLevel): number {
  return TEMPLATE_RACE_PACE[templateId][level];
}

function sessionDuration(
  type: PlanSessionType,
  meters: number,
  templateId: PlanTemplateId,
  level: PlanLevel,
): number {
  if (meters <= 0) return 0;
  let pace: number;
  switch (type) {
    case "tempo":
      pace = easyPace(templateId, level) - 1.5;
      break;
    case "intervals":
      pace = easyPace(templateId, level) - 1.0;
      break;
    case "race":
      pace = racePace(templateId, level);
      break;
    case "long":
      pace = easyPace(templateId, level) + 0.1;
      break;
    default:
      pace = easyPace(templateId, level);
  }
  return Math.max(10, Math.round((meters / 1_000) * pace));
}

function weekDateForDay(weekStart: DateKey, weekday: number): DateKey {
  // Week starts Monday (1). Sunday is 0 and sits at offset 6.
  const offset = (weekday - 1 + 7) % 7;
  return addDays(weekStart, offset);
}

type QualityKind = "tempo" | "intervals" | "marathon-pace";

function buildQualitySession(
  kind: QualityKind,
  budgetMeters: number,
  templateId: PlanTemplateId,
  level: PlanLevel,
): { name: string; description: string; distanceMeters: number } {
  const adj = EASY_PACE_ADJUST[level];
  if (kind === "intervals") {
    const repMeters = budgetMeters < 4_500 ? 400 : budgetMeters < 7_000 ? 800 : 1_000;
    const workBudget = Math.max(1_200, budgetMeters - 1_800);
    const reps = clamp(Math.round(workBudget / (repMeters + 200)), 4, 10);
    const recovery = repMeters >= 1_000 ? "2-3 min" : "90 s";
    const distanceMeters = roundMeters(1_800 + reps * (repMeters + 150));
    return {
      name: `Intervals · ${reps} × ${formatRepDistance(repMeters)}`,
      description: `Warm up 12 min easy with 4 × 20 s strides. Main set: ${reps} × ${formatRepDistance(
        repMeters,
      )} at a hard but controlled effort (RPE 8/10), with ${recovery} easy jog between reps. Cool down 10 min easy.`,
      distanceMeters,
    };
  }

  if (kind === "marathon-pace") {
    const paceMeters = clamp(budgetMeters - 2_500, 2_500, 10_000);
    const pace = racePace("marathon", level);
    const minutes = clamp(Math.round((paceMeters / 1_000) * pace), 20, 70);
    const distanceMeters = roundMeters(2_500 + (minutes / pace) * 1_000);
    return {
      name: `Marathon-pace run · ${minutes} min`,
      description: `Warm up 10 min easy. Run ${minutes} min at goal marathon pace (RPE 6-7/10, steady and controlled), then cool down 10 min easy.`,
      distanceMeters,
    };
  }

  const tempoMeters = clamp(budgetMeters - 2_000, 1_500, 8_000);
  const tempoPace = easyPace(templateId, level) - 1.6 + adj * 0;
  const minutes = clamp(Math.round((tempoMeters / 1_000) * tempoPace), 15, 45);
  const distanceMeters = roundMeters(2_000 + (minutes / tempoPace) * 1_000);
  return {
    name: `Tempo run · ${minutes} min`,
    description: `Warm up 10 min easy, then ${minutes} min at a comfortably hard tempo effort (RPE 7/10, you can speak in short phrases), then cool down 10 min easy.`,
    distanceMeters,
  };
}

function qualityKinds(templateId: PlanTemplateId, weekIndex: number): [QualityKind, QualityKind] {
  if (templateId === "marathon") {
    const cycle: QualityKind[] = ["tempo", "intervals", "marathon-pace"];
    return [cycle[weekIndex % 3]!, cycle[(weekIndex + 1) % 3]!];
  }
  if (templateId === "half") {
    return weekIndex % 2 === 0 ? ["tempo", "intervals"] : ["intervals", "tempo"];
  }
  return weekIndex % 2 === 0 ? ["intervals", "tempo"] : ["tempo", "intervals"];
}

function longRunDescription(
  templateId: PlanTemplateId,
  phase: PlanPhase,
  isCutback: boolean,
): string {
  if (phase === "taper") {
    return "Shorter long run to stay sharp while fatigue clears. Keep it easy and relaxed.";
  }
  if (isCutback) {
    return "Cutback week: keep this long run easy and short so the body absorbs the last block of training.";
  }
  if (phase === "peak") {
    if (templateId === "marathon") {
      return "Your key long run. Keep the first half relaxed, then hold goal marathon pace for the final 20 min if you feel strong. Practice race fuel and fluids.";
    }
    if (templateId === "5k" || templateId === "10k") {
      return "Longest run of the week at conversational pace (RPE 4/10). Finish with 4 × 20 s relaxed strides.";
    }
    return "Longest run of the week. Keep the first half easy, then hold a steady effort to the finish. Practice race fuel and fluids.";
  }
  return "Easy, relaxed long run at conversational pace (RPE 4/10). Practice steady hydration and fueling.";
}

function addSession(
  sessions: PlanSession[],
  date: DateKey,
  session: Omit<PlanSession, "date">,
): void {
  sessions.push({ date, ...session });
}

/**
 * Build a deterministic, personalized week-by-week race plan. The generator
 * scales volume and long-run distance by level, days per week, current
 * weekly distance, and goal time, with cutback weeks and a final taper.
 */
export function buildTrainingPlan(
  values: PlanFormValues,
  options: { today: DateKey; units: UnitSystem },
): PlanBuildResult {
  const template = getPlanTemplate(values.templateId);
  const errors: PlanFormErrors = {};
  const today = options.today;
  const startWeek = startOfWeekKey(today, 1);

  /* Race date */
  let raceDate: DateKey | null = null;
  let totalWeeks = 0;
  let delayedStart = false;
  if (!isValidDateKey(values.raceDate)) {
    errors.raceDate = "Pick a valid race date.";
  } else if (values.raceDate <= today) {
    errors.raceDate = "Pick a race date in the future.";
  } else {
    raceDate = values.raceDate;
    const raceWeekStart = startOfWeekKey(raceDate, 1);
    totalWeeks = Math.floor(diffDays(raceWeekStart, startWeek) / 7) + 1;
    if (totalWeeks < template.minWeeks) {
      const earliest = addDays(startWeek, (template.minWeeks - 1) * 7);
      errors.raceDate = `A ${template.name} plan needs at least ${template.minWeeks} weeks. Pick a race date on or after ${earliest}.`;
    } else if (totalWeeks > template.maxWeeks) {
      totalWeeks = template.maxWeeks;
      delayedStart = true;
    }
  }

  /* Days per week */
  const daysParsed = Number(values.daysPerWeek.trim());
  const daysPerWeek =
    Number.isInteger(daysParsed) && daysParsed >= 3 && daysParsed <= 6
      ? daysParsed
      : null;
  if (daysPerWeek === null) {
    errors.daysPerWeek = "Choose 3 to 6 days per week.";
  }

  /* Current weekly distance */
  const weeklyText = values.weeklyDistance.trim().replace(",", ".");
  const weeklyParsed = weeklyText === "" ? Number.NaN : Number(weeklyText);
  const weeklyValid =
    Number.isFinite(weeklyParsed) && weeklyParsed > 0 && weeklyParsed <= 500;
  if (!weeklyValid) {
    errors.weeklyDistance = "Enter your current weekly distance (up to 500).";
  }

  /* Level */
  const level = PLAN_LEVELS.includes(values.level) ? values.level : null;
  if (level === null) errors.level = "Choose a training level.";

  /* Target time */
  const targetResult = parseTargetTimeInput(values.targetTime, template.id);
  if (!targetResult.ok) errors.targetTime = targetResult.message;

  /* Long-run day */
  const longDayParsed = Number(values.longRunDay);
  const longDay =
    Number.isInteger(longDayParsed) && longDayParsed >= 0 && longDayParsed <= 6
      ? longDayParsed
      : null;
  if (longDay === null) errors.longRunDay = "Choose a long-run day.";

  if (
    Object.keys(errors).length > 0 ||
    raceDate === null ||
    daysPerWeek === null ||
    level === null ||
    longDay === null
  ) {
    return { ok: false, errors };
  }

  const targetSeconds = targetResult.ok ? targetResult.seconds : null;
  const targetLabel = targetSeconds !== null ? formatTargetTime(targetSeconds) : null;

  const planStartWeek = delayedStart
    ? addDays(startOfWeekKey(raceDate, 1), -(totalWeeks - 1) * 7)
    : startWeek;
  const planStartDate = planStartWeek < today ? today : planStartWeek;

  const inputWeeklyMeters = displayDistanceToMeters(weeklyParsed, options.units);
  const floorMeters = template.baseWeeklyKm.beginner * 1_000;
  const baseWeekly = Math.max(inputWeeklyMeters, floorMeters);

  const growth =
    level === "beginner" ? 0.28 : level === "advanced" ? 0.46 : 0.38;
  let taperWeeks =
    template.id === "marathon" ? 3 : template.id === "half" ? 2 : 2;
  if (totalWeeks <= 5) taperWeeks = 1;
  taperWeeks = Math.min(taperWeeks, Math.max(1, totalWeeks - 1));
  const nonTaperWeeks = totalWeeks - taperWeeks;
  const taperBefore = taperWeeks - 1;

  const baseEnd = Math.max(1, Math.round(nonTaperWeeks * 0.35));
  const buildEnd = Math.max(baseEnd + 1, Math.round(nonTaperWeeks * 0.7));

  const peakLong = template.peakLongMeters[level];
  const longShare = template.longRunShare;
  const qualityCount = daysPerWeek >= 5 ? 2 : 1;

  const weeks: PlanWeek[] = [];
  let totalSessions = 0;

  for (let weekIndex = 0; weekIndex < totalWeeks; weekIndex += 1) {
    const weekStart = addDays(planStartWeek, weekIndex * 7);
    const weekEnd = addDays(weekStart, 6);
    const weekNumber = weekIndex + 1;

    if (weekIndex >= nonTaperWeeks) {
      /* Taper weeks and race week */
      if (weekIndex === totalWeeks - 1) {
        const sessions: PlanSession[] = [];
        const raceMeters = Math.round(template.distanceMeters);
        const raceDuration =
          targetSeconds !== null
            ? Math.round(targetSeconds / 60)
            : Math.round((raceMeters / 1_000) * racePace(template.id, level));

        const shakeoutCount = daysPerWeek >= 5 ? 2 : 1;
        const shakeoutDays = [3, 5, 2, 4, 6];
        const shakeoutMeters = template.id === "5k" ? 2_400 : 3_000;
        let added = 0;
        for (const weekday of shakeoutDays) {
          if (added >= shakeoutCount) break;
          const date = weekDateForDay(weekStart, weekday);
          if (date < today) continue;
          if (diffDays(raceDate, date) < 2) continue;
          addSession(sessions, date, {
            type: "easy",
            sport: "Run",
            name: "Pre-race shakeout",
            description:
              "20-25 min very easy run, then 4 × 20 s relaxed strides. Keep the legs light and stop early if anything feels off.",
            durationMinutes: 20,
            distanceMeters: shakeoutMeters,
          });
          added += 1;
        }
        addSession(sessions, raceDate, {
          type: "race",
          sport: "Run",
          name: `${template.name} race day`,
          description: `Race day! ${template.name}${
            targetLabel ? ` — target time ${targetLabel}` : ""
          }. Start controlled, settle into your goal rhythm, and finish strong.`,
          durationMinutes: raceDuration,
          distanceMeters: raceMeters,
        });

        const filtered = sessions
          .filter((session) => session.date >= today)
          .sort((a, b) => a.date.localeCompare(b.date));
        const targetDistanceMeters = filtered.reduce(
          (sum, session) => sum + (session.distanceMeters ?? 0),
          0,
        );
        totalSessions += filtered.length;
        weeks.push({
          weekNumber,
          startDate: weekStart < today ? today : weekStart,
          endDate: raceDate,
          phase: "race",
          focus: PHASE_FOCUS.race,
          targetDistanceMeters,
          sessions: filtered,
        });
        continue;
      }

      /* Taper week before race week */
      const taperIndex = weekIndex - nonTaperWeeks; // 0 .. taperBefore - 1
      const taperSeq = [0.8, 0.65, 0.5];
      const factor =
        taperSeq[taperSeq.length - taperBefore + taperIndex] ?? 0.65;
      const weeklyTarget = roundMeters(baseWeekly * factor * (1 + growth));

      const usedWeekdays = new Set<number>([longDay]);
      const qualityPool = [2, 4, 3, 1, 5, 6, 0].filter((day) => day !== longDay);
      const qualityDays = qualityPool.slice(0, qualityCount);
      for (const day of qualityDays) usedWeekdays.add(day);
      qualityDays.sort((a, b) => weekDateForDay(weekStart, a).localeCompare(weekDateForDay(weekStart, b)));

      const sessions: PlanSession[] = [];
      const [firstKind, secondKind] = qualityKinds(template.id, weekIndex);
      const kinds: QualityKind[] = qualityCount === 2 ? [firstKind, secondKind] : [firstKind];
      const qualityBudget = weeklyTarget * (qualityCount === 2 ? 0.42 : 0.24);
      const qualitySessions = kinds.map((kind, index) => {
        const budget =
          kinds.length === 2
            ? qualityBudget * (index === 0 ? 0.57 : 0.43)
            : qualityBudget;
        return buildQualitySession(kind, Math.max(3_200, budget), template.id, level);
      });
      const qualityTotal = qualitySessions.reduce(
        (sum, item) => sum + item.distanceMeters,
        0,
      );
      const longMeters = roundMeters(
        clamp(weeklyTarget * longShare * (taperIndex === 0 ? 0.8 : 0.62), 3_500, peakLong * (taperIndex === 0 ? 0.72 : 0.5)),
      );
      const easyCount = Math.max(
        0,
        daysPerWeek - 1 - qualitySessions.length,
      );
      const easyPool = [2, 3, 4, 5, 1, 6, 0].filter(
        (day) => !usedWeekdays.has(day),
      );
      const easyDays = easyPool.slice(0, easyCount);
      const remaining = Math.max(
        0,
        weeklyTarget - longMeters - qualityTotal,
      );
      const perEasy = easyCount > 0 ? Math.max(2_500, roundMeters(remaining / easyCount)) : 0;

      const planned: Array<{ date: DateKey; session: Omit<PlanSession, "date"> }> = [];
      planned.push({
        date: weekDateForDay(weekStart, longDay),
        session: {
          type: "long",
          sport: "Run",
          name: "Long run",
          description: longRunDescription(template.id, "taper", false),
          durationMinutes: sessionDuration("long", longMeters, template.id, level),
          distanceMeters: longMeters,
        },
      });
      qualityDays.forEach((weekday, index) => {
        const quality = qualitySessions[index]!;
        planned.push({
          date: weekDateForDay(weekStart, weekday),
          session: {
            type: quality.name.startsWith("Intervals")
              ? "intervals"
              : "tempo",
            sport: "Run",
            name: quality.name,
            description: quality.description,
            durationMinutes: sessionDuration(
              quality.name.startsWith("Intervals") ? "intervals" : "tempo",
              quality.distanceMeters,
              template.id,
              level,
            ),
            distanceMeters: quality.distanceMeters,
          },
        });
      });
      easyDays.forEach((weekday) => {
        const meters = roundMeters(perEasy);
        planned.push({
          date: weekDateForDay(weekStart, weekday),
          session: {
            type: "easy",
            sport: "Run",
            name: "Easy run",
            description: `Relaxed running at conversational pace (RPE 3-4/10). Keep it smooth and save your energy for race day.`,
            durationMinutes: sessionDuration("easy", meters, template.id, level),
            distanceMeters: meters,
          },
        });
      });
      planned.sort((a, b) => a.date.localeCompare(b.date));
      for (const item of planned) {
        if (item.date < today) continue;
        addSession(sessions, item.date, item.session);
      }
      const targetDistanceMeters = sessions.reduce(
        (sum, session) => sum + (session.distanceMeters ?? 0),
        0,
      );
      totalSessions += sessions.length;
      weeks.push({
        weekNumber,
        startDate: weekStart < today ? today : weekStart,
        endDate: weekEnd,
        phase: "taper",
        focus: PHASE_FOCUS.taper,
        targetDistanceMeters,
        sessions,
      });
      continue;
    }

    /* Base, build, and peak weeks */
    const t =
      nonTaperWeeks <= 1 ? 0 : weekIndex / Math.max(1, nonTaperWeeks - 1);
    const isCutback = weekIndex > 0 && weekIndex % 4 === 3 && weekIndex < nonTaperWeeks - 1;
    const growthFactor = 1 + growth * t;
    const cutbackFactor = isCutback ? 0.8 : 1;
    const weeklyTarget = roundMeters(baseWeekly * growthFactor * cutbackFactor);
    const phase: PlanPhase =
      weekIndex < baseEnd ? "base" : weekIndex < buildEnd ? "build" : "peak";

    const usedWeekdays = new Set<number>([longDay]);
    const qualityPool = [2, 4, 3, 1, 5, 6, 0].filter((day) => day !== longDay);
    const qualityDays = qualityPool.slice(0, qualityCount);
    for (const day of qualityDays) usedWeekdays.add(day);
    qualityDays.sort((a, b) => weekDateForDay(weekStart, a).localeCompare(weekDateForDay(weekStart, b)));

    const [firstKind, secondKind] = qualityKinds(template.id, weekIndex);
    const kinds: QualityKind[] =
      qualityCount === 2 ? [firstKind, secondKind] : [firstKind];
    const qualityBudget = weeklyTarget * (qualityCount === 2 ? 0.44 : 0.25);
    const qualitySessions = kinds.map((kind, index) => {
      const budget =
        kinds.length === 2
          ? qualityBudget * (index === 0 ? 0.57 : 0.43)
          : qualityBudget;
      return buildQualitySession(
        kind,
        Math.max(3_200, roundMeters(budget)),
        template.id,
        level,
      );
    });
    const qualityTotal = qualitySessions.reduce(
      (sum, item) => sum + item.distanceMeters,
      0,
    );

    const longProgress = 0.55 + 0.45 * t;
    let longMeters = clamp(
      weeklyTarget * longShare,
      3_500,
      peakLong * longProgress,
    );
    if (isCutback) longMeters *= 0.8;
    longMeters = roundMeters(longMeters);

    const easyCount = Math.max(0, daysPerWeek - 1 - qualitySessions.length);
    const easyPool = [2, 3, 4, 5, 1, 6, 0].filter(
      (day) => !usedWeekdays.has(day),
    );
    const easyDays = easyPool.slice(0, easyCount);
    const remaining = Math.max(0, weeklyTarget - longMeters - qualityTotal);
    const perEasy =
      easyCount > 0 ? Math.max(2_500, roundMeters(remaining / easyCount)) : 0;

    const planned: Array<{ date: DateKey; session: Omit<PlanSession, "date"> }> = [];
    planned.push({
      date: weekDateForDay(weekStart, longDay),
      session: {
        type: "long",
        sport: "Run",
        name: "Long run",
        description: longRunDescription(template.id, phase, isCutback),
        durationMinutes: sessionDuration("long", longMeters, template.id, level),
        distanceMeters: longMeters,
      },
    });

    qualityDays.forEach((weekday, index) => {
      const quality = qualitySessions[index]!;
      const type: PlanSessionType = quality.name.startsWith("Intervals")
        ? "intervals"
        : "tempo";
      planned.push({
        date: weekDateForDay(weekStart, weekday),
        session: {
          type,
          sport: "Run",
          name: quality.name,
          description: quality.description,
          durationMinutes: sessionDuration(
            type,
            quality.distanceMeters,
            template.id,
            level,
          ),
          distanceMeters: quality.distanceMeters,
        },
      });
    });

    easyDays.forEach((weekday, index) => {
      const meters = roundMeters(perEasy);
      const withStrides =
        index === 0 &&
        weekIndex % 2 === 0 &&
        (template.id === "5k" || template.id === "10k");
      planned.push({
        date: weekDateForDay(weekStart, weekday),
        session: {
          type: "easy",
          sport: "Run",
          name: withStrides ? "Easy run + strides" : "Easy run",
          description: withStrides
            ? "Easy running at conversational pace (RPE 3-4/10). Finish with 4 × 20 s relaxed strides."
            : "Easy running at conversational pace (RPE 3-4/10). If you feel tired, slow down and keep it short.",
          durationMinutes: sessionDuration("easy", meters, template.id, level),
          distanceMeters: meters,
        },
      });
    });

    planned.sort((a, b) => a.date.localeCompare(b.date));
    const sessions: PlanSession[] = [];
    for (const item of planned) {
      if (item.date < today) continue;
      addSession(sessions, item.date, item.session);
    }
    const targetDistanceMeters = sessions.reduce(
      (sum, session) => sum + (session.distanceMeters ?? 0),
      0,
    );
    totalSessions += sessions.length;
    weeks.push({
      weekNumber,
      startDate: weekStart < today ? today : weekStart,
      endDate: weekEnd,
      phase,
      focus: isCutback
        ? "Cutback week: less volume so you absorb the training."
        : PHASE_FOCUS[phase],
      targetDistanceMeters,
      sessions,
    });
  }

  const totalDistanceMeters = weeks.reduce(
    (sum, week) => sum + week.targetDistanceMeters,
    0,
  );
  const peakWeekMeters = weeks.reduce(
    (max, week) => Math.max(max, week.targetDistanceMeters),
    0,
  );
  const notes: string[] = [
    `Plan runs ${planStartDate} to ${raceDate}.`,
    `Peak week: ${(peakWeekMeters / 1_000).toFixed(1)} km across ${daysPerWeek} days.`,
    "Cutback every fourth week and a final taper are built in. Swap an easy day for rest whenever you feel run down.",
  ];
  if (targetLabel) notes.push(`Goal time: ${targetLabel} on race day.`);
  if (delayedStart) {
    notes.push(
      `Your race is more than ${template.maxWeeks} weeks away, so this ${template.maxWeeks}-week plan starts later on ${planStartDate}.`,
    );
  }

  return {
    ok: true,
    plan: {
      templateId: template.id,
      title: `${template.name} plan · ${totalWeeks} week${totalWeeks === 1 ? "" : "s"}`,
      goalDistanceMeters: Math.round(template.distanceMeters),
      raceDate,
      startDate: planStartDate,
      weeks,
      summary: {
        totalWeeks,
        totalDistanceMeters,
        peakWeekMeters,
        sessionsPerWeek: Math.round((totalSessions / Math.max(1, totalWeeks)) * 10) / 10,
      },
      notes,
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Calendar helpers                                                           */
/* -------------------------------------------------------------------------- */

export type PlannableSession = Pick<
  PlanSession,
  "date" | "sport" | "name" | "description" | "durationMinutes" | "distanceMeters" | "type"
>;

/** Flatten plan weeks into scheduled sessions, skipping rest days. */
export function flattenPlanSessions(
  weeks: readonly Pick<PlanWeek, "sessions">[],
): PlannableSession[] {
  const sessions: PlannableSession[] = [];
  for (const week of weeks) {
    for (const session of week.sessions) {
      if (session.type === "rest") continue;
      sessions.push(session);
    }
  }
  return sessions.sort((a, b) => a.date.localeCompare(b.date));
}

export type PlanEventResult =
  | { ok: true; input: EventWriteInput }
  | { ok: false; message: string };

/** Convert one plan session into the calendar event payload. */
export function planSessionToEventInput(session: PlannableSession): PlanEventResult {
  const durationSeconds =
    session.durationMinutes !== null && session.durationMinutes > 0
      ? Math.round(session.durationMinutes * 60)
      : null;
  const distanceMeters =
    session.distanceMeters !== null && session.distanceMeters > 0
      ? Math.round(session.distanceMeters)
      : null;
  const parsed = eventWriteSchema.safeParse({
    category: "WORKOUT",
    type: session.sport,
    name: session.name.slice(0, 160),
    description: session.description.trim().slice(0, 1_000) || null,
    startDateLocal: session.date,
    endDateLocal: null,
    plannedTimeSeconds: durationSeconds,
    plannedDistanceMeters: distanceMeters,
    plannedLoad: null,
  });
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ?? "This session could not be added to the calendar.",
    };
  }
  return { ok: true, input: parsed.data };
}

/** True when the key falls on a valid day for a race plan. */
export function isPlanWeekday(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= 6;
}

/** Weekday label for a date, used by tests and UI helpers. */
export function weekdayLabel(dayKey: DateKey): string {
  return LONG_RUN_DAY_OPTIONS.find(
    (option) => option.value === weekdayOfKey(dayKey),
  )?.label ?? "";
}
