import {
  describeWorkoutPlan,
  parsePace,
  type GarminWorkoutPlan,
  type GarminWorkoutSimpleStep,
  type GarminWorkoutSport,
  type GarminWorkoutStep,
  type GarminWorkoutTarget,
} from "@/lib/garmin-mcp/workout-spec";
import {
  addDays,
  dateKeyFromDateTime,
  startOfWeekKey,
  weekdayOfKey,
} from "@/lib/date-keys";
import {
  MAX_REPEAT_EVENTS,
  eventWriteSchema,
  type EventWriteInput,
} from "@/lib/planning";
import type { UnitSystem } from "@/lib/units";

const SPORT_EVENT_TYPES: Record<GarminWorkoutSport, string> = {
  running: "Run",
  cycling: "Ride",
  swimming: "Swim",
  other: "Other",
};

const ZWO_SPORT_TYPES: Record<GarminWorkoutSport, string> = {
  running: "run",
  cycling: "bike",
  swimming: "swim",
  other: "other",
};

const MIN_EVENT_TIME_SECONDS = 60;
const MAX_EVENT_TIME_SECONDS = 7 * 86_400;
const MAX_EVENT_DISTANCE_METERS = 1_000_000;
const MAX_DESCRIPTION_LENGTH = 1_000;

type StepTotals = {
  seconds: number;
  meters: number;
};

function addStepTotals(steps: readonly GarminWorkoutStep[]): StepTotals {
  const total: StepTotals = { seconds: 0, meters: 0 };
  for (const step of steps) {
    if (step.kind === "repeat") {
      const inner = addStepTotals(step.steps);
      total.seconds += inner.seconds * step.times;
      total.meters += inner.meters * step.times;
      continue;
    }
    if (step.duration.type === "time") {
      total.seconds += step.duration.seconds;
    } else if (step.duration.type === "distance") {
      total.meters += step.duration.meters;
    }
  }
  return total;
}

/**
 * Total planned time and distance for a structured workout. Lap-button steps
 * add no fixed time, so they do not change the estimate.
 */
export function summarizeWorkoutPlan(plan: GarminWorkoutPlan): {
  movingTimeSeconds: number | null;
  distanceMeters: number | null;
} {
  const totals = addStepTotals(plan.steps);
  const seconds = Math.round(totals.seconds);
  const meters = Math.round(totals.meters * 100) / 100;
  return {
    movingTimeSeconds:
      seconds >= MIN_EVENT_TIME_SECONDS && seconds <= MAX_EVENT_TIME_SECONDS
        ? seconds
        : null,
    distanceMeters:
      meters > 0 && meters <= MAX_EVENT_DISTANCE_METERS ? meters : null,
  };
}

/** Readable notes stored on the intervals.icu calendar event. */
export function describeWorkoutForCalendar(
  plan: GarminWorkoutPlan,
  unitSystem: UnitSystem,
): string | null {
  const lines = describeWorkoutPlan(plan, unitSystem);
  const pieces = [
    plan.description?.trim() || null,
    lines.length > 0 ? lines.map((line) => `- ${line}`).join("\n") : null,
  ].filter((piece): piece is string => Boolean(piece));
  if (pieces.length === 0) return null;
  return pieces.join("\n").slice(0, 1000);
}

/* -------------------------------------------------------------------------- */
/* Structured intervals.icu workout text                                      */
/* -------------------------------------------------------------------------- */

function intervalsDuration(seconds: number): string {
  const total = Math.max(1, Math.round(seconds));
  const hours = Math.floor(total / 3_600);
  const minutes = Math.floor((total % 3_600) / 60);
  const secs = total % 60;
  if (hours > 0) {
    return `${hours}h${minutes > 0 ? `${minutes}m` : ""}${secs > 0 ? `${secs}s` : ""}`;
  }
  if (minutes > 0) return `${minutes}m${secs > 0 ? `${secs}s` : ""}`;
  return `${secs}s`;
}

function intervalsDistance(meters: number): string {
  if (meters >= 1_000) {
    const km = Math.round((meters / 1_000) * 100) / 100;
    const text = Number.isInteger(km)
      ? String(km)
      : km.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
    return `${text}km`;
  }
  return `${Math.max(1, Math.round(meters))}mtr`;
}

