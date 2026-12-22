import { z } from "zod";
import {
  isValidDateKey,
  MAX_DATE_KEY,
  MIN_DATE_KEY,
} from "@/lib/date-keys";
import {
  displayDistanceToMeters,
  distanceUnitLabel,
  metersToDisplayDistance,
  type UnitSystem,
} from "@/lib/units";
import type { McpTool, McpToolResult } from "./client";

export const GARMIN_WORKOUT_SPORTS = [
  "running",
  "cycling",
  "swimming",
  "other",
] as const;

export type GarminWorkoutSport = (typeof GARMIN_WORKOUT_SPORTS)[number];

export const GARMIN_WORKOUT_SPORT_OPTIONS: readonly {
  value: GarminWorkoutSport;
  label: string;
}[] = [
  { value: "running", label: "Running" },
  { value: "cycling", label: "Cycling" },
  { value: "swimming", label: "Swimming" },
  { value: "other", label: "Other" },
];

export function getWorkoutSportLabel(sport: GarminWorkoutSport): string {
  return (
    GARMIN_WORKOUT_SPORT_OPTIONS.find((option) => option.value === sport)
      ?.label ?? sport
  );
}

export type GarminWorkoutDuration =
  | { type: "time"; seconds: number }
  | { type: "distance"; meters: number }
  | { type: "lap_button" };

export type GarminWorkoutTarget =
  | { type: "heart_rate_zone"; zone: number }
  | { type: "pace"; fastest: string; slowest: string };

export type GarminWorkoutSimpleStepKind =
  | "warmup"
  | "interval"
  | "recovery"
  | "cooldown"
  | "rest";

export type GarminWorkoutSimpleStep = {
  kind: GarminWorkoutSimpleStepKind;
  duration: GarminWorkoutDuration;
  target?: GarminWorkoutTarget;
};

export type GarminWorkoutRepeatStep = {
  kind: "repeat";
  times: number;
  steps: GarminWorkoutSimpleStep[];
};

export type GarminWorkoutStep = GarminWorkoutSimpleStep | GarminWorkoutRepeatStep;

export type GarminWorkoutPlan = {
  name: string;
  sport: GarminWorkoutSport;
  description?: string;
  scheduleDate: string | null;
  steps: GarminWorkoutStep[];
};

const PACE_PATTERN = /^(\d{1,2}):([0-5]\d)$/;

/** Parse a min/km pace like "4:30" into seconds. */
export function parsePace(value: string): number | null {
  const match = PACE_PATTERN.exec(value.trim());
  if (!match) return null;
  const seconds = Number(match[1]) * 60 + Number(match[2]);
  if (seconds < 120 || seconds > 7_200) return null;
  return seconds;
}

function normalizePace(value: string): string {
  const match = PACE_PATTERN.exec(value.trim());
  if (!match) return value.trim();
  return `${Number(match[1])}:${match[2]}`;
}

const durationSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("time"),
      seconds: z.number().int().min(5).max(86_400),
    })
    .strict(),
  z
    .object({
      type: z.literal("distance"),
      meters: z.number().min(1).max(1_000_000),
    })
    .strict(),
  z.object({ type: z.literal("lap_button") }).strict(),
]);

const targetSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("heart_rate_zone"),
      zone: z.number().int().min(1).max(5),
    })
    .strict(),
  z
    .object({
      type: z.literal("pace"),
      fastest: z
        .string()
        .refine((value) => parsePace(value) !== null, "Use a pace like 4:30."),
      slowest: z
        .string()
        .refine((value) => parsePace(value) !== null, "Use a pace like 4:45."),
    })
    .strict(),
]);

const simpleStepSchema = z
  .object({
    kind: z.enum(["warmup", "interval", "recovery", "cooldown", "rest"]),
    duration: durationSchema,
    target: targetSchema.optional(),
  })
  .strict();

const repeatStepSchema = z
  .object({
    kind: z.literal("repeat"),
    times: z.number().int().min(1).max(20),
    steps: z.array(simpleStepSchema).min(1).max(4),
  })
  .strict();

