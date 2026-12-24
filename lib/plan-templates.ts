import {
  addDays,
  diffDays,
  eachDayKey,
  isValidDateKey,
  startOfWeekKey,
  weekdayOfKey,
  type DateKey,
} from "@/lib/date-keys";
import { eventWriteSchema, type EventWriteInput } from "@/lib/planning";
import { displayDistanceToMeters, type UnitSystem } from "@/lib/units";

export const PLAN_TEMPLATE_IDS = [
  "mile",
  "5k",
  "10k",
  "15k",
  "10mile",
  "half",
  "marathon",
  "50k",
  "cycling",
  "century",
  "swimming",
  "5k-swim",
  "triathlon",
  "olympic",
  "half-iron",
  "year",
] as const;
export type PlanTemplateId = (typeof PLAN_TEMPLATE_IDS)[number];

/** What the athlete wants the plan to improve. */
export const PLAN_GOALS = ["race", "distance", "speed", "threshold"] as const;
export type PlanGoal = (typeof PLAN_GOALS)[number];

export const PLAN_GOAL_OPTIONS: readonly {
  value: PlanGoal;
  label: string;
  hint: string;
}[] = [
  {
    value: "race",
    label: "Race",
    hint: "Train to peak on your race date, with a full taper and a mixed build.",
  },
  {
    value: "distance",
    label: "Distance",
    hint: "Go further with more easy volume, fewer hard days, and a longer long run.",
  },
  {
    value: "speed",
    label: "Speed",
    hint: "Get faster with weekly interval work and short, quick repetitions.",
  },
  {
    value: "threshold",
    label: "Threshold",
    hint: "Raise your threshold with longer tempo and threshold sessions each week.",
  },
];

/** Use a valid goal or fall back to race training. */
export function resolvePlanGoal(value: unknown): PlanGoal {
  return typeof value === "string" &&
    (PLAN_GOALS as readonly string[]).includes(value)
    ? (value as PlanGoal)
    : "race";
}

/** Sport family that drives session names, pacing, and race-day structure. */
export type PlanTemplateFamily = "run" | "ride" | "swim" | "tri";

/** How a plan goal changes volume, long sessions, and quality work. */
type PlanGoalSettings = {
  /** Added to weekly volume growth across the plan. */
  growthDelta: number;
  /** Added to the long-session share of weekly volume. */
  longShareDelta: number;
  /** Changes the number of quality days (always at least one). */
  qualityCountDelta: number;
  /** Which quality session comes first. */
  qualityOrder: "template" | "intervals-first" | "tempo-first";
  /** One-line summary added to the plan notes. */
  note: string;
  /** Short phrase added to week focus lines. */
  focus: string;
};

export const PLAN_GOAL_SETTINGS: Record<PlanGoal, PlanGoalSettings> = {
  race: {
    growthDelta: 0,
    longShareDelta: 0,
    qualityCountDelta: 0,
    qualityOrder: "template",
    note: "Goal: race training. Volume builds, then tapers into race week.",
    focus: "",
  },
  distance: {
    growthDelta: 0.04,
    longShareDelta: 0.06,
    qualityCountDelta: -1,
    qualityOrder: "tempo-first",
    note: "Goal: build distance. More easy volume and a longer long run build your endurance.",
    focus: "Longer easy volume and a longer long run build distance.",
  },
  speed: {
    growthDelta: 0,
    longShareDelta: -0.02,
    qualityCountDelta: 0,
    qualityOrder: "intervals-first",
    note: "Goal: get faster. Weekly interval work sharpens speed, and easy days stay easy.",
    focus: "Short, fast interval work sharpens speed.",
  },
  threshold: {
    growthDelta: 0,
    longShareDelta: -0.015,
    qualityCountDelta: 0,
    qualityOrder: "tempo-first",
    note: "Goal: raise your threshold. Tempo and threshold work builds speed you can hold.",
    focus: "Threshold work lifts the pace you can hold.",
  },
};

/** How a two-part goal time is read: "25:00" is 25 min for runs/swims, 25 h is not valid. */
export type GoalTimeFormat = "min:sec" | "hours:minutes";

export type PlanTemplate = {
  id: PlanTemplateId;
  family: PlanTemplateFamily;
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
  /** How to read a two-part goal time such as "30:00" or "3:30". */
  goalTimeFormat: GoalTimeFormat;
  /** Label for the long-session weekday picker. */
  longDayLabel: string;
  /** Label for the weekly distance field. */
  weeklyDistanceLabel: string;
  /** Suggested training days per week. */
  defaultDaysPerWeek: number;
  /** Race-day distances for triathlon plans. */
  triDistances?: {
    swimMeters: number;
    bikeMeters: number;
    runMeters: number;
  };
  /** Peak swim volume per week in metres for triathlon plans. */
  triSwimCapMeters?: number;
  /** Suggested peak long-run distance in metres for triathlon plans. */
  triPeakRunMeters?: Record<PlanLevel, number>;
};

