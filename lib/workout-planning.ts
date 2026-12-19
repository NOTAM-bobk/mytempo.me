import {
  describeWorkoutPlan,
  type GarminWorkoutPlan,
  type GarminWorkoutSport,
  type GarminWorkoutStep,
} from "@/lib/garmin-mcp/workout-spec";
import { eventWriteSchema, type EventWriteInput } from "@/lib/planning";
import type { UnitSystem } from "@/lib/units";

const SPORT_EVENT_TYPES: Record<GarminWorkoutSport, string> = {
  running: "Run",
  cycling: "Ride",
  swimming: "Swim",
  other: "Other",
};

const MIN_EVENT_TIME_SECONDS = 60;
const MAX_EVENT_TIME_SECONDS = 7 * 86_400;
const MAX_EVENT_DISTANCE_METERS = 1_000_000;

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

export type WorkoutEventResult =
  | { ok: true; input: EventWriteInput }
  | { ok: false; field?: "name" | "scheduleDate" | "steps"; message: string };

/**
 * Turn a Garmin workout plan into the same event payload the calendar editor
 * sends to intervals.icu. A date is required because calendar events need one.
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
  const parsed = eventWriteSchema.safeParse({
    category: "WORKOUT",
    type: SPORT_EVENT_TYPES[plan.sport] ?? "Other",
    name: plan.name,
    description: describeWorkoutForCalendar(plan, unitSystem),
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