function intervalsTarget(target?: GarminWorkoutTarget): string | null {
  if (!target) return null;
  if (target.type === "heart_rate_zone") return `Z${target.zone} HR`;
  return `${target.fastest}-${target.slowest}/km Pace`;
}

const INTERVALS_STEP_CUES: Record<GarminWorkoutSimpleStep["kind"], string> = {
  warmup: "Warm up",
  interval: "",
  recovery: "Recovery",
  cooldown: "Cool down",
  rest: "Rest",
};

function intervalsStepLine(step: GarminWorkoutSimpleStep): string {
  const parts = ["-"];
  const cue = INTERVALS_STEP_CUES[step.kind];
  if (cue) parts.push(cue);
  if (step.duration.type === "time") {
    parts.push(intervalsDuration(step.duration.seconds));
  } else if (step.duration.type === "distance") {
    parts.push(intervalsDistance(step.duration.meters));
  } else {
    // intervals.icu still needs a duration to estimate load for a lap step.
    parts.push("2m");
  }
  const target = intervalsTarget(step.target);
  if (target) parts.push(target);
  if (step.duration.type === "lap_button") parts.push("press lap");
  return parts.join(" ");
}

/**
 * Native intervals.icu workout text, for example:
 *
 *   Warm up
 *   5x
 *   - 1km 4:30-4:45/km Pace
 *   - Recovery 2m Z1 HR
 *   - Cool down 5m Z1 HR
 *
 * Put this in an event description and intervals.icu parses it into structured
 * steps, ready to sync to a watch.
 */
export function buildIntervalsWorkoutText(plan: GarminWorkoutPlan): string {
  const lines: string[] = [];
  for (const step of plan.steps) {
    if (step.kind === "repeat") {
      // intervals.icu wants repeat blocks separated from the steps before them.
      if (lines.length > 0 && lines[lines.length - 1] !== "") lines.push("");
      if (step.times > 1) lines.push(`${step.times}x`);
      for (const inner of step.steps) lines.push(intervalsStepLine(inner));
      lines.push("");
    } else {
      lines.push(intervalsStepLine(step));
    }
  }
  while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  return lines.join("\n");
}

/**
 * Event description for intervals.icu: the athlete's notes first, then native
 * structured workout text so intervals.icu builds the step list.
 */
export function buildStructuredWorkoutDescription(
  plan: GarminWorkoutPlan,
): string {
  const workout = buildIntervalsWorkoutText(plan);
  const note = plan.description?.trim() ?? "";
  if (!note) return workout.slice(0, MAX_DESCRIPTION_LENGTH).trimEnd();
  const combined = `${note}\n\n${workout}`;
  if (combined.length <= MAX_DESCRIPTION_LENGTH) return combined;
  const room = MAX_DESCRIPTION_LENGTH - workout.length - 2;
  if (room >= 20) {
    return `${note.slice(0, room).trimEnd()}\n\n${workout}`;
  }
  return workout.slice(0, MAX_DESCRIPTION_LENGTH).trimEnd();
}

/* -------------------------------------------------------------------------- */
/* ZWO export                                                                 */
/* -------------------------------------------------------------------------- */

const ZONE_POWER: Record<number, number> = {
  1: 0.55,
  2: 0.68,
  3: 0.8,
  4: 0.92,
  5: 1.06,
};

function stepPower(step: GarminWorkoutSimpleStep): number {
  if (step.target?.type === "heart_rate_zone") {
    return ZONE_POWER[step.target.zone] ?? 0.75;
  }
  if (step.target?.type === "pace") return 0.9;
  switch (step.kind) {
    case "warmup":
      return 0.6;
    case "cooldown":
      return 0.55;
    case "recovery":
      return 0.5;
    case "interval":
      return 0.88;
    default:
      return 0.65;
  }
}

function roundPower(value: number): number {
  return Math.max(0.3, Math.min(1.5, Math.round(value * 100) / 100));
}