/** Validated workout plan sent to the Garmin MCP server. */
export const workoutPlanSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Add a name for the workout.")
      .max(120, "Keep the name to 120 characters or fewer."),
    sport: z.enum(GARMIN_WORKOUT_SPORTS),
    description: z
      .string()
      .trim()
      .max(500, "Keep the notes to 500 characters or fewer.")
      .optional(),
    scheduleDate: z
      .union([
        z
          .string()
          .refine((value) => isValidDateKey(value), "Choose a valid date."),
        z.null(),
      ])
      .optional(),
    steps: z
      .array(z.union([simpleStepSchema, repeatStepSchema]))
      .min(1, "Add at least one step.")
      .max(12, "Use 12 steps or fewer."),
  })
  .strict()
  .superRefine((plan, ctx) => {
    for (const step of plan.steps) {
      const simpleSteps = step.kind === "repeat" ? step.steps : [step];
      for (const item of simpleSteps) {
        if (item.target?.type !== "pace") continue;
        const fastest = parsePace(item.target.fastest);
        const slowest = parsePace(item.target.slowest);
        if (fastest === null || slowest === null) {
          ctx.addIssue({
            code: "custom",
            path: ["steps"],
            message: "Enter pace as minutes and seconds, like 4:30.",
          });
          return;
        }
        if (fastest > slowest) {
          ctx.addIssue({
            code: "custom",
            path: ["steps"],
            message: "Fastest pace must be quicker than the slowest pace.",
          });
          return;
        }
      }
    }
  });

/* -------------------------------------------------------------------------- */
/* Manual builder form                                                        */
/* -------------------------------------------------------------------------- */

export type WorkoutIntervalMode = "time" | "distance";
export type WorkoutTargetMode = "none" | "zone" | "pace";

export type WorkoutFormValues = {
  name: string;
  sport: GarminWorkoutSport;
  scheduleDate: string;
  /** Optional session notes, up to 500 characters. */
  description: string;
  warmupMinutes: string;
  /** "0" means no target; "1" to "5" is a heart rate zone. */
  warmupZone: string;
  /** Optional pace target; replaces the zone when set. */
  warmupPaceFast: string;
  warmupPaceSlow: string;
  repeats: string;
  intervalMode: WorkoutIntervalMode;
  intervalMinutes: string;
  /** In the athlete's display units (km or mi). */
  intervalDistance: string;
  intervalTarget: WorkoutTargetMode;
  intervalZone: string;
  /** Pace as min/km, like 4:30. */
  paceFast: string;
  paceSlow: string;
  recoveryMinutes: string;
  /** "0" means no target; "1" to "5" is a heart rate zone. */
  recoveryZone: string;
  cooldownMinutes: string;
  cooldownZone: string;
  /** Optional pace target; replaces the zone when set. */
  cooldownPaceFast: string;
  cooldownPaceSlow: string;
  /** 0 = Sunday, 1 = Monday, ... 6 = Saturday. Empty adds one event. */
  repeatDays: number[];
  repeatWeeks: string;
};

export type WorkoutFormField =
  | "name"
  | "scheduleDate"
  | "description"
  | "warmupMinutes"
  | "warmupPaceFast"
  | "warmupPaceSlow"
  | "repeats"
  | "intervalMinutes"
  | "intervalDistance"
  | "intervalZone"
  | "paceFast"
  | "paceSlow"
  | "recoveryMinutes"
  | "recoveryZone"
  | "cooldownMinutes"
  | "cooldownPaceFast"
  | "cooldownPaceSlow"
  | "repeatDays"
  | "repeatWeeks";

export type WorkoutFormErrors = Partial<Record<WorkoutFormField, string>>;

export type WorkoutFormResult =
  | { ok: true; plan: GarminWorkoutPlan }
  | { ok: false; errors: WorkoutFormErrors };

export function defaultWorkoutForm(): WorkoutFormValues {
  return {
    name: "",
    sport: "running",
    scheduleDate: "",
    description: "",
    warmupMinutes: "10",
    warmupZone: "0",
    warmupPaceFast: "",
    warmupPaceSlow: "",
    repeats: "5",
    intervalMode: "distance",
    intervalMinutes: "5",
    intervalDistance: "1",
    intervalTarget: "none",
    intervalZone: "3",
    paceFast: "4:30",
    paceSlow: "4:45",
    recoveryMinutes: "2",
    recoveryZone: "0",
    cooldownMinutes: "10",
    cooldownZone: "0",
    cooldownPaceFast: "",
    cooldownPaceSlow: "",
    repeatDays: [],
    repeatWeeks: "4",
  };
}

