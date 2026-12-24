import { describe, expect, it } from "vitest";
import {
  buildAthleteCurve,
  combineCurveSets,
  computePaceCurvePoints,
  computePowerCurvePoints,
  curveLabel,
  curveSpecRange,
  daysBetweenKeys,
  mergeCurvePoints,
  PACE_CURVE_METERS,
  POWER_CURVE_SECONDS,
} from "@/lib/curves";

describe("curve helpers", () => {
  it("parses curve specs and labels", () => {
    expect(curveSpecRange("r.2026-12-01.2026-12-20")).toEqual({
      oldest: "2026-12-01",
      newest: "2026-12-20",
      days: 20,
    });
    expect(curveSpecRange("all")).toBeNull();
    expect(curveSpecRange("r.2026-12-20.2026-12-01")).toBeNull();
    expect(curveSpecRange("r.bad.range")).toBeNull();
    expect(curveLabel("all")).toBe("All time");
    expect(curveLabel("r.2026-12-01.2026-12-20")).toBe(
      "2026-12-01 to 2026-12-20",
    );
    expect(daysBetweenKeys("2026-12-01", "2026-12-01")).toBe(1);
    expect(daysBetweenKeys("2026-12-01", "2026-12-31")).toBe(31);
    expect(curveLabel("custom")).toBe("custom");
  });

  it("computes best mean power for durations from a stepped stream", () => {
    const time = [0, 10, 20, 30, 40, 50, 60, 70];
    const watts = [200, 200, 200, 200, 400, 400, 400, 200];
    const points = computePowerCurvePoints(time, watts, "g201", [5, 10, 30, 60, 70, 80]);
    expect(points).toEqual([
      { x: 5, y: 400, activityId: "g201" },
      { x: 10, y: 400, activityId: "g201" },
      { x: 30, y: 400, activityId: "g201" },
      { x: 60, y: 300, activityId: "g201" },
      { x: 70, y: 286, activityId: "g201" },
    ]);
  });

  it("treats missing power as zero and ignores streams without power", () => {
    const zeros = computePowerCurvePoints(
      [0, 10, 20, 30],
      [100, null, 100, null],
      null,
      [10, 20],
    );
    expect(zeros).toEqual([
      { x: 10, y: 100, activityId: null },
      { x: 20, y: 50, activityId: null },
    ]);
    expect(computePowerCurvePoints([0, 10, 20], [null, 0, null])).toEqual([]);
    expect(computePowerCurvePoints([0], [300])).toEqual([]);
    expect(computePowerCurvePoints([5, 5, 5], [300, 300, 300])).toEqual([]);
  });

  it("keeps power curves non-increasing over longer durations", () => {
    const time: number[] = [];
    const watts: number[] = [];
    for (let second = 0; second <= 600; second += 1) {
      time.push(second);
      watts.push(second < 120 ? 420 : second < 300 ? 300 : 220);
    }
    const points = computePowerCurvePoints(time, watts, null, [5, 30, 120, 300, 600]);
    expect(points.map((point) => point.x)).toEqual([5, 30, 120, 300, 600]);
    for (let index = 1; index < points.length; index += 1) {
      expect(points[index]!.y).toBeLessThanOrEqual(points[index - 1]!.y);
    }
    expect(points[0]!.y).toBe(420);
    expect(points[2]!.y).toBe(420);
    expect(points[4]!.y).toBeLessThan(300);
  });

  it("computes best pace times from distance streams and interpolates", () => {
    const time = [0, 60, 120, 180, 240, 300];
    const distance = [0, 250, 500, 750, 1000, 1250];
    const points = computePaceCurvePoints(time, distance, [], "g301", [
      200, 400, 1000, 1500,
    ]);
    expect(points).toEqual([
      { x: 200, y: 48, activityId: "g301" },
      { x: 400, y: 96, activityId: "g301" },
      { x: 1000, y: 240, activityId: "g301" },
    ]);
  });

  it("uses the fastest segment when pace varies", () => {
    // 0-1000 m at 5:00/km, then 1000-2000 m at 3:00/km.
    const time = [0, 150, 300, 330, 360, 390, 420];
    const distance = [0, 500, 1000, 1200, 1400, 1600, 1800];
    const points = computePaceCurvePoints(time, distance, [], null, [1000, 1500]);
    expect(points.find((point) => point.x === 1000)?.y).toBe(180);
    expect(points.find((point) => point.x === 1500)?.y).toBe(330);
  });

  it("integrates speed when distance samples are missing", () => {
    const time = [0, 10, 20, 30];
    const speed = [3, 3, 3, 3];
    const points = computePaceCurvePoints(time, [null, null, null, null], speed, null, [30, 50, 100]);
    expect(points.find((point) => point.x === 30)?.y).toBe(10);
    expect(points.find((point) => point.x === 50)?.y).toBe(17);
    expect(points.some((point) => point.x === 100)).toBe(false);
    expect(computePaceCurvePoints(time, [null, null, null, null], [], null)).toEqual([]);
  });

  it("keeps pace curves non-decreasing over longer distances", () => {
    const time: number[] = [];
    const distance: number[] = [];
    for (let index = 0; index <= 1200; index += 1) {
      time.push(index * 0.3);
      distance.push(index * 10);
    }
    const points = computePaceCurvePoints(time, distance, [], null, [
      ...PACE_CURVE_METERS,
    ]);
    const expected = PACE_CURVE_METERS.filter((meters) => meters <= 12000);
    expect(points.map((point) => point.x)).toEqual(expected);
    for (let index = 1; index < points.length; index += 1) {
      expect(points[index]!.y).toBeGreaterThanOrEqual(points[index - 1]!.y);
    }
  });

  it("merges per-activity bests and keeps allowlisted fields", () => {
    const power = mergeCurvePoints("power", [
      {
        activityId: "g1",
        points: [
          { x: 5, y: 500, activityId: null },
          { x: 60, y: 300, activityId: null },
        ],
      },
      {
        activityId: "g2",
        points: [
          { x: 5, y: 450, activityId: null },
          { x: 60, y: 320, activityId: null },
          { x: 300, y: 280, activityId: null },
        ],
      },
    ]);
    expect(power).toEqual([
      { x: 5, y: 500, activityId: "g1" },
      { x: 60, y: 320, activityId: "g2" },
      { x: 300, y: 280, activityId: "g2" },
    ]);

    const pace = mergeCurvePoints("pace", [
      { activityId: "g3", points: [{ x: 1000, y: 250, activityId: null }] },
      { activityId: "g4", points: [{ x: 1000, y: 230, activityId: null }] },
    ]);
    expect(pace).toEqual([{ x: 1000, y: 230, activityId: "g4" }]);
  });

  it("builds a curve with metadata and returns null without points", () => {
    const curve = buildAthleteCurve(
      "r.2026-12-01.2026-12-20",
      "power",
      [
        {
          activityId: "g1",
          points: [{ x: 5, y: 500, activityId: "g1" }],
        },
      ],
      {
        startDateLocal: "2026-12-01",
        endDateLocal: "2026-12-20",
        days: 20,
        movingTimeSeconds: 3600,
        trainingLoad: 85,
      },
    );
    expect(curve).toEqual({
      id: "r.2026-12-01.2026-12-20",
      label: "2026-12-01 to 2026-12-20",
      startDateLocal: "2026-12-01",
      endDateLocal: "2026-12-20",
      days: 20,
      movingTimeSeconds: 3600,
      trainingLoad: 85,
      points: [{ x: 5, y: 500, activityId: "g1" }],
    });
    expect(buildAthleteCurve("all", "power", [])).toBeNull();
    expect(POWER_CURVE_SECONDS).toContain(3600);
    expect(PACE_CURVE_METERS).toContain(21097.5);
  });

  it("combines curve sets from two sources and adds their totals", () => {
    const base = buildAthleteCurve(
      "r.2026-12-01.2026-12-20",
      "power",
      [
        {
          activityId: "i1",
          points: [
            { x: 5, y: 300, activityId: "i1" },
            { x: 60, y: 240, activityId: "i1" },
          ],
        },
      ],
      {
        label: "December",
        startDateLocal: "2026-12-01",
        endDateLocal: "2026-12-20",
        days: 20,
        movingTimeSeconds: 3600,
        trainingLoad: 50,
      },
    )!;
    const uploaded = buildAthleteCurve(
      "r.2026-12-01.2026-12-20",
      "power",
      [
        {
          activityId: "f1",
          points: [
            { x: 5, y: 280, activityId: "f1" },
            { x: 60, y: 250, activityId: "f1" },
            { x: 300, y: 220, activityId: "f1" },
          ],
        },
      ],
      {
        startDateLocal: "2026-12-05",
        endDateLocal: "2026-12-18",
        days: 20,
        movingTimeSeconds: 1800,
        trainingLoad: 25,
      },
    )!;
    const allTime = buildAthleteCurve(
      "all",
      "power",
      [
        {
          activityId: "f2",
          points: [{ x: 5, y: 400, activityId: "f2" }],
        },
      ],
      { startDateLocal: "2026-11-01", endDateLocal: "2026-11-02" },
    )!;

    const merged = combineCurveSets("power", [base], [uploaded, allTime]);
    expect(merged.map((curve) => curve.id)).toEqual([
      "r.2026-12-01.2026-12-20",
      "all",
    ]);
    expect(merged[0]).toEqual({
      id: "r.2026-12-01.2026-12-20",
      label: "December",
      startDateLocal: "2026-12-01",
      endDateLocal: "2026-12-20",
      days: 20,
      movingTimeSeconds: 5400,
      trainingLoad: 75,
      points: [
        { x: 5, y: 300, activityId: "i1" },
        { x: 60, y: 250, activityId: "f1" },
        { x: 300, y: 220, activityId: "f1" },
      ],
    });
    expect(merged[1]).toEqual(allTime);

    // Pace keeps the shortest time and widens the all-time date span.
    const pace = combineCurveSets(
      "pace",
      [
        {
          id: "all",
          label: "All time",
          startDateLocal: "2026-12-01",
          endDateLocal: "2026-12-20",
          days: 20,
          movingTimeSeconds: null,
          trainingLoad: null,
          points: [{ x: 1000, y: 250, activityId: "i1" }],
        },
      ],
      [
        {
          id: "all",
          label: "All time",
          startDateLocal: "2026-11-01",
          endDateLocal: "2026-12-10",
          days: 40,
          movingTimeSeconds: 1000,
          trainingLoad: 10,
          points: [
            { x: 1000, y: 230, activityId: "f1" },
            { x: 5000, y: 1500, activityId: "f1" },
          ],
        },
      ],
    );
    expect(pace).toEqual([
      {
        id: "all",
        label: "All time",
        startDateLocal: "2026-11-01",
        endDateLocal: "2026-12-20",
        days: 50,
        movingTimeSeconds: 1000,
        trainingLoad: 10,
        points: [
          { x: 1000, y: 230, activityId: "f1" },
          { x: 5000, y: 1500, activityId: "f1" },
        ],
      },
    ]);
  });
});