/** ZWO needs a time for every step. Convert distance steps with pace hints. */
function estimateStepSeconds(
  step: GarminWorkoutSimpleStep,
  sport: GarminWorkoutSport,
): number {
  if (step.duration.type === "time") {
    return Math.max(5, Math.round(step.duration.seconds));
  }
  if (step.duration.type === "distance") {
    let pacePerKm = sport === "cycling" ? 150 : sport === "swimming" ? 1_200 : 300;
    if (step.target?.type === "pace") {
      const fastest = parsePace(step.target.fastest);
      const slowest = parsePace(step.target.slowest);
      if (fastest !== null && slowest !== null) {
        pacePerKm = (fastest + slowest) / 2;
      }
    }
    return Math.max(
      5,
      Math.round((step.duration.meters / 1_000) * pacePerKm),
    );
  }
  return 120;
}

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function zwoSteadyElement(
  step: GarminWorkoutSimpleStep,
  seconds: number,
): string {
  const power = roundPower(stepPower(step));
  const zone =
    step.target?.type === "heart_rate_zone" ? step.target.zone : null;
  const zoneAttr = zone !== null ? ` Zone="${zone}"` : "";
  if (step.kind === "warmup") {
    return `<Warmup Duration="${seconds}" PowerLow="${roundPower(power - 0.1)}" PowerHigh="${power}"${zoneAttr}/>`;
  }
  if (step.kind === "cooldown") {
    return `<Cooldown Duration="${seconds}" PowerLow="${roundPower(power - 0.12)}" PowerHigh="${roundPower(power + 0.08)}"${zoneAttr}/>`;
  }
  if (step.kind === "recovery" || step.kind === "rest") {
    return `<FreeRide Duration="${seconds}"${zoneAttr}/>`;
  }
  return `<SteadyState Duration="${seconds}" Power="${power}"${zoneAttr}/>`;
}

/**
 * Zwift workout file (.zwo) accepted by intervals.icu and Zwift. Power targets
 * are derived from the heart-rate zone (or sport default) because ZWO is
 * power-based; the structured intervals.icu steps go in the description.
 */
export function buildZwoWorkout(plan: GarminWorkoutPlan): string {
  const stepsXml: string[] = [];

  function pushSimple(step: GarminWorkoutSimpleStep) {
    const seconds = estimateStepSeconds(step, plan.sport);
    stepsXml.push(`    ${zwoSteadyElement(step, seconds)}`);
  }

  for (const step of plan.steps) {
    if (step.kind !== "repeat") {
      pushSimple(step);
      continue;
    }
    if (step.times > 1 && step.steps.length === 2) {
      const on = step.steps[0]!;
      const off = step.steps[1]!;
      const onDuration = estimateStepSeconds(on, plan.sport);
      const offDuration = estimateStepSeconds(off, plan.sport);
      stepsXml.push(
        `    <IntervalsT Repeat="${step.times}" OnDuration="${onDuration}" OffDuration="${offDuration}" OnPower="${roundPower(stepPower(on))}" OffPower="${roundPower(stepPower(off))}"/>`,
      );
      continue;
    }
    for (let repeat = 0; repeat < step.times; repeat += 1) {
      for (const inner of step.steps) pushSimple(inner);
    }
  }

  const description = buildStructuredWorkoutDescription(plan);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    "<workout_file>",
    "  <author>zone2.fyi</author>",
    `  <name>${xmlEscape(plan.name)}</name>`,
    `  <description>${xmlEscape(description)}</description>`,
    `  <sportType>${ZWO_SPORT_TYPES[plan.sport]}</sportType>`,
    "  <tags>",
    '    <tag name="structured"/>',
    "  </tags>",
    "  <workout>",
    ...stepsXml,
    "  </workout>",
    "</workout_file>",
    "",
  ].join("\n");
}

