import { describe, expect, it } from "vitest";
import { addDays, eachDayKey, startOfWeekKey } from "@/lib/date-keys";
import {
  buildRadarProfile,
  type RadarInput,
} from "@/lib/progress/radar";
import type { RadarAxisKey } from "@/lib/progress/types";
import {
  makeActivity,
  makeGarminDay,
  makeWellness,
  makeZones,
} from "./helpers/progress-fixtures";

const TODAY = "2026-12-19";

function input(overrides: Partial<RadarInput> = {}): RadarInput {
  return {
    today: TODAY,
    activities: [],
    events: [],
    wellness: [],
    zoneSummaries: [],
    garminDays: [],
    ...overrides,
  };
}

function axisByKey(
  axes: ReturnType<typeof buildRadarProfile>,
  key: RadarAxisKey,
) {
  return axes.find((axis) => axis.key === key)!;
}

function aerobicRide(id: string, day: string) {
  return makeActivity({
    id,
    name: "Aerobic ride",
    type: "Ride",
    startDateLocal: `${day}T07:00:00`,
    startDate: `${day}T12:00:00Z`,
    movingTimeSeconds: 3600,
    trainingLoad: 40,
  });
}

describe("buildRadarProfile", () => {
  it("returns five unavailable axes with no data and never NaN", () => {
    const axes = buildRadarProfile(input());
    expect(axes.map((axis) => axis.key)).toEqual([
      "endurance",
      "threshold",
      "vo2max",
      "consistency",
      "recovery",
    ]);
    for (const axis of axes) {
      expect(axis.available).toBe(false);
      expect(axis.score).toBe(0);
      expect(axis.delta30d).toBeNull();
      expect(axis.explanation.length).toBeGreaterThan(0);
      expect(Number.isNaN(axis.score)).toBe(false);
    }
    expect(axisByKey(axes, "recovery").note).toContain("Garmin");
  });

  it("scores endurance from six-week aerobic time and easy-zone share", () => {
    const days = [0, 1, 2, 3, 4, 5].map((index) => addDays(TODAY, -5 * index));
    const activities = days.map((day, index) => aerobicRide(`r${index}`, day));
    const zoneSummaries = days.map((_, index) =>
      makeZones(`r${index}`, [{ zone: 2, seconds: 3600 }]),
    );

    const withZones = buildRadarProfile(input({ activities, zoneSummaries }));
    const endurance = axisByKey(withZones, "endurance");
    expect(endurance.available).toBe(true);
    expect(endurance.score).toBe(52);

    const volumeOnly = buildRadarProfile(input({ activities }));
    expect(axisByKey(volumeOnly, "endurance").score).toBe(20);
  });

  it("compares threshold efforts with the 90-day baseline and reports a 30-day delta", () => {
    const recent = makeActivity({
      id: "recent-ride",
      type: "Ride",
      startDateLocal: "2026-12-10T07:00:00",
      startDate: "2026-12-10T12:00:00Z",
      movingTimeSeconds: 1800,
      averageWatts: 200,
      averageHeartRate: 140,
    });
    const baseline = makeActivity({
      id: "baseline-ride",
      type: "Ride",
      startDateLocal: "2026-10-25T07:00:00",
      startDate: "2026-10-25T12:00:00Z",
      movingTimeSeconds: 1800,
      averageWatts: 220,
      averageHeartRate: 140,
    });
    const axes = buildRadarProfile(
      input({ activities: [recent, baseline] }),
    );
    const threshold = axisByKey(axes, "threshold");
    expect(threshold.available).toBe(true);
    expect(threshold.score).toBe(43);
    expect(threshold.delta30d).toBe(-17);
  });

  it("reports a building baseline and missing recent efforts for threshold", () => {
    const recentOnly = makeActivity({
      id: "recent-ride",
      type: "Ride",
      startDateLocal: "2026-12-10T07:00:00",
      startDate: "2026-12-10T12:00:00Z",
      movingTimeSeconds: 1800,
      averageWatts: 200,
      averageHeartRate: 140,
    });
    const building = axisByKey(
      buildRadarProfile(input({ activities: [recentOnly] })),
      "threshold",
    );
    expect(building.available).toBe(true);
    expect(building.score).toBe(60);
    expect(building.note).toContain("baseline");

    const baselineOnly = makeActivity({
      id: "old-ride",
      type: "Ride",
      startDateLocal: "2026-10-25T07:00:00",
      startDate: "2026-10-25T12:00:00Z",
      movingTimeSeconds: 1800,
      averageWatts: 220,
      averageHeartRate: 140,
    });
    const missing = axisByKey(
      buildRadarProfile(input({ activities: [baselineOnly] })),
      "threshold",
    );
    expect(missing.available).toBe(false);
    expect(missing.note).toContain("last 30 days");
  });

  it("counts VO2 max sessions from zone 4 time or load per hour fallback", () => {
    const zoned = makeActivity({
      id: "vo2-zoned",
      type: "Ride",
      startDateLocal: "2026-12-15T07:00:00",
      startDate: "2026-12-15T12:00:00Z",
      movingTimeSeconds: 3600,
      trainingLoad: 60,
    });
    const loaded = makeActivity({
      id: "vo2-loaded",
      type: "Ride",
      startDateLocal: "2026-12-18T07:00:00",
      startDate: "2026-12-18T12:00:00Z",
      movingTimeSeconds: 3600,
      trainingLoad: 120,
    });
    const easy = makeActivity({
      id: "easy-ride",
      type: "Ride",
      startDateLocal: "2026-12-17T07:00:00",
      startDate: "2026-12-17T12:00:00Z",
      movingTimeSeconds: 3600,
      trainingLoad: 40,
    });
    const zoneSummaries = [
      makeZones("vo2-zoned", [
        { zone: 2, seconds: 2700 },
        { zone: 4, seconds: 900 },
      ]),
    ];
    const axes = buildRadarProfile(
      input({ activities: [zoned, loaded, easy], zoneSummaries }),
    );
    const vo2 = axisByKey(axes, "vo2max");
    expect(vo2.available).toBe(true);
    expect(vo2.score).toBe(25);

    const low = axisByKey(
      buildRadarProfile(input({ activities: [easy] })),
      "vo2max",
    );
    expect(low.available).toBe(true);
    expect(low.score).toBe(0);
  });

  it("scores consistency from the last eight weekly scores", () => {
    const currentWeek = startOfWeekKey(TODAY, 1);
    const activities = [];
    for (let weekIndex = 7; weekIndex >= 0; weekIndex -= 1) {
      const weekStart = addDays(currentWeek, -7 * weekIndex);
      for (let dayOffset = 0; dayOffset < 5; dayOffset += 1) {
        const day = addDays(weekStart, dayOffset);
        activities.push(
          makeActivity({
            id: `${weekStart}-${dayOffset}`,
            startDateLocal: `${day}T07:00:00`,
            startDate: `${day}T12:00:00Z`,
            movingTimeSeconds: 1800,
            trainingLoad: 20,
            distanceMeters: 5000,
          }),
        );
      }
    }
    const axes = buildRadarProfile(input({ activities }));
    const consistency = axisByKey(axes, "consistency");
    expect(consistency.available).toBe(true);
    expect(consistency.score).toBe(100);
    expect(consistency.delta30d).toBe(0);
  });

  it("scores recovery from Garmin days and wellness fallback", () => {
    const days = eachDayKey(addDays(TODAY, -13), TODAY);
    const garminDays = days.map((day) =>
      makeGarminDay(day, {
        sleepSeconds: 8 * 3600,
        hrv: 70,
        hrvStatus: "BALANCED",
        restingHeartRate: day >= addDays(TODAY, -6) ? 48 : 52,
      }),
    );
    const garminAxes = buildRadarProfile(input({ garminDays }));
    const garminRecovery = axisByKey(garminAxes, "recovery");
    expect(garminRecovery.available).toBe(true);
    expect(garminRecovery.score).toBe(100);
    expect(garminRecovery.delta30d).toBeNull();
    expect(garminRecovery.note).toBeUndefined();

    const wellnessAxes = buildRadarProfile(
      input({
        wellness: [makeWellness(TODAY, { sleepSeconds: 6 * 3600 })],
      }),
    );
    const wellnessRecovery = axisByKey(wellnessAxes, "recovery");
    expect(wellnessRecovery.available).toBe(true);
    expect(wellnessRecovery.score).toBe(50);
    expect(wellnessRecovery.note).toContain("intervals.icu");
  });
});
