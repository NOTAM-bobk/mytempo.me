import { describe, expect, it } from "vitest";
import { defaultWorkoutForm } from "@/lib/garmin-mcp/workout-spec";
import {
  createWorkoutLibraryEntry,
  estimateWorkoutLibraryMinutes,
  libraryEntrySavedDay,
  libraryWorkoutToEventFields,
} from "@/lib/workout-library";

function entryFor(
  patch: Partial<ReturnType<typeof defaultWorkoutForm>>,
  name = "Saved workout",
) {
  return createWorkoutLibraryEntry(
    { ...defaultWorkoutForm(), ...patch, name },
    { id: "workout:test", now: "2026-12-21T10:00:00.000Z" },
  );
}

describe("library workout to event fields", () => {
  it("fills a time-based ride as a WORKOUT event", () => {
    const entry = entryFor(
      {
        sport: "cycling",
        description: "Steady threshold blocks",
        warmupMinutes: "10",
        repeats: "4",
        intervalMode: "time",
        intervalMinutes: "5",
        intervalTarget: "zone",
        intervalZone: "4",
        recoveryMinutes: "2",
        cooldownMinutes: "10",
      },
      "Threshold ride",
    );

    const fields = libraryWorkoutToEventFields(entry, "metric");

    expect(fields.category).toBe("WORKOUT");
    expect(fields.type).toBe("Ride");
    expect(fields.name).toBe("Threshold ride");
    expect(fields.durationMinutes).toBe("48");
    expect(fields.distance).toBe("");
    expect(fields.description).toContain("Steady threshold blocks");
    expect(fields.description).toContain("- Warm up · 10 min");
    expect(fields.description).toContain("4 × (5 min · Z4 + 2 min)");
    expect(fields.description).toContain("- Cool down · 10 min");
    expect(estimateWorkoutLibraryMinutes(entry, "metric")).toBe(48);
  });

  it("estimates interval time and distance from a distance-based run", () => {
    const entry = entryFor(
      {
        sport: "running",
        warmupMinutes: "10",
        repeats: "5",
        intervalMode: "distance",
        intervalDistance: "1",
        intervalTarget: "pace",
        paceFast: "4:30",
        paceSlow: "4:45",
        recoveryMinutes: "2",
        cooldownMinutes: "10",
      },
      "5 × 1 km intervals",
    );

    const metric = libraryWorkoutToEventFields(entry, "metric");
    expect(metric.type).toBe("Run");
    expect(metric.durationMinutes).toBe("53");
    expect(metric.distance).toBe("5");
    expect(metric.description).toContain("5 × (1 km · 4:30–4:45 /km + 2 min)");

    // Saved distances use the athlete's current display units, so the same
    // saved "1" stays 5 display units while the labels switch to miles.
    const imperial = libraryWorkoutToEventFields(entry, "imperial");
    expect(imperial.distance).toBe("5");
    expect(imperial.description).toContain(
      "5 × (1 mi · 4:30–4:45 /km + 2 min)",
    );
  });

  it("maps every saved sport and keeps names and notes within event limits", () => {
    const longName = "Long workout ".repeat(20).trim();
    const longNotes = "Notes for the session. ".repeat(40).trim();

    expect(
      libraryWorkoutToEventFields(
        entryFor({ sport: "swimming", description: longNotes }, longName),
        "metric",
      ),
    ).toMatchObject({ type: "Swim", name: longName.slice(0, 120) });

    const other = libraryWorkoutToEventFields(
      entryFor({ sport: "other" }, "Mobility"),
      "metric",
    );
    expect(other.type).toBe("Other");

    const fields = libraryWorkoutToEventFields(
      entryFor({ sport: "swimming", description: longNotes }, longName),
      "metric",
    );
    expect(fields.name.length).toBeLessThanOrEqual(160);
    expect(fields.description.length).toBeLessThanOrEqual(1000);
  });

  it("returns a safe fallback when a saved form is incomplete", () => {
    const entry = entryFor(
      {
        sport: "swimming",
        description: "Old notes",
        repeats: "",
      },
      "Broken swim",
    );

    expect(libraryWorkoutToEventFields(entry, "metric")).toEqual({
      category: "WORKOUT",
      type: "Swim",
      name: "Broken swim",
      description: "Old notes",
      durationMinutes: "",
      distance: "",
    });
    expect(estimateWorkoutLibraryMinutes(entry, "metric")).toBeNull();
  });

  it("reads the saved day only from valid timestamps", () => {
    const entry = entryFor({});
    expect(libraryEntrySavedDay(entry)).toBe("2026-12-21");
    expect(
      libraryEntrySavedDay({ ...entry, savedAt: "not-a-date" }),
    ).toBeNull();
  });
});