/** Safe download name for a workout export, such as "5-x-1-km-intervals.zwo". */
export function workoutExportFilename(plan: GarminWorkoutPlan): string {
  const slug = plan.name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${slug || "workout"}.zwo`;
}

/* -------------------------------------------------------------------------- */
/* Calendar event payload                                                     */
/* -------------------------------------------------------------------------- */

export type WorkoutEventResult =
  | { ok: true; input: EventWriteInput }
  | { ok: false; field?: "name" | "scheduleDate" | "steps"; message: string };

/**
 * Turn a workout plan into the same event payload the calendar editor sends
 * to intervals.icu. The description carries native intervals.icu workout text
 * so intervals.icu parses the structured steps. A date is required because
 * calendar events need one.
 */
export function buildWorkoutEventInput(
  plan: GarminWorkoutPlan,
  unitSystem: UnitSystem,
): WorkoutEventResult {
  if (!plan.scheduleDate) {
    return {
      ok: false,
      field: "scheduleDate",
      message: "Choose a date to add this workout to your calendar.",
    };
  }
  const { movingTimeSeconds, distanceMeters } = summarizeWorkoutPlan(plan);
  const description =
    buildStructuredWorkoutDescription(plan) ||
    describeWorkoutForCalendar(plan, unitSystem);
  const parsed = eventWriteSchema.safeParse({
    category: "WORKOUT",
    type: SPORT_EVENT_TYPES[plan.sport] ?? "Other",
    name: plan.name,
    description: description || null,
    startDateLocal: plan.scheduleDate,
    endDateLocal: null,
    plannedTimeSeconds: movingTimeSeconds,
    plannedDistanceMeters: distanceMeters,
    plannedLoad: null,
  });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue?.path[0];
    return {
      ok: false,
      field:
        field === "name" || field === "scheduleDate" || field === "startDateLocal"
          ? field === "name"
            ? "name"
            : "scheduleDate"
          : "steps",
      message: issue?.message ?? "Check the workout details and try again.",
    };
  }
  return { ok: true, input: parsed.data };
}

/** Weekday choices for repeat scheduling, in Monday-first order. */
export const WORKOUT_REPEAT_WEEKDAY_OPTIONS = [
  { value: 1, label: "Mon" },
  { value: 2, label: "Tue" },
  { value: 3, label: "Wed" },
  { value: 4, label: "Thu" },
  { value: 5, label: "Fri" },
  { value: 6, label: "Sat" },
  { value: 0, label: "Sun" },
] as const;

export type WorkoutRepeatErrorField =
  | "name"
  | "scheduleDate"
  | "steps"
  | "repeatDays"
  | "repeatWeeks";

export type WorkoutRepeatResult =
  | { ok: true; inputs: EventWriteInput[] }
  | { ok: false; errors: Partial<Record<WorkoutRepeatErrorField, string>> };

/**
 * Build one workout calendar event, or repeated copies on chosen weekdays for
 * a number of weeks. The first day is the week of the schedule date and the
 * schedule date starts the range. The API allows 30 writes a minute, so one
 * repeat adds at most 20 workouts.
 */
export function buildRepeatedWorkoutEventInputs(
  plan: GarminWorkoutPlan,
  weekdays: readonly number[],
  weeksValue: string | number,
  unitSystem: UnitSystem,
): WorkoutRepeatResult {
  const first = buildWorkoutEventInput(plan, unitSystem);
  if (!first.ok) {
    return {
      ok: false,
      errors: { [first.field ?? "steps"]: first.message },
    };
  }
  if (weekdays.length === 0) return { ok: true, inputs: [first.input] };

  const validDays = weekdays.every(
    (day) => Number.isInteger(day) && day >= 0 && day <= 6,
  );
  if (!validDays) {
    return {
      ok: false,
      errors: { repeatDays: "Choose days from Monday to Sunday." },
    };
  }
  const selected = new Set(weekdays);
  const weeksText = String(weeksValue).trim();
  const weeks = Number(weeksText);
  if (!weeksText || !Number.isInteger(weeks) || weeks < 1 || weeks > 12) {
    return {
      ok: false,
      errors: { repeatWeeks: "Enter 1 to 12 weeks." },
    };
  }

  const startDate = dateKeyFromDateTime(first.input.startDateLocal);
  if (!startDate) {
    return {
      ok: false,
      errors: { scheduleDate: "Choose a valid date." },
    };
  }
  const weekStart = startOfWeekKey(startDate, 1);
  const lastDay = addDays(weekStart, weeks * 7 - 1);
  const inputs: EventWriteInput[] = [];

  for (let offset = 0; offset < weeks * 7; offset += 1) {
    const day = addDays(weekStart, offset);
    if (day < startDate || day > lastDay) continue;
    if (!selected.has(weekdayOfKey(day))) continue;
    if (inputs.length >= MAX_REPEAT_EVENTS) {
      return {
        ok: false,
        errors: {
          repeatWeeks: `Repeat can add up to ${MAX_REPEAT_EVENTS} workouts. Choose fewer days or weeks.`,
        },
      };
    }
    inputs.push({ ...first.input, startDateLocal: day, endDateLocal: null });
  }

  if (inputs.length === 0) {
    return {
      ok: false,
      errors: {
        repeatDays: "No chosen weekday falls in this date range. Add a day or move the date earlier.",
      },
    };
  }
  return { ok: true, inputs };
}
