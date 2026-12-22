import {
  buildGarminWorkoutPlan,
  type GarminWorkoutSport,
} from "@/lib/garmin-mcp/workout-spec";
import {
  buildStructuredWorkoutDescription,
  summarizeWorkoutPlan,
} from "@/lib/workout-planning";
import type { WorkoutLibraryEntry } from "@/lib/workout-library";
import {
  metersToDisplayDistance,
  type UnitSystem,
} from "@/lib/units";

/** Event sport used when a saved structured workout becomes a planned activity. */
export const WORKOUT_SPORT_EVENT_TYPES: Record<GarminWorkoutSport, string> = {
  running: "Run",
  cycling: "Ride",
  swimming: "Swim",
  other: "Other",
};

export type PlannedActivitySeed = {
  name: string;
  sport: string;
  description: string;
  durationMinutes: string;
  distance: string;
};

export type WorkoutSeedResult =
  | { ok: true; fields: PlannedActivitySeed }
  | { ok: false; message: string };

/**
 * Turn a saved coach workout into prefilled fields for the planned activity
 * form. The structured steps become the activity description, and the total
 * time and distance become the planned targets.
 */
export function workoutEntryToActivitySeed(
  entry: WorkoutLibraryEntry,
  unitSystem: UnitSystem,
): WorkoutSeedResult {
  const built = buildGarminWorkoutPlan(entry.form, unitSystem);
  if (!built.ok) {
    return {
      ok: false,
      message: "This saved workout has an error. Open it in the workout library to fix it.",
    };
  }
  const { plan } = built;
  const totals = summarizeWorkoutPlan(plan);
  const description = buildStructuredWorkoutDescription(plan);
  const durationMinutes =
    totals.movingTimeSeconds !== null
      ? String(Math.max(1, Math.round(totals.movingTimeSeconds / 60)))
      : "";
  const distance =
    totals.distanceMeters !== null
      ? String(
          Math.round(
            metersToDisplayDistance(totals.distanceMeters, unitSystem) * 100,
          ) / 100,
        )
      : "";
  return {
    ok: true,
    fields: {
      name: (plan.name.trim() || entry.name).slice(0, 160),
      sport: WORKOUT_SPORT_EVENT_TYPES[plan.sport] ?? "Other",
      description,
      durationMinutes,
      distance,
    },
  };
}
