import { z } from "zod";
import {
  GARMIN_WORKOUT_SPORTS,
  defaultWorkoutForm,
  type WorkoutFormValues,
} from "@/lib/garmin-mcp/workout-spec";

/** Saved workouts live in this browser, not on a server. */
export const WORKOUT_LIBRARY_STORAGE_KEY = "zone2:workout-library:v1";
export const WORKOUT_LIBRARY_MAX_ENTRIES = 100;

export type WorkoutLibraryEntry = {
  id: string;
  name: string;
  savedAt: string;
  form: WorkoutFormValues;
};

export const workoutFormSchema = z.object({
  name: z.string().max(120).catch(""),
  sport: z.enum(GARMIN_WORKOUT_SPORTS).catch("running"),
  scheduleDate: z.string().max(32).catch(""),
  description: z.string().max(500).catch(""),
  warmupMinutes: z.string().max(16).catch("10"),
  warmupZone: z.string().max(4).catch("0"),
  warmupPaceFast: z.string().max(16).catch(""),
  warmupPaceSlow: z.string().max(16).catch(""),
  repeats: z.string().max(16).catch("5"),
  intervalMode: z.enum(["time", "distance"]).catch("distance"),
  intervalMinutes: z.string().max(16).catch("5"),
  intervalDistance: z.string().max(16).catch("1"),
  intervalTarget: z.enum(["none", "zone", "pace"]).catch("none"),
  intervalZone: z.string().max(4).catch("3"),
  paceFast: z.string().max(16).catch("4:30"),
  paceSlow: z.string().max(16).catch("4:45"),
  recoveryMinutes: z.string().max(16).catch("2"),
  recoveryZone: z.string().max(4).catch("0"),
  cooldownMinutes: z.string().max(16).catch("10"),
  cooldownZone: z.string().max(4).catch("0"),
  cooldownPaceFast: z.string().max(16).catch(""),
  cooldownPaceSlow: z.string().max(16).catch(""),
  repeatDays: z.array(z.number().int().min(0).max(6)).max(7).catch([]),
  repeatWeeks: z.string().max(16).catch("4"),
});

const entrySchema = z.object({
  id: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(120),
  savedAt: z.string().trim().min(1).max(40),
  form: workoutFormSchema,
});

const librarySchema = z.array(entrySchema).max(WORKOUT_LIBRARY_MAX_ENTRIES);

/** Read saved workouts from stored JSON. Bad values fall back to an empty list. */
export function parseWorkoutLibrary(raw: string | null): WorkoutLibraryEntry[] {
  if (!raw) return [];
  try {
    const parsed = librarySchema.safeParse(JSON.parse(raw) as unknown);
    if (!parsed.success) return [];
    return parsed.data;
  } catch {
    return [];
  }
}

export function serializeWorkoutLibrary(
  entries: readonly WorkoutLibraryEntry[],
): string {
  return JSON.stringify(entries.slice(0, WORKOUT_LIBRARY_MAX_ENTRIES));
}

/**
 * Make a library entry from a builder form. Dates and repeat settings are
 * cleared so a saved workout is a reusable template, not a scheduled copy.
 */
export function createWorkoutLibraryEntry(
  form: WorkoutFormValues,
  options: { id: string; now: string },
): WorkoutLibraryEntry {
  const name = form.name.trim().slice(0, 120) || "Untitled workout";
  return {
    id: options.id,
    name,
    savedAt: options.now,
    form: {
      ...defaultWorkoutForm(),
      ...form,
      name,
      scheduleDate: "",
      repeatDays: [],
      repeatWeeks: "4",
    },
  };
}