function parseNumber(value: string): number | null | "invalid" {
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : "invalid";
}

function zoneTarget(value: string): GarminWorkoutTarget | undefined {
  const zone = Number(value);
  if (!Number.isInteger(zone) || zone < 1 || zone > 5) return undefined;
  return { type: "heart_rate_zone", zone };
}

/** Validate optional fast/slow pace fields and return a pace target when both are set. */
function optionalPaceTarget(
  fastValue: string,
  slowValue: string,
  fastField: WorkoutFormField,
  slowField: WorkoutFormField,
  errors: WorkoutFormErrors,
): GarminWorkoutTarget | undefined {
  const fastText = fastValue.trim();
  const slowText = slowValue.trim();
  if (!fastText && !slowText) return undefined;
  if (!fastText) {
    errors[fastField] = "Enter the fastest pace.";
    return undefined;
  }
  if (!slowText) {
    errors[slowField] = "Enter the slowest pace.";
    return undefined;
  }
  const fastest = parsePace(fastText);
  const slowest = parsePace(slowText);
  if (fastest === null) errors[fastField] = "Enter pace like 4:30.";
  if (slowest === null) errors[slowField] = "Enter pace like 4:45.";
  if (fastest !== null && slowest !== null) {
    if (fastest > slowest) {
      errors[slowField] = "Use a slower time than the fastest pace.";
      return undefined;
    }
    return {
      type: "pace",
      fastest: normalizePace(fastText),
      slowest: normalizePace(slowText),
    };
  }
  return undefined;
}

/**
 * Validate the builder form and turn it into the workout plan sent to the
 * Garmin MCP server. Distances convert from display units to meters. Pace
 * targets stay in min/km, as the Garmin workout spec expects.
 */