export const PLAN_TEMPLATES: readonly PlanTemplate[] = [
  {
    id: "mile",
    family: "run",
    name: "1 Mile",
    distanceMeters: 1_609.344,
    tagline: "Sharp speed for one fast mile.",
    description:
      "Short intervals, strides, and easy miles that build leg speed and confidence for a one-mile race.",
    minWeeks: 4,
    maxWeeks: 12,
    defaultWeeks: 6,
    baseWeeklyKm: { beginner: 10, intermediate: 16, advanced: 24 },
    peakLongMeters: { beginner: 5_500, intermediate: 7_000, advanced: 8_500 },
    longRunShare: 0.3,
    targetTimeExample: "7:30",
    goalTimeFormat: "min:sec",
    longDayLabel: "Long-run day",
    weeklyDistanceLabel: "Weekly distance",
    defaultDaysPerWeek: 4,
  },
  {
    id: "5k",
    family: "run",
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
    goalTimeFormat: "min:sec",
    longDayLabel: "Long-run day",
    weeklyDistanceLabel: "Weekly distance",
    defaultDaysPerWeek: 4,
  },
  {
    id: "10k",
    family: "run",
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
    goalTimeFormat: "min:sec",
    longDayLabel: "Long-run day",
    weeklyDistanceLabel: "Weekly distance",
    defaultDaysPerWeek: 4,
  },
  {
    id: "15k",
    family: "run",
    name: "15K",
    distanceMeters: 15_000,
    tagline: "Bridge 10K fitness to 15 km.",
    description:
      "A steady long-run build with tempo and threshold work that adds endurance for 15 km.",
    minWeeks: 6,
    maxWeeks: 18,
    defaultWeeks: 10,
    baseWeeklyKm: { beginner: 25, intermediate: 36, advanced: 48 },
    peakLongMeters: { beginner: 14_000, intermediate: 18_000, advanced: 22_000 },
    longRunShare: 0.36,
    targetTimeExample: "1:15",
    goalTimeFormat: "hours:minutes",
    longDayLabel: "Long-run day",
    weeklyDistanceLabel: "Weekly distance",
    defaultDaysPerWeek: 4,
  },
  {
    id: "10mile",
    family: "run",
    name: "10 Mile",
    distanceMeters: 16_093.44,
    tagline: "Ten miles of steady strength.",
    description:
      "A long-run build with tempo and threshold sessions that peaks for 10 miles (16.1 km).",
    minWeeks: 6,
    maxWeeks: 18,
    defaultWeeks: 10,
    baseWeeklyKm: { beginner: 26, intermediate: 38, advanced: 50 },
    peakLongMeters: { beginner: 14_000, intermediate: 18_500, advanced: 22_000 },
    longRunShare: 0.37,
    targetTimeExample: "1:20",
    goalTimeFormat: "hours:minutes",
    longDayLabel: "Long-run day",
    weeklyDistanceLabel: "Weekly distance",
    defaultDaysPerWeek: 4,
  },
  {
    id: "half",
    family: "run",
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
    goalTimeFormat: "hours:minutes",
    longDayLabel: "Long-run day",
    weeklyDistanceLabel: "Weekly distance",
    defaultDaysPerWeek: 4,
  },
  {
    id: "marathon",
    family: "run",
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
    goalTimeFormat: "hours:minutes",
    longDayLabel: "Long-run day",
    weeklyDistanceLabel: "Weekly distance",
    defaultDaysPerWeek: 4,
  },
  {
    id: "50k",
    family: "run",
    name: "50K Trail",
    distanceMeters: 50_000,
    tagline: "Go long on trails and hills.",
    description:
      "A patient long-run build with tempo efforts, plenty of easy time on feet, and a three-week taper for a 50 km trail race.",
    minWeeks: 12,
    maxWeeks: 24,
    defaultWeeks: 16,
    baseWeeklyKm: { beginner: 40, intermediate: 55, advanced: 75 },
    peakLongMeters: { beginner: 28_000, intermediate: 34_000, advanced: 42_000 },
    longRunShare: 0.42,
    targetTimeExample: "5:30",
    goalTimeFormat: "hours:minutes",
    longDayLabel: "Long-run day",
    weeklyDistanceLabel: "Weekly distance",
    defaultDaysPerWeek: 5,
  },
  {
    id: "cycling",
    family: "ride",
    name: "Cycling · 100 km",
    distanceMeters: 100_000,
    tagline: "Build your engine for a century ride.",
    description:
      "Endurance rides, tempo blocks, and a long weekend ride with a taper before your 100 km goal.",
    minWeeks: 6,
    maxWeeks: 24,
    defaultWeeks: 12,
    baseWeeklyKm: { beginner: 70, intermediate: 110, advanced: 160 },
    peakLongMeters: { beginner: 60_000, intermediate: 75_000, advanced: 90_000 },
    longRunShare: 0.45,
    targetTimeExample: "3:30",
    goalTimeFormat: "hours:minutes",
    longDayLabel: "Long ride day",
    weeklyDistanceLabel: "Weekly distance",
    defaultDaysPerWeek: 4,
  },
  {
    id: "century",
    family: "ride",
    name: "Cycling · 100 mi",
    distanceMeters: 160_934.4,
    tagline: "Ride a full century (160.9 km).",
    description:
      "Endurance rides, tempo blocks, and long weekend rides with a taper before your 100-mile goal.",
    minWeeks: 8,
    maxWeeks: 24,
    defaultWeeks: 14,
    baseWeeklyKm: { beginner: 90, intermediate: 140, advanced: 200 },
    peakLongMeters: { beginner: 80_000, intermediate: 105_000, advanced: 130_000 },
    longRunShare: 0.45,
    targetTimeExample: "6:00",
    goalTimeFormat: "hours:minutes",
    longDayLabel: "Long ride day",
    weeklyDistanceLabel: "Weekly distance",
    defaultDaysPerWeek: 4,
  },
  {
    id: "swimming",
    family: "swim",
    name: "Swimming · 1.5 km",
    distanceMeters: 1_500,
    tagline: "Swim 1.5 km with a smooth, steady stroke.",
    description:
      "Technique work, timed sets, and steady endurance swims that build to 1.5 km open water.",
    minWeeks: 4,
    maxWeeks: 16,
    defaultWeeks: 8,
    baseWeeklyKm: { beginner: 2.5, intermediate: 4, advanced: 6 },
    peakLongMeters: { beginner: 1_200, intermediate: 1_500, advanced: 2_000 },
    longRunShare: 0.32,
    targetTimeExample: "30:00",
    goalTimeFormat: "min:sec",
    longDayLabel: "Long swim day",
    weeklyDistanceLabel: "Weekly distance",
    defaultDaysPerWeek: 4,
  },
  {
    id: "5k-swim",
    family: "swim",
    name: "Swimming · 5 km",
    distanceMeters: 5_000,
    tagline: "Build to a 5 km open-water swim.",
    description:
      "Technique work, timed sets, and steady endurance swims that build to 5 km.",
    minWeeks: 6,
    maxWeeks: 16,
    defaultWeeks: 10,
    baseWeeklyKm: { beginner: 5, intermediate: 8, advanced: 11 },
    peakLongMeters: { beginner: 4_000, intermediate: 5_000, advanced: 6_000 },
    longRunShare: 0.35,
    targetTimeExample: "1:30",
    goalTimeFormat: "hours:minutes",
    longDayLabel: "Long swim day",
    weeklyDistanceLabel: "Weekly distance",
    defaultDaysPerWeek: 4,
  },
  {
    id: "triathlon",
    family: "tri",
    name: "Sprint Triathlon",
    distanceMeters: 25_750,
    tagline: "Swim, bike, and run with weekly bricks.",
    description:
      "A balanced swim, bike, and run plan with a weekly brick workout to practise fast transitions before a 750 m / 20 km / 5 km sprint triathlon.",
    minWeeks: 6,
    maxWeeks: 24,
    defaultWeeks: 12,
    baseWeeklyKm: { beginner: 30, intermediate: 50, advanced: 80 },
    peakLongMeters: { beginner: 22_000, intermediate: 28_000, advanced: 35_000 },
    longRunShare: 0.34,
    targetTimeExample: "1:30",
    goalTimeFormat: "hours:minutes",
    longDayLabel: "Long ride day",
    weeklyDistanceLabel: "Weekly distance (all sports)",
    defaultDaysPerWeek: 5,
    triDistances: { swimMeters: 750, bikeMeters: 20_000, runMeters: 5_000 },
    triSwimCapMeters: 4_500,
    triPeakRunMeters: { beginner: 7_000, intermediate: 9_000, advanced: 12_000 },
  },
  {
    id: "olympic",
    family: "tri",
    name: "Olympic Triathlon",
    distanceMeters: 51_500,
    tagline: "Swim 1.5 km, bike 40 km, run 10 km.",
    description:
      "A balanced swim, bike, and run plan with weekly brick workouts to prepare for an Olympic-distance race.",
    minWeeks: 8,
    maxWeeks: 24,
    defaultWeeks: 12,
    baseWeeklyKm: { beginner: 40, intermediate: 65, advanced: 95 },
    peakLongMeters: { beginner: 45_000, intermediate: 60_000, advanced: 80_000 },
    longRunShare: 0.34,
    targetTimeExample: "2:45",
    goalTimeFormat: "hours:minutes",
    longDayLabel: "Long ride day",
    weeklyDistanceLabel: "Weekly distance (all sports)",
    defaultDaysPerWeek: 5,
    triDistances: { swimMeters: 1_500, bikeMeters: 40_000, runMeters: 10_000 },
    triSwimCapMeters: 7_000,
    triPeakRunMeters: { beginner: 10_000, intermediate: 13_000, advanced: 16_000 },
  },
  {
    id: "half-iron",
    family: "tri",
    name: "Half Ironman · 70.3",
    distanceMeters: 113_000,
    tagline: "Swim 1.9 km, bike 90 km, run 21.1 km.",
    description:
      "A full half-distance build with long rides, brick sessions, and a taper to prepare for a 70.3 race.",
    minWeeks: 12,
    maxWeeks: 30,
    defaultWeeks: 18,
    baseWeeklyKm: { beginner: 65, intermediate: 100, advanced: 150 },
    peakLongMeters: { beginner: 85_000, intermediate: 110_000, advanced: 135_000 },
    longRunShare: 0.36,
    targetTimeExample: "6:00",
    goalTimeFormat: "hours:minutes",
    longDayLabel: "Long ride day",
    weeklyDistanceLabel: "Weekly distance (all sports)",
    defaultDaysPerWeek: 5,
    triDistances: { swimMeters: 1_900, bikeMeters: 90_000, runMeters: 21_097.5 },
    triSwimCapMeters: 9_000,
    triPeakRunMeters: { beginner: 16_000, intermediate: 19_000, advanced: 22_000 },
  },
  {
    id: "year",
    family: "run",
    name: "One-year plan",
    distanceMeters: 10_000,
    tagline: "A full year of steady, goal-led training.",
    description:
      "Twelve months of base, build, peak, and taper blocks with recovery weeks and a goal day at the end.",
    minWeeks: 40,
    maxWeeks: 52,
    defaultWeeks: 52,
    baseWeeklyKm: { beginner: 24, intermediate: 34, advanced: 46 },
    peakLongMeters: { beginner: 16_000, intermediate: 21_000, advanced: 25_000 },
    longRunShare: 0.36,
    targetTimeExample: "50:00",
    goalTimeFormat: "min:sec",
    longDayLabel: "Long-run day",
    weeklyDistanceLabel: "Weekly distance",
    defaultDaysPerWeek: 4,
  },
];

export function getPlanTemplate(id: PlanTemplateId): PlanTemplate {
  return (
    PLAN_TEMPLATES.find((template) => template.id === id) ??
    PLAN_TEMPLATES.find((template) => template.id === "10k")!
  );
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
  | "strength"
  | "brick";

export type PlanSport = "Run" | "Ride" | "Swim" | "WeightTraining" | "Other";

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
  goal: PlanGoal;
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
  /** What the plan is for. Defaults to race training. */
  goal?: PlanGoal;
  raceDate: string;
  daysPerWeek: string;
  /** Current weekly distance in the athlete's display units. */
  weeklyDistance: string;
  level: PlanLevel;
  /** Optional goal time, such as "50:00" for a 10K or "3:45" for a marathon. */
  targetTime: string;
  /** 0 = Sunday, 1 = Monday, ... 6 = Saturday. */
  longRunDay: string;
  /** Optional race name shown in the plan title. */
  raceName?: string;
  /** Add one short strength and mobility session each week. */
  includeStrength?: boolean;
};

