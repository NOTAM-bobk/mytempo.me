import { describe, expect, it } from "vitest";
import { defaultWorkoutForm } from "@/lib/garmin-mcp/workout-spec";
import {
  WORKOUT_LIBRARY_MAX_ENTRIES,
  WORKOUT_LIBRARY_STORAGE_KEY,
  createWorkoutLibraryEntry,
  parseWorkoutLibrary,
  serializeWorkoutLibrary,
} from "@/lib/workout-library";

describe("workout library storage", () => {
  it("returns an empty list for missing or bad data", () => {
    expect(parseWorkoutLibrary(null)).toEqual([]);
    expect(parseWorkoutLibrary("")).toEqual([]);
    expect(parseWorkoutLibrary("{not json")).toEqual([]);
    expect(parseWorkoutLibrary(JSON.stringify([{ id: "x" }]))).toEqual([]);
    expect(WORKOUT_LIBRARY_STORAGE_KEY).toBe("zone2:workout-library:v1");
  });

  it("saves a reusable template without dates or repeat settings", () => {
    const entry = createWorkoutLibraryEntry(
      {
        ...defaultWorkoutForm(),
        name: "  5 × 1 km intervals  ",
        description: "Threshold set",
        repeats: "5",
        repeatDays: [1, 3],
        repeatWeeks: "6",
        scheduleDate: "2026-12-22",
      },
      { id: "workout:1", now: "2026-12-21T10:00:00.000Z" },
    );
    expect(entry).toMatchObject({
      id: "workout:1",
      name: "5 × 1 km intervals",
      savedAt: "2026-12-21T10:00:00.000Z",
    });
    expect(entry.form).toMatchObject({
      name: "5 × 1 km intervals",
      description: "Threshold set",
      repeats: "5",
      scheduleDate: "",
      repeatDays: [],
      repeatWeeks: "4",
    });

    const roundTrip = parseWorkoutLibrary(serializeWorkoutLibrary([entry]));
    expect(roundTrip).toEqual([entry]);
  });

  it("falls back to a name and default fields for old or partial forms", () => {
    const fallback = createWorkoutLibraryEntry(defaultWorkoutForm(), {
      id: "workout:2",
      now: "2026-12-21T11:00:00.000Z",
    });
    expect(fallback.name).toBe("Untitled workout");

    const partial = parseWorkoutLibrary(
      JSON.stringify([
        {
          id: "workout:old",
          name: "Old tempo",
          savedAt: "2026-01-01T00:00:00.000Z",
          form: { name: "Old tempo", sport: "cycling", repeats: "3" },
        },
      ]),
    );
    expect(partial).toHaveLength(1);
    expect(partial[0]?.form).toMatchObject({
      name: "Old tempo",
      sport: "cycling",
      repeats: "3",
      intervalMode: "distance",
      repeatDays: [],
    });
  });

  it("caps saved entries and rejects unknown sports", () => {
    const entries = Array.from({ length: WORKOUT_LIBRARY_MAX_ENTRIES + 5 }, (_, index) => ({
      id: `workout:${index}`,
      name: `Workout ${index}`,
      savedAt: "2026-12-21T10:00:00.000Z",
      form: defaultWorkoutForm(),
    }));
    expect(parseWorkoutLibrary(serializeWorkoutLibrary(entries))).toHaveLength(
      WORKOUT_LIBRARY_MAX_ENTRIES,
    );

    const unknownSport = parseWorkoutLibrary(
      JSON.stringify([
        {
          id: "workout:1",
          name: "Bad sport",
          savedAt: "2026-12-21T10:00:00.000Z",
          form: { ...defaultWorkoutForm(), sport: "rowing" },
        },
      ]),
    );
    expect(unknownSport[0]?.form.sport).toBe("running");
  });
});