export function buildGarminWorkoutPlan(
  form: WorkoutFormValues,
  unitSystem: UnitSystem,
): WorkoutFormResult {
  const errors: WorkoutFormErrors = {};

  const name = form.name.trim();
  if (name.length === 0) errors.name = "Add a name for the workout.";
  else if (name.length > 120) {
    errors.name = "Keep the name to 120 characters or fewer.";
  }

  const scheduleDate = form.scheduleDate.trim();
  if (
    scheduleDate &&
    (!isValidDateKey(scheduleDate) ||
      scheduleDate < MIN_DATE_KEY ||
      scheduleDate > MAX_DATE_KEY)
  ) {
    errors.scheduleDate = "Choose a valid date.";
  }

  const description = form.description.trim();
  if (description.length > 500) {
    errors.description = "Keep the notes to 500 characters or fewer.";
  }

  const steps: GarminWorkoutStep[] = [];

  const warmup = parseNumber(form.warmupMinutes);
  if (warmup === "invalid") {
    errors.warmupMinutes = "Enter minutes as a number.";
  } else if (warmup !== null && warmup > 0) {
    if (warmup < 1 || warmup > 300) {
      errors.warmupMinutes = "Enter 1 to 300 minutes, or 0 to skip.";
    } else {
      const paceTarget = optionalPaceTarget(
        form.warmupPaceFast,
        form.warmupPaceSlow,
        "warmupPaceFast",
        "warmupPaceSlow",
        errors,
      );
      const target = paceTarget ?? zoneTarget(form.warmupZone);
      steps.push({
        kind: "warmup",
        duration: { type: "time", seconds: Math.round(warmup * 60) },
        ...(target ? { target } : {}),
      });
    }
  }

  const repeats = parseNumber(form.repeats);
  let repeatCount: number | null = null;
  if (repeats === "invalid" || (repeats !== null && !Number.isInteger(repeats))) {
    errors.repeats = "Enter a whole number of repeats.";
  } else if (repeats === null) {
    errors.repeats = "Enter how many times to repeat the interval.";
  } else if (repeats < 1 || repeats > 20) {
    errors.repeats = "Enter 1 to 20 repeats.";
  } else {
    repeatCount = repeats;
  }

  let intervalDuration: GarminWorkoutDuration | null = null;
  if (form.intervalMode === "time") {
    const minutes = parseNumber(form.intervalMinutes);
    if (minutes === "invalid" || minutes === null) {
      errors.intervalMinutes = "Enter the interval time in minutes.";
    } else if (minutes < 0.5 || minutes > 600) {
      errors.intervalMinutes = "Enter 0.5 to 600 minutes.";
    } else {
      intervalDuration = {
        type: "time",
        seconds: Math.round(minutes * 60),
      };
    }
  } else {
    const distance = parseNumber(form.intervalDistance);
    const unit = distanceUnitLabel(unitSystem);
    if (distance === "invalid" || distance === null) {
      errors.intervalDistance = `Enter the interval distance in ${unit}.`;
    } else if (distance <= 0 || distance > (unitSystem === "imperial" ? 621 : 1000)) {
      errors.intervalDistance =
        unitSystem === "imperial"
          ? "Enter a distance up to 621 mi."
          : "Enter a distance up to 1,000 km.";
    } else {
      const meters = displayDistanceToMeters(distance, unitSystem);
      if (meters < 1) errors.intervalDistance = "Enter a longer distance.";
      else {
        intervalDuration = {
          type: "distance",
          meters: Math.round(meters * 10) / 10,
        };
      }
    }
  }

  let intervalTarget: GarminWorkoutTarget | undefined;
  if (form.intervalTarget === "zone") {
    const zone = Number(form.intervalZone);
    if (!Number.isInteger(zone) || zone < 1 || zone > 5) {
      errors.intervalZone = "Choose a heart rate zone from 1 to 5.";
    } else {
      intervalTarget = { type: "heart_rate_zone", zone };
    }
  } else if (form.intervalTarget === "pace") {
    const fastest = parsePace(form.paceFast);
    const slowest = parsePace(form.paceSlow);
    if (fastest === null) errors.paceFast = "Enter pace like 4:30.";
    if (slowest === null) errors.paceSlow = "Enter pace like 4:45.";
    if (fastest !== null && slowest !== null) {
      if (fastest > slowest) {
        errors.paceSlow = "Use a slower time than the fastest pace.";
      } else {
        intervalTarget = {
          type: "pace",
          fastest: normalizePace(form.paceFast),
          slowest: normalizePace(form.paceSlow),
        };
      }
    }
  }

    let recoveryStep: GarminWorkoutSimpleStep | null = null;
  if (repeatCount !== null && repeatCount > 1) {
    const recovery = parseNumber(form.recoveryMinutes);
    if (recovery === "invalid" || recovery === null) {
      errors.recoveryMinutes = "Enter recovery minutes, or 0 for a lap button.";
    } else if (recovery < 0 || recovery > 180) {
      errors.recoveryMinutes = "Enter 0 to 180 minutes.";
    } else if (recovery === 0) {
      recoveryStep = { kind: "recovery", duration: { type: "lap_button" } };
    } else {
      let recoveryTarget: GarminWorkoutTarget | undefined;
      const recoveryZone = form.recoveryZone.trim();
      if (recoveryZone && recoveryZone !== "0") {
        const zone = Number(recoveryZone);
        if (!Number.isInteger(zone) || zone < 1 || zone > 5) {
          errors.recoveryZone = "Choose a heart rate zone from 1 to 5.";
        } else {
          recoveryTarget = { type: "heart_rate_zone", zone };
        }
      }
      recoveryStep = {
        kind: "recovery",
        duration: { type: "time", seconds: Math.round(recovery * 60) },
        ...(recoveryTarget ? { target: recoveryTarget } : {}),
      };
    }
  }

  let cooldownStep: GarminWorkoutSimpleStep | null = null;

  const cooldown = parseNumber(form.cooldownMinutes);
  if (cooldown === "invalid") {
    errors.cooldownMinutes = "Enter minutes as a number.";
  } else if (cooldown !== null && cooldown > 0) {
    if (cooldown < 1 || cooldown > 300) {
      errors.cooldownMinutes = "Enter 1 to 300 minutes, or 0 to skip.";
    } else {
      const paceTarget = optionalPaceTarget(
        form.cooldownPaceFast,
        form.cooldownPaceSlow,
        "cooldownPaceFast",
        "cooldownPaceSlow",
        errors,
      );
      const target = paceTarget ?? zoneTarget(form.cooldownZone);
      cooldownStep = {
        kind: "cooldown",
        duration: { type: "time", seconds: Math.round(cooldown * 60) },
        ...(target ? { target } : {}),
      };
    }
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  if (intervalDuration) {
    const interval: GarminWorkoutSimpleStep = {
      kind: "interval",
      duration: intervalDuration,
      ...(intervalTarget ? { target: intervalTarget } : {}),
    };
    if (repeatCount !== null && repeatCount > 1) {
      steps.push({
        kind: "repeat",
        times: repeatCount,
        steps: [
          interval,
          recoveryStep ?? { kind: "recovery", duration: { type: "lap_button" } },
        ],
      });
    } else {
      steps.push(interval);
    }
  }
  if (cooldownStep) steps.push(cooldownStep);

  if (steps.length === 0) {
    return {
      ok: false,
      errors: { intervalMinutes: "Add at least one step to the workout." },
    };
  }

  return {
    ok: true,
    plan: {
      name,
      sport: form.sport,
      ...(description ? { description } : {}),
      scheduleDate: scheduleDate || null,
      steps,
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Readable preview                                                           */
/* -------------------------------------------------------------------------- */

const STEP_LABELS: Record<GarminWorkoutSimpleStepKind, string> = {
  warmup: "Warm up",
  interval: "Interval",
  recovery: "Recovery",
  cooldown: "Cool down",
  rest: "Rest",
};

function formatSeconds(seconds: number): string {
  if (seconds % 60 === 0) return `${seconds / 60} min`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (minutes === 0) return `${rest} s`;
  return `${minutes}:${String(rest).padStart(2, "0")} min`;
}

function formatMeters(meters: number, unitSystem: UnitSystem): string {
  const value = metersToDisplayDistance(meters, unitSystem);
  const rounded =
    value >= 10 ? Math.round(value * 10) / 10 : Math.round(value * 100) / 100;
  return `${rounded} ${distanceUnitLabel(unitSystem)}`;
}

function describeDuration(
  duration: GarminWorkoutDuration,
  unitSystem: UnitSystem,
): string {
  if (duration.type === "time") return formatSeconds(duration.seconds);
  if (duration.type === "distance") {
    return formatMeters(duration.meters, unitSystem);
  }
  return "Lap button";
}

function describeTarget(target?: GarminWorkoutTarget): string | null {
  if (!target) return null;
  if (target.type === "heart_rate_zone") return `Z${target.zone}`;
  return `${target.fastest}–${target.slowest} /km`;
}

/** Short lines for the builder preview, like "5 × (1 km · 4:30–4:45 /km + 2 min)". */
export function describeWorkoutPlan(
  plan: GarminWorkoutPlan,
  unitSystem: UnitSystem,
): string[] {
  const lines: string[] = [];
  for (const step of plan.steps) {
    if (step.kind === "repeat") {
      const inner = step.steps
        .map((item) => {
          const parts = [describeDuration(item.duration, unitSystem)];
          const target = describeTarget(item.target);
          if (target) parts.push(target);
          return parts.join(" · ");
        })
        .join(" + ");
      lines.push(`${step.times} × (${inner})`);
    } else {
      const parts = [
        STEP_LABELS[step.kind],
        describeDuration(step.duration, unitSystem),
      ];
      const target = describeTarget(step.target);
      if (target) parts.push(target);
      lines.push(parts.join(" · "));
    }
  }
  return lines;
}

/* -------------------------------------------------------------------------- */
/* MCP tool arguments                                                          */
/* -------------------------------------------------------------------------- */

/** Property names from an MCP tool input schema, or null when it has none. */
export function getSchemaProperties(
  schema: unknown,
): Record<string, unknown> | null {
  if (!schema || typeof schema !== "object" || Array.isArray(schema)) {
    return null;
  }
  const properties = (schema as { properties?: unknown }).properties;
  if (!properties || typeof properties !== "object" || Array.isArray(properties)) {
    return null;
  }
  return Object.keys(properties).length > 0
    ? (properties as Record<string, unknown>)
    : null;
}

function pickKey(
  properties: Record<string, unknown> | null,
  candidates: readonly string[],
  fallback: string,
): string {
  if (properties) {
    for (const candidate of candidates) {
      if (candidate in properties) return candidate;
    }
  }
  return fallback;
}

/**
 * Build create-workout arguments for the server's input schema. The Garmin
 * Community MCP spec uses name, sport, steps, and schedule_date. Other
 * servers that use the same workout spec get their property names matched.
 */
export function buildCreateWorkoutToolArgs(
  plan: GarminWorkoutPlan,
  tool: McpTool | null,
): { args: Record<string, unknown>; scheduleIncluded: boolean } {
  const properties = getSchemaProperties(tool?.inputSchema);
  const nameKey = pickKey(properties, ["name", "title", "workout_name"], "name");
  const sportKey = pickKey(
    properties,
    ["sport", "activity_type", "sport_type"],
    "sport",
  );
  const stepsKey = pickKey(
    properties,
    ["steps", "workout_steps", "intervals"],
    "steps",
  );
  const args: Record<string, unknown> = {
    [nameKey]: plan.name,
    [sportKey]: plan.sport,
    [stepsKey]: plan.steps,
  };
  if (plan.description && (!properties || "description" in properties)) {
    args.description = plan.description;
  }
  let scheduleIncluded = false;
  if (plan.scheduleDate) {
    const dateKey = pickKey(
      properties,
      ["schedule_date", "scheduleDate", "date"],
      "schedule_date",
    );
    if (!properties || dateKey in properties) {
      args[dateKey] = plan.scheduleDate;
      scheduleIncluded = true;
    }
  }
  return { args, scheduleIncluded };
}

function findWorkoutId(value: unknown, depth = 0): string | null {
  if (depth > 4 || value === null || value === undefined) return null;
  if (Array.isArray(value)) {
    for (const item of value) {
      if (item && typeof item === "object") {
        const found = findWorkoutId(item, depth + 1);
        if (found) return found;
      }
    }
    return null;
  }
  if (typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  for (const key of ["workoutId", "workout_id", "workoutID", "id"]) {
    if (!(key in record)) continue;
    const raw = record[key];
    if (typeof raw === "number" && Number.isSafeInteger(raw) && raw > 0) {
      return String(raw);
    }
    if (typeof raw === "string" && /^\d{1,20}$/.test(raw.trim())) {
      return raw.trim();
    }
  }
  for (const key of ["data", "result", "workout"]) {
    if (record[key] && typeof record[key] === "object") {
      const found = findWorkoutId(record[key], depth + 1);
      if (found) return found;
    }
  }
  return null;
}

/** Pull a numeric workout id from a create_workout result. */
export function extractWorkoutId(result: McpToolResult): string | null {
  if (result.structured) {
    const found = findWorkoutId(result.structured);
    if (found) return found;
  }
  const text = result.text.trim();
  if (!text) return null;
  try {
    const parsed: unknown = JSON.parse(text);
    const found = findWorkoutId(parsed);
    if (found) return found;
  } catch {
    // Plain text result; try a key-value match below.
  }
  const match =
    /\b(?:workout_?id|workoutId|id)\b["']?\s*[:=]\s*["']?(\d{1,20})/i.exec(text);
  return match?.[1] ?? null;
}

/** Build schedule_workout arguments when the server has a separate tool. */
export function buildScheduleWorkoutToolArgs(
  workoutId: string,
  date: string,
  tool: McpTool | null,
): Record<string, unknown> | null {
  const properties = getSchemaProperties(tool?.inputSchema);
  if (!properties) return { workout_id: workoutId, date };
  const idKey = ["workout_id", "workoutId", "workout", "id"].find(
    (key) => key in properties,
  );
  const dateKey = ["date", "schedule_date", "scheduleDate", "start_date"].find(
    (key) => key in properties,
  );
  if (!idKey || !dateKey) return null;
  const numeric = /^\d{1,15}$/.test(workoutId) && idKey !== "workout";
  return {
    [idKey]: numeric ? Number(workoutId) : workoutId,
    [dateKey]: date,
  };
}