export type PlanFormField =
  | "raceDate"
  | "daysPerWeek"
  | "weeklyDistance"
  | "level"
  | "targetTime"
  | "longRunDay"
  | "raceName";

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

/** Week focus line that matches the sport instead of assuming running. */
function phaseFocus(family: PlanTemplateFamily, phase: PlanPhase): string {
  if (family === "run") return PHASE_FOCUS[phase];
  if (phase === "base") {
    if (family === "ride") {
      return "Build an aerobic base with relaxed easy rides.";
    }
    if (family === "swim") {
      return "Build technique and relaxed endurance in the pool.";
    }
    return "Build a balanced aerobic base across swim, bike, and run.";
  }
  if (phase === "build") {
    if (family === "ride") {
      return "Add steady tempo work while the long ride grows.";
    }
    if (family === "swim") {
      return "Add timed sets while the long swim grows.";
    }
    return "Add steady volume and weekly brick work.";
  }
  if (phase === "peak") {
    if (family === "ride") {
      return "Peak ride volume with race-specific efforts.";
    }
    if (family === "swim") {
      return "Peak swim volume with goal-pace sets.";
    }
    return "Peak volume with sharp brick transitions.";
  }
  return PHASE_FOCUS[phase];
}

/* -------------------------------------------------------------------------- */
/* Goal time helpers                                                          */
/* -------------------------------------------------------------------------- */

