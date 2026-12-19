import { describe, expect, it } from "vitest";
import type { GarminWorkoutPlan } from "@/lib/garmin-mcp/workout-spec";
import {
  buildWorkoutEventInput,
  describeWorkoutForCalendar,
  summarizeWorkoutPlan,
} from "@/lib/workout-planning";

const PLAN: GarminWorkoutPlan = {
  name: "5 × 1 km intervals",
  sport: "running",
  description: "Threshold set",
  scheduleDate: "2026-12-22",
  steps: [
    { kind: "warmup", duration: { type: "time", seconds: 600 } },
    {
      kind: "repeat",
      times: 5,
      steps: [
        {
          kind: "interval",
          duration: { type: "distance", meters: 1000 },
          target: { type: "pace", fastest: "4:30", slowest: "4:45" },
        },
        { kind: "recovery", duration: { type: "time", seconds: 90 } },
      ],
    },
    { kind: "cooldown", duration: { type: "time", seconds: 300 } },
  ],
};

describe("workout planning helpers", () => {
  it("sums time and distance across repeated steps", () => {
    expect(summarizeWorkoutPlan(PLAN)).toEqual({
      movingTimeSeconds: 600 + 5 * 90 + 300,
      distanceMeters: 5000,
    });
  });

  it("ignores lap-button steps and too-short totals", () => {
    expect(
      summarizeWorkoutPlan({
        name: "Short",
        sport: "other",
        scheduleDate: null,
        steps: [{ kind: "interval", duration: { type: "lap_button" } }],
      }),
    ).toEqual({ movingTimeSeconds: null, distanceMeters: null });
  });

  it("builds an intervals.icu workout event from the plan", () => {
    const result = buildWorkoutEventInput(PLAN, "metric");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.input).toEqual({
      category: "WORKOUT",
      type: "Run",
      name: "5 × 1 km intervals",
      description: expect.stringContaining("Threshold set"),
      startDateLocal: "2026-12-22",
      endDateLocal: null,
      plannedTimeSeconds: 1350,
      plannedDistanceMeters: 5000,
      plannedLoad: null,
    });
    expect(result.input.description).toContain("- ");
  });

  it("requires a schedule date for the calendar", () => {
    const result = buildWorkoutEventInput(
      { ...PLAN, scheduleDate: null },
      "metric",
    );
    expect(result).toEqual({
      ok: false,
      field: "scheduleDate",
      message: "Choose a date to add this workout to your calendar.",
    });
  });

  it("rejects an empty workout name", () => {
    const result = buildWorkoutEventInput({ ...PLAN, name: "   " }, "metric");
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.field).toBe("name");
  });

  it("maps cycling and swimming to event sports", () => {
    const cycling = buildWorkoutEventInput(
      { ...PLAN, sport: "cycling" },
      "metric",
    );
    const swimming = buildWorkoutEventInput(
      { ...PLAN, sport: "swimming" },
      "imperial",
    );
    expect(cycling.ok && cycling.input.type).toBe("Ride");
    expect(swimming.ok && swimming.input.type).toBe("Swim");
  });

  it("writes readable notes with duration and distance", () => {
    const notes = describeWorkoutForCalendar(PLAN, "metric");
    expect(notes).toContain("Threshold set");
    expect(notes).toContain("5 × (");
    expect(notes).toContain("Cool down");
    expect(notes ?? "").not.toMatch(/[{}]/);
  });
});
