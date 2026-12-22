import { describe, expect, it } from "vitest";
import type { GarminWorkoutPlan } from "@/lib/garmin-mcp/workout-spec";
import {
  WORKOUT_REPEAT_WEEKDAY_OPTIONS,
  buildIntervalsWorkoutText,
  buildRepeatedWorkoutEventInputs,
  buildWorkoutEventInput,
  buildZwoWorkout,
  describeWorkoutForCalendar,
  summarizeWorkoutPlan,
  workoutExportFilename,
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

  it("writes native intervals.icu workout steps", () => {
    expect(buildIntervalsWorkoutText(PLAN)).toBe(
      [
        "- Warm up 10m",
        "",
        "5x",
        "- 1km 4:30-4:45/km Pace",
        "- Recovery 1m30s",
        "",
        "- Cool down 5m",
      ].join("\n"),
    );

    const event = buildWorkoutEventInput(PLAN, "metric");
    expect(event.ok).toBe(true);
    if (!event.ok) return;
    expect(event.input.description).toContain("Threshold set\n\n- Warm up 10m");
    expect(event.input.description).toContain("5x\n- 1km 4:30-4:45/km Pace");
  });

  it("writes lap-button recovery steps and heart-rate targets", () => {
    const plan: GarminWorkoutPlan = {
      name: "Bike tempo",
      sport: "cycling",
      scheduleDate: "2026-12-23",
      steps: [
        {
          kind: "warmup",
          duration: { type: "time", seconds: 600 },
          target: { type: "heart_rate_zone", zone: 2 },
        },
        {
          kind: "repeat",
          times: 3,
          steps: [
            {
              kind: "interval",
              duration: { type: "time", seconds: 300 },
              target: { type: "heart_rate_zone", zone: 4 },
            },
            { kind: "recovery", duration: { type: "lap_button" } },
          ],
        },
      ],
    };
    expect(buildIntervalsWorkoutText(plan)).toBe(
      [
        "- Warm up 10m Z2 HR",
        "",
        "3x",
        "- 5m Z4 HR",
        "- Recovery 2m press lap",
      ].join("\n"),
    );
  });

  it("keeps the calendar description under the 1000 character limit", () => {
    const longSteps = Array.from({ length: 12 }, () => ({
      kind: "repeat" as const,
      times: 20,
      steps: [
        {
          kind: "interval" as const,
          duration: { type: "distance" as const, meters: 1_000 },
          target: { type: "pace" as const, fastest: "4:30", slowest: "4:45" },
        },
        {
          kind: "recovery" as const,
          duration: { type: "time" as const, seconds: 90 },
        },
      ],
    }));
    const event = buildWorkoutEventInput(
      { ...PLAN, description: "x".repeat(500), steps: longSteps },
      "metric",
    );
    expect(event.ok).toBe(true);
    if (!event.ok) return;
    expect(event.input.description!.length).toBeLessThanOrEqual(1000);
    expect(event.input.description).toContain("- 1km 4:30-4:45/km Pace");
  });

  it("exports a ZWO file with sport, steps, and repeated work", () => {
    const zwo = buildZwoWorkout(PLAN);
    expect(zwo).toContain('<sportType>run</sportType>');
    expect(zwo).toContain("<name>5 × 1 km intervals</name>");
    expect(zwo).toContain('<Warmup Duration="600"');
    expect(zwo).toContain('<IntervalsT Repeat="5"');
    expect(zwo).toContain('OnDuration="278"');
    expect(zwo).toContain('OffDuration="90"');
    expect(zwo).toContain('<Cooldown Duration="300"');
    expect(zwo).toContain("<workout>");
    expect(zwo).toContain("</workout_file>");

    const swim = buildZwoWorkout({ ...PLAN, sport: "swimming" });
    expect(swim).toContain("<sportType>swim</sportType>");
  });

  it("builds a safe ZWO filename from the workout name", () => {
    expect(workoutExportFilename(PLAN)).toBe("5-1-km-intervals.zwo");
    expect(
      workoutExportFilename({ ...PLAN, name: "  " }),
    ).toBe("workout.zwo");
  });

  it("repeats a workout on chosen weekdays for a number of weeks", () => {
    const single = buildRepeatedWorkoutEventInputs(PLAN, [], "4", "metric");
    expect(single.ok).toBe(true);
    if (single.ok) expect(single.inputs).toHaveLength(1);

    // 2026-12-22 is a Tuesday. Weekday 1 = Monday, 3 = Wednesday, 5 = Friday.
    const repeated = buildRepeatedWorkoutEventInputs(
      PLAN,
      [1, 3, 5],
      "2",
      "metric",
    );
    expect(repeated.ok).toBe(true);
    if (!repeated.ok) return;
    expect(repeated.inputs.map((input) => input.startDateLocal)).toEqual([
      "2026-12-23",
      "2026-12-25",
      "2026-12-28",
      "2026-12-30",
      "2027-01-01",
    ]);
    expect(repeated.inputs.every((input) => input.category === "WORKOUT")).toBe(
      true,
    );
    expect(repeated.inputs[0]?.type).toBe("Run");
    expect(
      WORKOUT_REPEAT_WEEKDAY_OPTIONS.map((option) => option.label),
    ).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
  });

  it("validates workout repeat settings and the 20 workout limit", () => {
    const missingDate = buildRepeatedWorkoutEventInputs(
      { ...PLAN, scheduleDate: null },
      [1],
      "4",
      "metric",
    );
    expect(missingDate.ok).toBe(false);
    if (!missingDate.ok) {
      expect(missingDate.errors.scheduleDate).toContain("Choose a date");
    }

    const noWeeks = buildRepeatedWorkoutEventInputs(PLAN, [1], "0", "metric");
    expect(noWeeks.ok).toBe(false);
    if (!noWeeks.ok) expect(noWeeks.errors.repeatWeeks).toContain("1 to 12");

    const badDay = buildRepeatedWorkoutEventInputs(PLAN, [9], "2", "metric");
    expect(badDay.ok).toBe(false);
    if (!badDay.ok) expect(badDay.errors.repeatDays).toBeTruthy();

    const tooMany = buildRepeatedWorkoutEventInputs(
      PLAN,
      [1, 2, 3, 4, 5],
      "5",
      "metric",
    );
    expect(tooMany.ok).toBe(false);
    if (!tooMany.ok) {
      expect(tooMany.errors.repeatWeeks).toContain("20");
    }
  });
});