const GOAL_TIME_RANGES: Record<PlanTemplateId, { min: number; max: number }> = {
  mile: { min: 4 * 60, max: 15 * 60 },
  "5k": { min: 11 * 60, max: 90 * 60 },
  "10k": { min: 24 * 60, max: 150 * 60 },
  "15k": { min: 45 * 60, max: 150 * 60 },
  "10mile": { min: 50 * 60, max: 3 * 3_600 },
  half: { min: 55 * 60, max: 4 * 3_600 },
  marathon: { min: 2 * 3_600, max: 8 * 3_600 },
  "50k": { min: 3 * 3_600, max: 12 * 3_600 },
  cycling: { min: 2 * 3_600, max: 8 * 3_600 },
  century: { min: 3 * 3_600, max: 12 * 3_600 },
  swimming: { min: 15 * 60, max: 90 * 60 },
  "5k-swim": { min: 45 * 60, max: 5 * 3_600 },
  triathlon: { min: 45 * 60, max: 4 * 3_600 },
  olympic: { min: 90 * 60, max: 6 * 3_600 },
  "half-iron": { min: 3 * 3_600, max: 12 * 3_600 },
  year: { min: 25 * 60, max: 2 * 3_600 },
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
    if (template.goalTimeFormat === "min:sec") {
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
    goal: "race",
    raceDate,
    daysPerWeek: String(template.defaultDaysPerWeek),
    weeklyDistance: String(weeklyDisplay),
    level: "intermediate",
    targetTime: "",
    longRunDay: "0",
    raceName: "",
    includeStrength: false,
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

type RunTemplateId =
  | "mile"
  | "5k"
  | "10k"
  | "15k"
  | "10mile"
  | "half"
  | "marathon"
  | "50k";

const TEMPLATE_RACE_PACE: Record<RunTemplateId, Record<PlanLevel, number>> = {
  mile: { beginner: 5.8, intermediate: 5.0, advanced: 4.3 },
  "5k": { beginner: 5.7, intermediate: 5.0, advanced: 4.4 },
  "10k": { beginner: 6.2, intermediate: 5.5, advanced: 4.9 },
  "15k": { beginner: 6.3, intermediate: 5.6, advanced: 5.0 },
  "10mile": { beginner: 6.4, intermediate: 5.7, advanced: 5.1 },
  half: { beginner: 6.8, intermediate: 6.0, advanced: 5.3 },
  marathon: { beginner: 7.6, intermediate: 6.7, advanced: 6.0 },
  "50k": { beginner: 8.2, intermediate: 7.4, advanced: 6.6 },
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
  const base =
    templateId === "50k"
      ? 7.4
      : templateId === "marathon"
        ? 6.9
        : templateId === "half" || templateId === "10mile"
          ? 6.7
          : 6.5;
  return base + EASY_PACE_ADJUST[level];
}

function racePace(templateId: PlanTemplateId, level: PlanLevel): number {
  const table = TEMPLATE_RACE_PACE[templateId as RunTemplateId];
  return table ? table[level] : 6.5 + EASY_PACE_ADJUST[level];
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
  goal: PlanGoal = "race",
): {
  type: PlanSessionType;
  name: string;
  description: string;
  distanceMeters: number;
} {
  const adj = EASY_PACE_ADJUST[level];
  if (kind === "intervals") {
    const speed = goal === "speed";
    const repMeters = budgetMeters < 4_500 ? (speed ? 200 : 400) : budgetMeters < 7_000 ? 800 : speed ? 600 : 1_000;
    const workBudget = Math.max(1_200, budgetMeters - 1_800);
    const reps = clamp(
      Math.round(workBudget / (repMeters + 200)),
      speed ? 5 : 4,
      speed ? 12 : 10,
    );
    const recovery = repMeters >= 1_000 ? "2-3 min" : "90 s";
    const distanceMeters = roundMeters(1_800 + reps * (repMeters + 150));
    return {
      type: "intervals",
      name: `Intervals · ${reps} × ${formatRepDistance(repMeters)}`,
      description: speed
        ? `Warm up 12 min easy with 4 × 20 s strides. Main set: ${reps} × ${formatRepDistance(
            repMeters,
          )} at a fast, controlled effort (RPE 8/10), quick and relaxed, with ${recovery} easy jog between reps. Cool down 10 min easy.`
        : `Warm up 12 min easy with 4 × 20 s strides. Main set: ${reps} × ${formatRepDistance(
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
      type: "tempo",
      name: `Marathon-pace run · ${minutes} min`,
      description: `Warm up 10 min easy. Run ${minutes} min at goal marathon pace (RPE 6-7/10, steady and controlled), then cool down 10 min easy.`,
      distanceMeters,
    };
  }

  const threshold = goal === "threshold";
  const tempoMeters = clamp(budgetMeters - 2_000, 1_500, 8_000);
  const tempoPace = easyPace(templateId, level) - 1.6 + adj * 0;
  const minutes = clamp(
    Math.round((tempoMeters / 1_000) * tempoPace),
    threshold ? 20 : 15,
    threshold ? 50 : 45,
  );
  const distanceMeters = roundMeters(2_000 + (minutes / tempoPace) * 1_000);
  return {
    type: "tempo",
    name: threshold
      ? `Threshold run · ${minutes} min`
      : `Tempo run · ${minutes} min`,
    description: threshold
      ? `Warm up 10 min easy, then ${minutes} min at threshold effort (RPE 7-8/10, hard but sustainable, you can say a few words at a time), then cool down 10 min easy.`
      : `Warm up 10 min easy, then ${minutes} min at a comfortably hard tempo effort (RPE 7/10, you can speak in short phrases), then cool down 10 min easy.`,
    distanceMeters,
  };
}

function qualityKinds(
  templateId: PlanTemplateId,
  weekIndex: number,
  goal: PlanGoal = "race",
): [QualityKind, QualityKind] {
  const order = PLAN_GOAL_SETTINGS[goal].qualityOrder;
  if (order === "intervals-first") return ["intervals", "tempo"];
  if (order === "tempo-first") return ["tempo", "intervals"];
  if (templateId === "marathon") {
    const cycle: QualityKind[] = ["tempo", "intervals", "marathon-pace"];
    return [cycle[weekIndex % 3]!, cycle[(weekIndex + 1) % 3]!];
  }
  if (templateId === "half") {
    return weekIndex % 2 === 0 ? ["tempo", "intervals"] : ["intervals", "tempo"];
  }
  return weekIndex % 2 === 0 ? ["intervals", "tempo"] : ["tempo", "intervals"];
}

/** Week focus line with the goal phrase added. */
function planWeekFocus(
  family: PlanTemplateFamily,
  phase: PlanPhase,
  goal: PlanGoal,
): string {
  const base = family === "run" ? PHASE_FOCUS[phase] : phaseFocus(family, phase);
  const extra = PLAN_GOAL_SETTINGS[goal].focus;
  return extra ? `${base} ${extra}` : base;
}

/** Plan title that reads well when the template name already ends in "plan". */
function planTitleFor(template: PlanTemplate, totalWeeks: number): string {
  const base = /\bplan$/i.test(template.name)
    ? template.name
    : `${template.name} plan`;
  return `${base} · ${totalWeeks} week${totalWeeks === 1 ? "" : "s"}`;
}

/** Name of the final day for a template. One-year plans end with a goal day. */
function finalDayName(template: PlanTemplate): string {
  return template.id === "year" ? "Goal day" : `${template.name} race day`;
}

function delayedStartNote(template: PlanTemplate, planStartDate: DateKey): string {
  const target = template.id === "year" ? "goal date" : "race";
  return `Your ${target} is more than ${template.maxWeeks} weeks away, so this ${template.maxWeeks}-week plan starts later on ${planStartDate}.`;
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
  if (templateId === "50k") {
    if (phase === "peak") {
      return "Your longest trail run. Practise hiking steep climbs, fueling early and often, and keeping the effort easy on the flats.";
    }
    return "Easy trail long run at conversational effort (RPE 4/10). Walk steep climbs and practise race fuel and fluids.";
  }
  if (phase === "peak") {
    if (templateId === "marathon") {
      return "Your key long run. Keep the first half relaxed, then hold goal marathon pace for the final 20 min if you feel strong. Practice race fuel and fluids.";
    }
    if (
      templateId === "mile" ||
      templateId === "5k" ||
      templateId === "10k" ||
      templateId === "15k" ||
      templateId === "10mile"
    ) {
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

type PlanBuildContext = {
  template: PlanTemplate;
  goal: PlanGoal;
  raceDate: DateKey;
  today: DateKey;
  daysPerWeek: number;
  level: PlanLevel;
  targetSeconds: number | null;
  targetLabel: string | null;
  planStartWeek: DateKey;
  planStartDate: DateKey;
  totalWeeks: number;
  delayedStart: boolean;
  baseWeekly: number;
  growth: number;
  taperWeeks: number;
  nonTaperWeeks: number;
  baseEnd: number;
  buildEnd: number;
  longDay: number;
};

type SportPlanSport = "Ride" | "Swim";
type SportQualityKind = "tempo" | "intervals";

function formatKmShort(meters: number): string {
  const km = meters / 1_000;
  return `${Number.isInteger(km) ? km : km.toFixed(1)} km`;
}

function roundToStep(value: number, step: number): number {
  return Math.max(step, Math.round(value / step) * step);
}

function addDaysOffset(weekday: number, offset: number): number {
  return (weekday + offset + 7) % 7;
}

/* -------------------------------------------------------------------------- */
/* Cycling and swimming plans                                                 */
/* -------------------------------------------------------------------------- */

function sportEasyPace(sport: SportPlanSport, level: PlanLevel): number {
  if (sport === "Ride") {
    return level === "beginner" ? 2.35 : level === "advanced" ? 1.95 : 2.15;
  }
  return level === "beginner" ? 28 : level === "advanced" ? 22 : 25;
}

function sportRacePace(sport: SportPlanSport, level: PlanLevel): number {
  if (sport === "Ride") {
    return level === "beginner" ? 2.2 : level === "advanced" ? 1.85 : 2.0;
  }
  return level === "beginner" ? 26 : level === "advanced" ? 20.5 : 23;
}

function sportSessionDuration(
  sport: SportPlanSport,
  type: PlanSessionType,
  meters: number,
  level: PlanLevel,
): number {
  if (meters <= 0) return 0;
  const easy = sportEasyPace(sport, level);
  const isRide = sport === "Ride";
  let pace = easy;
  if (type === "tempo") pace = easy - (isRide ? 0.22 : 2.2);
  else if (type === "intervals") pace = easy - (isRide ? 0.32 : 2.8);
  else if (type === "race") pace = sportRacePace(sport, level);
  else if (type === "long") pace = easy + 0.08;
  return Math.max(10, Math.round((meters / 1_000) * pace));
}

function buildSportQualitySession(
  kind: SportQualityKind,
  budgetMeters: number,
  sport: SportPlanSport,
  level: PlanLevel,
): { name: string; description: string; distanceMeters: number; type: PlanSessionType } {
  const easy = sportEasyPace(sport, level);

  if (sport === "Ride") {
    if (kind === "intervals") {
      const workMinutes = clamp(
        Math.round((Math.max(budgetMeters, 15_000) / 1_000) * easy * 0.42),
        16,
        36,
      );
      const reps = workMinutes >= 28 ? 5 : 4;
      const repMinutes = Math.max(3, Math.round(workMinutes / reps));
      const totalMinutes = reps * repMinutes + 25 + reps * 3;
      const distanceMeters = roundMeters(
        (totalMinutes / (easy - 0.28)) * 1_000,
      );
      return {
        type: "intervals",
        name: `Intervals · ${reps} × ${repMinutes} min`,
        description: `Warm up 15 min easy. Main set: ${reps} × ${repMinutes} min at a hard but controlled effort (RPE 8/10, 90-95% FTP) with 3 min easy spinning between reps. Cool down 10 min easy.`,
        distanceMeters,
      };
    }
    const tempoMinutes = clamp(
      Math.round((Math.max(budgetMeters, 20_000) / 1_000) * easy * 0.5),
      20,
      60,
    );
    return {
      type: "tempo",
      name: `Tempo ride · ${tempoMinutes} min`,
      description: `Warm up 10 min easy, then ${tempoMinutes} min at a steady tempo effort (RPE 7/10, 85-90% FTP) on a quiet road or trainer, then cool down 10 min easy.`,
      distanceMeters: roundMeters(
        ((tempoMinutes + 20) / (easy - 0.2)) * 1_000,
      ),
    };
  }

  if (kind === "intervals") {
    const mainMeters = Math.max(400, roundToStep((budgetMeters * 0.65) - 500, 50));
    const repMeters = mainMeters >= 1_000 ? 200 : 100;
    const reps = clamp(Math.round(mainMeters / repMeters), 4, 10);
    const totalMeters = 500 + reps * repMeters;
    return {
      type: "intervals",
      name: `Swim intervals · ${reps} × ${repMeters} m`,
      description: `Warm up 300 m easy with technique drills. Main set: ${reps} × ${repMeters} m at a hard but controlled effort (RPE 8/10) with 20 s rest between reps. Cool down 200 m easy.`,
      distanceMeters: totalMeters,
    };
  }
  const mainMeters = Math.max(300, roundToStep(budgetMeters * 0.65, 50));
  const blocks = Math.max(2, Math.min(6, Math.round(mainMeters / 200)));
  const repMeters = Math.max(50, roundToStep(mainMeters / blocks, 50));
  return {
    type: "tempo",
    name: `Swim tempo · ${blocks} × ${repMeters} m`,
    description: `Warm up 300 m easy with drills. Main set: ${blocks} × ${repMeters} m at a comfortably hard tempo effort (RPE 7/10) with 20 s rest between reps. Cool down 200 m easy.`,
    distanceMeters: 500 + blocks * repMeters,
  };
}

function sportLongDescription(
  sport: SportPlanSport,
  phase: PlanPhase,
  isCutback: boolean,
): string {
  if (phase === "taper") {
    return sport === "Ride"
      ? "Shorter easy ride to stay sharp while fatigue clears. Keep the effort light and the legs fresh."
      : "Shorter easy swim to stay sharp while fatigue clears. Keep the stroke long and relaxed.";
  }
  if (isCutback) {
    return sport === "Ride"
      ? "Cutback week: keep this ride easy and short so the body absorbs the last block of training."
      : "Cutback week: keep this swim easy and short so the body absorbs the last block of training.";
  }
  if (phase === "peak") {
    return sport === "Ride"
      ? "Your key long ride. Keep the effort steady, practise race fueling, and finish with 10 min at goal race pace if you feel strong."
      : "Your longest swim. Keep the stroke long and relaxed, and practise sighting every 6 to 8 strokes.";
  }
  return sport === "Ride"
    ? "Easy, steady long ride at conversational effort (RPE 4/10). Practise hydration and fueling."
    : "Easy, steady long swim at conversational effort (RPE 4/10). Focus on rhythm, breathing, and technique.";
}

function buildPlanResult(
  ctx: PlanBuildContext,
  weeks: PlanWeek[],
  totalSessions: number,
  trainingNote: string,
): PlanBuildResult {
  const { template, goal, targetLabel, daysPerWeek, delayedStart, planStartDate, raceDate, totalWeeks } = ctx;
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
    PLAN_GOAL_SETTINGS[goal].note,
    `Peak week: ${(peakWeekMeters / 1_000).toFixed(1)} km across ${daysPerWeek} days.`,
    trainingNote,
  ];
  if (targetLabel) {
    notes.push(
      `Goal time: ${targetLabel} on ${template.id === "year" ? "goal day" : "race day"}.`,
    );
  }
  if (delayedStart) notes.push(delayedStartNote(template, planStartDate));
  return {
    ok: true,
    plan: {
      templateId: template.id,
      goal,
      title: planTitleFor(template, totalWeeks),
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

/**
 * Apply the optional plan extras after the base schedule is built: an
 * optional race name in the title and one short strength and mobility
 * session each week. Strength sessions do not add distance.
 */
function applyPlanOptions(
  result: PlanBuildResult,
  raceName: string,
  includeStrength: boolean,
): PlanBuildResult {
  if (!result.ok) return result;
  const plan = result.plan;
  let weeks = plan.weeks;
  let addedStrength = 0;

  if (includeStrength) {
    weeks = plan.weeks.map((week) => {
      if (week.phase === "race" || week.sessions.length === 0) return week;
      const used = new Set(week.sessions.map((session) => session.date));
      const day = eachDayKey(week.startDate, week.endDate).find(
        (candidate) => !used.has(candidate),
      );
      if (!day) return week;
      addedStrength += 1;
      const session: PlanSession = {
        date: day,
        type: "strength",
        sport: "WeightTraining",
        name: "Strength & mobility",
        description:
          week.phase === "taper"
            ? "20 min light strength and mobility: bodyweight squats, hip mobility, calf raises, and core. Keep it easy before race day."
            : "30 min general strength: squats, hip hinges, single-leg work, calf raises, core, and mobility. Stop 2-3 reps before failure and keep the effort easy on hard training days.",
        durationMinutes: week.phase === "taper" ? 20 : 30,
        distanceMeters: null,
      };
      return {
        ...week,
        sessions: [...week.sessions, session].sort((a, b) =>
          a.date.localeCompare(b.date),
        ),
      };
    });
  }

  const totalSessions = weeks.reduce(
    (sum, week) => sum + week.sessions.length,
    0,
  );
  const notes = [...plan.notes];
  if (addedStrength > 0) {
    notes.push(
      `Includes ${addedStrength} short strength and mobility session${
        addedStrength === 1 ? "" : "s"
      }, one each week.`,
    );
  }
  const trimmedName = raceName.trim();
  const title = trimmedName
    ? `${trimmedName} plan · ${plan.summary.totalWeeks} week${
        plan.summary.totalWeeks === 1 ? "" : "s"
      }`
    : plan.title;

  return {
    ok: true,
    plan: {
      ...plan,
      title,
      weeks,
      notes,
      summary: {
        ...plan.summary,
        sessionsPerWeek:
          Math.round(
            (totalSessions / Math.max(1, plan.summary.totalWeeks)) * 10,
          ) / 10,
      },
    },
  };
}

function buildSingleSportPlan(ctx: PlanBuildContext): PlanBuildResult {
  const {
    template,
    goal,
    raceDate,
    today,
    daysPerWeek,
    level,
    targetSeconds,
    targetLabel,
    planStartWeek,
    totalWeeks,
    baseWeekly,
    growth,
    taperWeeks,
    nonTaperWeeks,
    baseEnd,
    buildEnd,
    longDay,
  } = ctx;
  const sport: SportPlanSport = template.family === "ride" ? "Ride" : "Swim";
  const goalSettings = PLAN_GOAL_SETTINGS[goal];
  const qualityCount = Math.max(
    1,
    (daysPerWeek >= 5 ? 2 : 1) + goalSettings.qualityCountDelta,
  );
  const peakLong = template.peakLongMeters[level];
  const longShare = clamp(
    template.longRunShare + goalSettings.longShareDelta,
    0.24,
    0.52,
  );
  const minLong = sport === "Ride" ? 15_000 : 800;
  const minEasy = sport === "Ride" ? 8_000 : 600;
  const minQualityBudget = sport === "Ride" ? 15_000 : 1_200;
  const easyName = sport === "Ride" ? "Easy spin" : "Easy swim";
  const longName = sport === "Ride" ? "Long ride" : "Long swim";
  const weeks: PlanWeek[] = [];
  let totalSessions = 0;

  for (let weekIndex = 0; weekIndex < totalWeeks; weekIndex += 1) {
    const weekStart = addDays(planStartWeek, weekIndex * 7);
    const weekEnd = addDays(weekStart, 6);
    const weekNumber = weekIndex + 1;

    if (weekIndex === totalWeeks - 1) {
      /* Race week: short shakeouts, then race day */
      const sessions: PlanSession[] = [];
      const raceMeters = Math.round(template.distanceMeters);
      const raceDuration =
        targetSeconds !== null
          ? Math.round(targetSeconds / 60)
          : Math.round((raceMeters / 1_000) * sportRacePace(sport, level));
      const shakeoutCount = daysPerWeek >= 5 ? 2 : 1;
      const shakeoutDays = [3, 5, 2, 4, 6];
      const shakeoutMeters = sport === "Ride" ? 20_000 : 600;
      let added = 0;
      for (const weekday of shakeoutDays) {
        if (added >= shakeoutCount) break;
        const date = weekDateForDay(weekStart, weekday);
        if (date < today) continue;
        if (diffDays(raceDate, date) < 2) continue;
        addSession(sessions, date, {
          type: "easy",
          sport,
          name: sport === "Ride" ? "Pre-race spin" : "Pre-race swim",
          description:
            sport === "Ride"
              ? "30-40 min very easy spin with 3 × 1 min relaxed efforts at race pace. Keep the legs fresh and stop early if anything feels off."
              : "15-20 min very easy swim with a few relaxed accelerations. Keep the stroke long and stop early if anything feels tired.",
          durationMinutes: sportSessionDuration(sport, "easy", shakeoutMeters, level),
          distanceMeters: shakeoutMeters,
        });
        added += 1;
      }
      addSession(sessions, raceDate, {
        type: "race",
        sport,
        name: `${template.name} race day`,
        description: `Race day! ${template.name}${
          targetLabel ? ` — target time ${targetLabel}` : ""
        }. ${
          sport === "Ride"
            ? "Ride within yourself early, hold a steady effort, and save something for the final 20 km."
            : "Start smooth, settle into your rhythm, and stay long through the final 400 m."
        }`,
        durationMinutes: raceDuration,
        distanceMeters: raceMeters,
      });
      const filtered = sessions
        .filter((session) => session.date >= today)
        .sort((a, b) => a.date.localeCompare(b.date));
      totalSessions += filtered.length;
      weeks.push({
        weekNumber,
        startDate: weekStart < today ? today : weekStart,
        endDate: raceDate,
        phase: "race",
        focus: PHASE_FOCUS.race,
        targetDistanceMeters: filtered.reduce((sum, session) => sum + (session.distanceMeters ?? 0), 0),
        sessions: filtered,
      });
      continue;
    }

    let phase: PlanPhase;
    let weeklyTarget: number;
    let longMeters: number;
    let focus: string;
    let isCutback = false;

    if (weekIndex >= nonTaperWeeks) {
      const taperIndex = weekIndex - nonTaperWeeks;
      const taperSeq = [0.8, 0.65, 0.5];
      const factor = taperSeq[taperSeq.length - taperWeeks + taperIndex] ?? 0.65;
      phase = "taper";
      weeklyTarget = roundMeters(baseWeekly * factor * (1 + growth));
      longMeters = roundMeters(
        clamp(
          weeklyTarget * longShare * (taperIndex === 0 ? 0.8 : 0.62),
          minLong,
          peakLong * (taperIndex === 0 ? 0.72 : 0.5),
        ),
      );
      focus = PHASE_FOCUS.taper;
    } else {
      const t = nonTaperWeeks <= 1 ? 0 : weekIndex / Math.max(1, nonTaperWeeks - 1);
      isCutback = weekIndex > 0 && weekIndex % 4 === 3 && weekIndex < nonTaperWeeks - 1;
      weeklyTarget = roundMeters(baseWeekly * (1 + growth * t) * (isCutback ? 0.8 : 1));
      phase = weekIndex < baseEnd ? "base" : weekIndex < buildEnd ? "build" : "peak";
      let longValue = clamp(weeklyTarget * longShare, minLong, peakLong * (0.55 + 0.45 * t));
      if (isCutback) longValue *= 0.8;
      longMeters = roundMeters(longValue);
      focus = isCutback
        ? "Cutback week: less volume so you absorb the training."
        : planWeekFocus(template.family, phase, goal);
    }

    const planned = buildSingleSportWeek({
      template,
      goal,
      level,
      daysPerWeek,
      longDay,
      weekStart,
      weekIndex,
      phase,
      isCutback,
      weeklyTarget,
      longMeters,
      sport,
      qualityCount,
      minEasy,
      minQualityBudget,
      easyName,
      longName,
    });
    const sessions: PlanSession[] = [];
    for (const item of planned) {
      if (item.date < today) continue;
      addSession(sessions, item.date, item.session);
    }
    totalSessions += sessions.length;
    weeks.push({
      weekNumber,
      startDate: weekStart < today ? today : weekStart,
      endDate: weekEnd,
      phase,
      focus,
      targetDistanceMeters: sessions.reduce((sum, session) => sum + (session.distanceMeters ?? 0), 0),
      sessions,
    });
  }

  return buildPlanResult(
    ctx,
    weeks,
    totalSessions,
    "Cutback every fourth week and a final taper are built in. Swap a session for rest whenever you feel run down.",
  );
}

function buildSingleSportWeek({
  template,
  goal,
  level,
  daysPerWeek,
  longDay,
  weekStart,
  weekIndex,
  phase,
  isCutback,
  weeklyTarget,
  longMeters,
  sport,
  qualityCount,
  minEasy,
  minQualityBudget,
  easyName,
  longName,
}: {
  template: PlanTemplate;
  goal: PlanGoal;
  level: PlanLevel;
  daysPerWeek: number;
  longDay: number;
  weekStart: DateKey;
  weekIndex: number;
  phase: PlanPhase;
  isCutback: boolean;
  weeklyTarget: number;
  longMeters: number;
  sport: SportPlanSport;
  qualityCount: number;
  minEasy: number;
  minQualityBudget: number;
  easyName: string;
  longName: string;
}): Array<{ date: DateKey; session: Omit<PlanSession, "date"> }> {
  const usedWeekdays = new Set<number>([longDay]);
  const qualityPool = [2, 4, 3, 1, 5, 6, 0].filter((day) => day !== longDay);
  const qualityDays = qualityPool.slice(0, qualityCount);
  for (const day of qualityDays) usedWeekdays.add(day);
  qualityDays.sort((a, b) =>
    weekDateForDay(weekStart, a).localeCompare(weekDateForDay(weekStart, b)),
  );
  const rawKinds = qualityKinds(template.id, weekIndex, goal);
  const kinds: SportQualityKind[] =
    qualityCount === 2
      ? [rawKinds[0] === "intervals" ? "intervals" : "tempo", rawKinds[1] === "intervals" ? "intervals" : "tempo"]
      : [rawKinds[0] === "intervals" ? "intervals" : "tempo"];
  const qualityBudget = weeklyTarget * (qualityCount === 2 ? 0.42 : phase === "taper" ? 0.24 : 0.25);
  const qualitySessions = kinds.map((kind, index) => {
    const budget =
      kinds.length === 2
        ? qualityBudget * (index === 0 ? 0.57 : 0.43)
        : qualityBudget;
    return buildSportQualitySession(
      kind,
      Math.max(minQualityBudget, roundMeters(budget)),
      sport,
      level,
    );
  });
  const qualityTotal = qualitySessions.reduce((sum, item) => sum + item.distanceMeters, 0);
  const easyCount = Math.max(0, daysPerWeek - 1 - qualitySessions.length);
  const easyPool = [2, 3, 4, 5, 1, 6, 0].filter((day) => !usedWeekdays.has(day));
  const easyDays = easyPool.slice(0, easyCount);
  const remaining = Math.max(0, weeklyTarget - longMeters - qualityTotal);
  const perEasy = easyCount > 0 ? Math.max(minEasy, roundMeters(remaining / easyCount)) : 0;
  const planned: Array<{ date: DateKey; session: Omit<PlanSession, "date"> }> = [];
  planned.push({
    date: weekDateForDay(weekStart, longDay),
    session: {
      type: "long",
      sport,
      name: longName,
      description: sportLongDescription(sport, phase, isCutback),
      durationMinutes: sportSessionDuration(sport, "long", longMeters, level),
      distanceMeters: longMeters,
    },
  });
  qualityDays.forEach((weekday, index) => {
    const quality = qualitySessions[index]!;
    planned.push({
      date: weekDateForDay(weekStart, weekday),
      session: {
        type: quality.type,
        sport,
        name: quality.name,
        description: quality.description,
        durationMinutes: sportSessionDuration(sport, quality.type, quality.distanceMeters, level),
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
        sport,
        name: easyName,
        description:
          sport === "Ride"
            ? "Relaxed spinning at conversational effort (RPE 3-4/10). Keep the cadence smooth and save your energy for the key sessions."
            : "Relaxed swimming at conversational effort (RPE 3-4/10). Focus on a long stroke, steady breathing, and good body position.",
        durationMinutes: sportSessionDuration(sport, "easy", meters, level),
        distanceMeters: meters,
      },
    });
  });
  planned.sort((a, b) => a.date.localeCompare(b.date));
  return planned;
}

/* -------------------------------------------------------------------------- */
/* Triathlon plans with weekly brick sessions                                 */
/* -------------------------------------------------------------------------- */

function triPace(sport: "swim" | "ride" | "run", level: PlanLevel): number {
  if (sport === "swim") return level === "beginner" ? 28 : level === "advanced" ? 22 : 25;
  if (sport === "ride") return level === "beginner" ? 2.35 : level === "advanced" ? 1.95 : 2.15;
  return level === "beginner" ? 6.7 : level === "advanced" ? 5.6 : 6.1;
}

function triSwimSession(
  meters: number,
  style: "technique" | "intervals" | "endurance",
  level: PlanLevel,
  phase: PlanPhase,
): { type: PlanSessionType; name: string; description: string; distanceMeters: number; durationMinutes: number } {
  const pace = triPace("swim", level);
  const desired = Math.max(600, roundToStep(meters, 50));
  if (style === "technique") {
    const main = Math.max(200, desired - 400);
    const total = 400 + main;
    return {
      type: "easy",
      name: `Swim technique · ${total} m`,
      description: `Warm up 200 m easy. Main set: ${main} m of drills and relaxed laps (catch-up, fingertip drag, pull buoy) with 20 s rest every 50 m. Cool down 200 m easy.`,
      distanceMeters: total,
      durationMinutes: Math.max(15, Math.round((total / 1_000) * pace)),
    };
  }
  if (style === "intervals") {
    const main = Math.max(400, roundToStep(desired - 500, 50));
    const repMeters = main >= 1_000 ? 200 : 100;
    const reps = clamp(Math.round(main / repMeters), 4, 10);
    const total = 500 + reps * repMeters;
    return {
      type: "intervals",
      name: `Swim intervals · ${reps} × ${repMeters} m`,
      description: `Warm up 300 m easy with drills. Main set: ${reps} × ${repMeters} m at a hard but controlled effort (RPE 8/10) with 20 s rest between reps. Cool down 200 m easy.`,
      distanceMeters: total,
      durationMinutes: Math.max(15, Math.round((total / 1_000) * pace - 1)),
    };
  }
  const main = Math.max(300, roundToStep(desired - 500, 100));
  const total = 500 + main;
  return {
    type: "easy",
    name: `Swim endurance · ${total} m`,
    description:
      phase === "taper"
        ? `Short steady swim to stay sharp. Warm up 300 m easy, then ${main} m at a relaxed tempo effort with 20 s rest every 200 m. Cool down 200 m easy.`
        : `Warm up 300 m easy. Main set: ${main} m steady at conversational effort (RPE 4-5/10) with 20 s rest every 200 m. Cool down 200 m easy.`,
    distanceMeters: total,
    durationMinutes: Math.max(15, Math.round((total / 1_000) * pace)),
  };
}

function buildTriathlonPlan(ctx: PlanBuildContext): PlanBuildResult {
  const {
    template,
    goal,
    raceDate,
    today,
    daysPerWeek,
    level,
    targetSeconds,
    targetLabel,
    planStartWeek,
    totalWeeks,
    baseWeekly,
    growth,
    taperWeeks,
    nonTaperWeeks,
    baseEnd,
    buildEnd,
    longDay,
  } = ctx;
  const peakLong = template.peakLongMeters[level];
  const peakLongRun =
    template.triPeakRunMeters?.[level] ??
    (level === "beginner" ? 7_000 : level === "advanced" ? 12_000 : 9_000);
  const triRace = template.triDistances ?? {
    swimMeters: 750,
    bikeMeters: 20_000,
    runMeters: 5_000,
  };
  const triRaceText = `${triRace.swimMeters >= 1_000 ? formatKmShort(triRace.swimMeters) : `${triRace.swimMeters} m`} swim, ${formatKmShort(triRace.bikeMeters)} bike, ${formatKmShort(triRace.runMeters)} run`;
  const ridePace = triPace("ride", level);
  const runPace = triPace("run", level);
  const weeks: PlanWeek[] = [];
  let totalSessions = 0;

  for (let weekIndex = 0; weekIndex < totalWeeks; weekIndex += 1) {
    const weekStart = addDays(planStartWeek, weekIndex * 7);
    const weekEnd = addDays(weekStart, 6);
    const weekNumber = weekIndex + 1;

    if (weekIndex === totalWeeks - 1) {
      /* Race week: short shakeouts, then race day */
      const sessions: PlanSession[] = [];
      const raceMeters = Math.round(template.distanceMeters);
      const estimatedMinutes = Math.round(
        (triRace.swimMeters / 1_000) * triPace("swim", level) +
          (triRace.bikeMeters / 1_000) * ridePace +
          (triRace.runMeters / 1_000) * runPace,
      );
      const raceDuration =
        targetSeconds !== null
          ? Math.round(targetSeconds / 60)
          : Math.max(60, estimatedMinutes);
      const shakeoutCount = daysPerWeek >= 5 ? 2 : 1;
      const shakeoutDays = [3, 5, 2, 4, 6];
      let added = 0;
      for (const weekday of shakeoutDays) {
        if (added >= shakeoutCount) break;
        const date = weekDateForDay(weekStart, weekday);
        if (date < today) continue;
        if (diffDays(raceDate, date) < 2) continue;
        if (added === 0) {
          addSession(sessions, date, {
            type: "easy",
            sport: "Swim",
            name: "Pre-race swim",
            description: "15 min very easy swim with a few relaxed accelerations. Keep the stroke long and stop early if anything feels tired.",
            durationMinutes: 15,
            distanceMeters: 600,
          });
        } else {
          addSession(sessions, date, {
            type: "easy",
            sport: "Ride",
            name: "Pre-race spin",
            description: "25 min very easy spin with 3 × 1 min relaxed efforts at race pace. Check your bike and keep the legs fresh.",
            durationMinutes: 25,
            distanceMeters: 10_000,
          });
        }
        added += 1;
      }
      addSession(sessions, raceDate, {
        type: "race",
        sport: "Other",
        name: `${template.name} race day`,
        description: `Race day! ${template.name} — ${triRaceText}${
          targetLabel ? `, target time ${targetLabel}` : ""
        }. Set up a calm T1, settle into your rhythm, and finish the run strong.`,
        durationMinutes: raceDuration,
        distanceMeters: raceMeters,
      });
      const filtered = sessions
        .filter((session) => session.date >= today)
        .sort((a, b) => a.date.localeCompare(b.date));
      totalSessions += filtered.length;
      weeks.push({
        weekNumber,
        startDate: weekStart < today ? today : weekStart,
        endDate: raceDate,
        phase: "race",
        focus: PHASE_FOCUS.race,
        targetDistanceMeters: filtered.reduce((sum, session) => sum + (session.distanceMeters ?? 0), 0),
        sessions: filtered,
      });
      continue;
    }

    let phase: PlanPhase;
    let weeklyTarget: number;
    let focus: string;
    let isCutback = false;
    let tValue = 0;
    let taperIndex = -1;

    if (weekIndex >= nonTaperWeeks) {
      taperIndex = weekIndex - nonTaperWeeks;
      const taperSeq = [0.8, 0.65, 0.5];
      const factor = taperSeq[taperSeq.length - taperWeeks + taperIndex] ?? 0.65;
      phase = "taper";
      weeklyTarget = roundMeters(baseWeekly * factor * (1 + growth));
      focus = PHASE_FOCUS.taper;
    } else {
      tValue = nonTaperWeeks <= 1 ? 0 : weekIndex / Math.max(1, nonTaperWeeks - 1);
      isCutback = weekIndex > 0 && weekIndex % 4 === 3 && weekIndex < nonTaperWeeks - 1;
      weeklyTarget = roundMeters(baseWeekly * (1 + growth * tValue) * (isCutback ? 0.8 : 1));
      phase = weekIndex < baseEnd ? "base" : weekIndex < buildEnd ? "build" : "peak";
      focus = isCutback
        ? "Cutback week: less volume so you absorb the training."
        : planWeekFocus(template.family, phase, goal);
    }

    const longProgress =
      phase === "taper" ? (taperIndex === 0 ? 0.72 : 0.5) : 0.55 + 0.45 * tValue;
    // weeklyTarget is in metres. Swim volume stays capped so a single swim
    // session does not turn into a multi-hour workout.
    const weeklySwimMeters = Math.min(
      template.triSwimCapMeters ?? 4_500,
      Math.max(1_500, weeklyTarget * 0.1),
    );
    const bikeMeters = weeklyTarget * 0.55;
    const runMeters = weeklyTarget * 0.35;
    const longRideMeters = roundMeters(
      clamp(
        bikeMeters * (goal === "distance" ? 0.64 : 0.58),
        6_000,
        peakLong * longProgress,
      ),
    );
    let brickRideMeters = roundMeters(
      clamp(bikeMeters * 0.3, 5_000, Math.max(8_000, peakLong * longProgress * 0.6)),
    );
    let brickRunMeters = roundMeters(
      clamp(
        runMeters * (daysPerWeek <= 3 ? 0.5 : daysPerWeek === 4 ? 0.28 : 0.2),
        2_000,
        4_500,
      ),
    );
    let longRunMeters =
      daysPerWeek >= 4
        ? roundMeters(
            clamp(
              runMeters * (goal === "distance" ? 0.6 : 0.55),
              3_000,
              peakLongRun * longProgress,
            ),
          )
        : 0;
    if (isCutback) {
      brickRideMeters = roundMeters(brickRideMeters * 0.8);
      brickRunMeters = roundMeters(brickRunMeters * 0.8);
      longRunMeters = roundMeters(longRunMeters * 0.8);
    }
    const easyRunMeters =
      daysPerWeek >= 6
        ? roundMeters(Math.max(2_000, runMeters - brickRunMeters - longRunMeters))
        : 0;

    const planned: Array<{ weekday: number; session: Omit<PlanSession, "date"> }> = [];
    const longRideName =
      phase === "taper"
        ? "Shorter long ride to stay sharp while fatigue clears. Keep the effort light and the legs fresh."
        : isCutback
          ? "Cutback week: keep this ride easy and short so the body absorbs the last block of training."
          : phase === "peak"
            ? "Your key long ride. Keep the effort steady, practise race fueling, and finish with 10 min at goal race pace if you feel strong."
            : "Easy, steady long ride at conversational effort (RPE 4/10). Practise hydration and fueling.";
    planned.push({
      weekday: addDaysOffset(longDay, 0),
      session: {
        type: "long",
        sport: "Ride",
        name: "Long ride",
        description: longRideName,
        durationMinutes: Math.max(20, Math.round((longRideMeters / 1_000) * ridePace)),
        distanceMeters: longRideMeters,
      },
    });

    const brickRideKm = formatKmShort(brickRideMeters);
    const brickRunKm = formatKmShort(brickRunMeters);
    planned.push({
      weekday: addDaysOffset(longDay, 6),
      session: {
        type: "brick",
        sport: "Other",
        name: `Brick · ${brickRideKm} ride + ${brickRunKm} run`,
        description:
          phase === "taper"
            ? `Short brick to keep your legs sharp: ride ${brickRideKm} at an easy-to-steady effort, then transition quickly into a ${brickRunKm} run at race pace. Practise your T2 routine.`
            : `Brick session: ride ${brickRideKm} at a steady effort (RPE 6/10), then transition quickly and run ${brickRunKm} at race pace (RPE 8/10). Practise your T2 routine: rack the bike, change shoes, and go.`,
        durationMinutes:
          Math.round((brickRideMeters / 1_000) * ridePace) +
          2 +
          Math.max(10, Math.round((brickRunMeters / 1_000) * runPace)),
        distanceMeters: brickRideMeters + brickRunMeters,
      },
    });

    if (daysPerWeek >= 4) {
      planned.push({
        weekday: addDaysOffset(longDay, 3),
        session: {
          type: "long",
          sport: "Run",
          name: "Long run",
          description:
            phase === "taper"
              ? "Shorter easy run to stay sharp while fatigue clears. Keep it relaxed and stop while you still feel good."
              : isCutback
                ? "Cutback week: keep this long run easy and short so the body absorbs the last block of training."
                : phase === "peak"
                  ? "Your longest run of the week. Keep the first half easy, then hold a steady effort to the finish. Practise race fuel and fluids."
                  : "Easy, relaxed long run at conversational pace (RPE 4/10). Practise steady hydration and fueling.",
          durationMinutes: Math.max(15, Math.round((longRunMeters / 1_000) * runPace)),
          distanceMeters: longRunMeters,
        },
      });
    }

    const swimTotal =
      daysPerWeek >= 5
        ? Math.max(700, roundToStep(weeklySwimMeters, 50))
        : Math.max(600, roundToStep(Math.min(2_400, weeklySwimMeters), 50));
    const twoSwims = daysPerWeek >= 5;
    if (twoSwims) {
      const technique = triSwimSession(swimTotal * 0.45, "technique", level, phase);
      const secondStyle =
        goal === "speed" || weekIndex % 2 === 1 ? "intervals" : "endurance";
      const second = triSwimSession(swimTotal * 0.55, secondStyle, level, phase);
      planned.push({ weekday: addDaysOffset(longDay, 4), session: { ...technique, sport: "Swim" } });
      planned.push({ weekday: addDaysOffset(longDay, 2), session: { ...second, sport: "Swim" } });
    } else {
      const style = weekIndex % 2 === 0 ? "endurance" : "intervals";
      const swim = triSwimSession(swimTotal, style, level, phase);
      planned.push({ weekday: addDaysOffset(longDay, 4), session: { ...swim, sport: "Swim" } });
    }

    if (daysPerWeek >= 6) {
      planned.push({
        weekday: addDaysOffset(longDay, 1),
        session: {
          type: "easy",
          sport: "Run",
          name: "Easy run",
          description:
            "Easy run at conversational pace (RPE 3-4/10). Keep it relaxed and save your legs for the brick and long run.",
          durationMinutes: Math.max(15, Math.round((easyRunMeters / 1_000) * runPace)),
          distanceMeters: easyRunMeters,
        },
      });
    }

    const sessions: PlanSession[] = [];
    const ordered = planned
      .map((entry) => ({ date: weekDateForDay(weekStart, entry.weekday), session: entry.session }))
      .sort((a, b) => a.date.localeCompare(b.date));
    for (const entry of ordered) {
      if (entry.date < today) continue;
      addSession(sessions, entry.date, entry.session);
    }
    totalSessions += sessions.length;
    weeks.push({
      weekNumber,
      startDate: weekStart < today ? today : weekStart,
      endDate: weekEnd,
      phase,
      focus,
      targetDistanceMeters: sessions.reduce((sum, session) => sum + (session.distanceMeters ?? 0), 0),
      sessions,
    });
  }

  return buildPlanResult(
    ctx,
    weeks,
    totalSessions,
    "Weekly brick sessions pair a ride with a run to practise transitions. Cutback every fourth week and a final taper are built in. Swap a session for rest whenever you feel run down.",
  );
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
  const goal = resolvePlanGoal(values.goal);
  const goalSettings = PLAN_GOAL_SETTINGS[goal];
  const targetWord = template.id === "year" ? "goal date" : "race date";
  const errors: PlanFormErrors = {};
  const today = options.today;
  const startWeek = startOfWeekKey(today, 1);

  /* Race date */
  let raceDate: DateKey | null = null;
  let totalWeeks = 0;
  let delayedStart = false;
  if (!isValidDateKey(values.raceDate)) {
    errors.raceDate = `Pick a valid ${targetWord}.`;
  } else if (values.raceDate <= today) {
    errors.raceDate = `Pick a ${targetWord} in the future.`;
  } else {
    raceDate = values.raceDate;
    const raceWeekStart = startOfWeekKey(raceDate, 1);
    totalWeeks = Math.floor(diffDays(raceWeekStart, startWeek) / 7) + 1;
    if (totalWeeks < template.minWeeks) {
      const earliest = addDays(startWeek, (template.minWeeks - 1) * 7);
      errors.raceDate = `A ${template.name} plan needs at least ${template.minWeeks} weeks. Pick a ${targetWord} on or after ${earliest}.`;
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
  if (longDay === null) errors.longRunDay = "Choose a long session day.";

  /* Optional race name */
  const raceName = (values.raceName ?? "").trim();
  if (raceName.length > 80) {
    errors.raceName = "Keep the race name to 80 characters or fewer.";
  }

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

  let growth =
    level === "beginner" ? 0.28 : level === "advanced" ? 0.46 : 0.38;
  growth = clamp(growth + goalSettings.growthDelta, 0.2, 0.6);
  if (template.id === "year") growth = Math.min(growth, 0.3);
  let taperWeeks =
    template.id === "marathon" || template.id === "50k" || template.id === "year"
      ? 3
      : 2;
  if (totalWeeks <= 5) taperWeeks = 1;
  taperWeeks = Math.min(taperWeeks, Math.max(1, totalWeeks - 1));
  const nonTaperWeeks = totalWeeks - taperWeeks;
  const taperBefore = taperWeeks - 1;

  const baseEnd = Math.max(1, Math.round(nonTaperWeeks * 0.35));
  const buildEnd = Math.max(baseEnd + 1, Math.round(nonTaperWeeks * 0.7));

  const peakLong = template.peakLongMeters[level];
  const longShare = clamp(template.longRunShare + goalSettings.longShareDelta, 0.24, 0.52);
  const qualityCount = Math.max(
    1,
    (daysPerWeek >= 5 ? 2 : 1) + goalSettings.qualityCountDelta,
  );

  if (template.family !== "run") {
    const planContext: PlanBuildContext = {
      template,
      goal,
      raceDate,
      today,
      daysPerWeek,
      level,
      targetSeconds,
      targetLabel,
      planStartWeek,
      planStartDate,
      totalWeeks,
      delayedStart,
      baseWeekly,
      growth,
      taperWeeks,
      nonTaperWeeks,
      baseEnd,
      buildEnd,
      longDay,
    };
    const built =
      template.family === "tri"
        ? buildTriathlonPlan(planContext)
        : buildSingleSportPlan(planContext);
    return applyPlanOptions(built, raceName, values.includeStrength === true);
  }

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
            name: template.id === "year" ? "Shakeout run" : "Pre-race shakeout",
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
          name: finalDayName(template),
          description:
            template.id === "year"
              ? `Goal day! ${targetLabel ? `Target time ${targetLabel}. ` : ""}Close the year with a controlled, strong effort. Start controlled, settle into your goal rhythm, and finish strong.`
              : `Race day! ${template.name}${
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
      const [firstKind, secondKind] = qualityKinds(template.id, weekIndex, goal);
      const kinds: QualityKind[] = qualityCount === 2 ? [firstKind, secondKind] : [firstKind];
      const qualityBudget = weeklyTarget * (qualityCount === 2 ? 0.42 : 0.24);
      const qualitySessions = kinds.map((kind, index) => {
        const budget =
          kinds.length === 2
            ? qualityBudget * (index === 0 ? 0.57 : 0.43)
            : qualityBudget;
        return buildQualitySession(kind, Math.max(3_200, budget), template.id, level, goal);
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
            type: quality.type,
            sport: "Run",
            name: quality.name,
            description: quality.description,
            durationMinutes: sessionDuration(
              quality.type,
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

    const [firstKind, secondKind] = qualityKinds(template.id, weekIndex, goal);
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
        goal,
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
      const type: PlanSessionType = quality.type;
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
        (goal === "speed" ||
          (weekIndex % 2 === 0 &&
            (template.id === "5k" ||
              template.id === "10k" ||
              template.id === "year")));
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
        : planWeekFocus("run", phase, goal),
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
    goalSettings.note,
    `Peak week: ${(peakWeekMeters / 1_000).toFixed(1)} km across ${daysPerWeek} days.`,
    "Cutback every fourth week and a final taper are built in. Swap an easy day for rest whenever you feel run down.",
  ];
  if (targetLabel) {
    notes.push(
      `Goal time: ${targetLabel} on ${template.id === "year" ? "goal day" : "race day"}.`,
    );
  }
  if (delayedStart) notes.push(delayedStartNote(template, planStartDate));

  return applyPlanOptions(
    {
      ok: true,
      plan: {
        templateId: template.id,
        goal,
        title: planTitleFor(template, totalWeeks),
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
    },
    raceName,
    values.includeStrength === true,
  );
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
