import { describe, expect, it } from "vitest";
import type { WellnessDay } from "@/lib/intervals/types";
import { addDays, MIN_DATE_KEY } from "@/lib/date-keys";
import {
  buildHealthAssessment,
  buildHealthHistory,
  gradeForHealthScore,
  HEALTH_DIMENSION_IDS,
  HEALTH_GRADE_BANDS,
} from "@/lib/health";

function wellness(
  date: string,
  patch: Partial<WellnessDay> = {},
): WellnessDay {
  return {
    date,
    restingHeartRate: null,
    hrv: null,
    sleepSeconds: null,
    sleepScore: null,
    steps: null,
    weightKg: null,
    ctl: null,
    atl: null,
    rampRate: null,
    readiness: null,
    ...patch,
  };
}

/** 35 days ending on 2026-12-26. The first 28 days act as the baseline. */
function history(
  today: string,
  recent: Partial<WellnessDay>,
  baseline: Partial<WellnessDay> = {},
): WellnessDay[] {
  const days: WellnessDay[] = [];
  for (let offset = 34; offset >= 0; offset -= 1) {
    const date = addDays(today, -offset);
    days.push(wellness(date, offset < 7 ? recent : baseline));
  }
  return days;
}

describe("buildHealthAssessment", () => {
  it("returns null when there are no wearable readings", () => {
    expect(
      buildHealthAssessment(
        [wellness("2026-12-26"), wellness("2026-12-25", { weightKg: 70 })],
        "2026-12-26",
      ),
    ).toBeNull();
  });

  it("grades strong signals and explains why", () => {
    const records = history(
      "2026-12-26",
      {
        sleepSeconds: 7.6 * 3600,
        sleepScore: 84,
        hrv: 68,
        restingHeartRate: 50,
        steps: 10200,
        readiness: 84,
        ctl: 50,
        atl: 52,
      },
      {
        hrv: 64,
        restingHeartRate: 52,
        sleepSeconds: 7.4 * 3600,
        sleepScore: 82,
        steps: 9000,
        readiness: 80,
      },
    );
    const health = buildHealthAssessment(records, "2026-12-26");
    expect(health).not.toBeNull();
    expect(health!.availableCount).toBe(HEALTH_DIMENSION_IDS.length);
    expect(health!.missing).toHaveLength(0);
    expect(health!.score).toBeGreaterThanOrEqual(85);
    expect(health!.grade.letter).toBe("A");
    expect(health!.latestDate).toBe("2026-12-26");
    expect(health!.dimensions.find((item) => item.id === "sleep")?.score).toBe(
      94,
    );
    expect(health!.reasons.length).toBeGreaterThanOrEqual(2);
    expect(health!.reasons[0]?.tone).toBe("good");
    expect(health!.reasons[0]?.title).toContain("lifts your score");
  });

  it("scores only the signals that have data and lists the rest as missing", () => {
    const records = [
      wellness("2026-12-22", { sleepSeconds: 7.5 * 3600, steps: 10000 }),
      wellness("2026-12-23", { sleepSeconds: 7.5 * 3600, steps: 10000 }),
      wellness("2026-12-24", { sleepSeconds: 7.5 * 3600, steps: 10000 }),
      wellness("2026-12-25", { sleepSeconds: 7.5 * 3600, steps: 10000 }),
      wellness("2026-12-26", { sleepSeconds: 7.5 * 3600, steps: 10000 }),
    ];
    const health = buildHealthAssessment(records, "2026-12-26");
    expect(health).not.toBeNull();
    expect(health!.availableCount).toBe(2);
    expect(health!.score).toBe(100);
    expect(health!.missing.map((item) => item.id)).toEqual([
      "hrv",
      "restingHeartRate",
      "recovery",
      "load",
    ]);
    expect(
      health!.dimensions.find((item) => item.id === "hrv")?.score,
    ).toBeNull();
    expect(health!.reasons.map((item) => item.id)).not.toContain("hrv");
  });

  it("needs a baseline before scoring HRV and resting heart rate", () => {
    const records: WellnessDay[] = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      records.push(
        wellness(addDays("2026-12-26", -offset), {
          hrv: 60,
          restingHeartRate: 50,
        }),
      );
    }
    expect(buildHealthAssessment(records, "2026-12-26")).toBeNull();
  });

  it("lowers the grade and explains weak signals", () => {
    const records = history(
      "2026-12-26",
      {
        sleepSeconds: 5 * 3600,
        sleepScore: 55,
        hrv: 48,
        restingHeartRate: 59,
        steps: 2500,
        readiness: 40,
        ctl: 50,
        atl: 85,
      },
      {
        hrv: 64,
        restingHeartRate: 52,
        sleepSeconds: 7.5 * 3600,
        sleepScore: 82,
        steps: 9000,
        readiness: 80,
      },
    );
    const health = buildHealthAssessment(records, "2026-12-26");
    expect(health).not.toBeNull();
    expect(health!.score).toBeLessThan(50);
    expect(health!.grade.tone).toBe("watch");
    const watchReasons = health!.reasons.filter(
      (reason) => reason.tone === "watch",
    );
    expect(watchReasons.length).toBeGreaterThan(0);
    expect(watchReasons[0]?.title).toContain("pulls the score down");
    const load = health!.dimensions.find((item) => item.id === "load");
    expect(load?.detail).toBe("7-day load vs 6-week fitness");
    expect(load?.score).toBeLessThan(60);
  });

  it("ignores records after today", () => {
    const records = history("2026-12-26", {
      sleepSeconds: 7.5 * 3600,
      steps: 9000,
    });
    records.push(
      wellness("2026-12-27", {
        sleepSeconds: 3 * 3600,
        steps: 500,
      }),
    );
    const health = buildHealthAssessment(records, "2026-12-26");
    expect(health?.latestDate).toBe("2026-12-26");
    expect(health?.dimensions.find((item) => item.id === "sleep")?.valueLabel).toBe(
      "7h 30m",
    );
  });
});

describe("gradeForHealthScore", () => {
  it("maps score bands to letter grades", () => {
    expect(gradeForHealthScore(88).letter).toBe("A");
    expect(gradeForHealthScore(78).letter).toBe("B");
    expect(gradeForHealthScore(65).letter).toBe("C");
    expect(gradeForHealthScore(50).letter).toBe("D");
    expect(gradeForHealthScore(30).letter).toBe("F");
  });

  it("matches the shared grade bands at every threshold", () => {
    for (const band of HEALTH_GRADE_BANDS) {
      expect(gradeForHealthScore(band.min).letter).toBe(band.letter);
    }
    expect(gradeForHealthScore(100).letter).toBe("A");
    expect(gradeForHealthScore(84).letter).toBe("B");
  });
});

describe("buildHealthHistory", () => {
  it("returns an empty history when the range has no readings", () => {
    const history = buildHealthHistory(
      [wellness("2026-12-26", { steps: 9000 })],
      { from: "2026-11-01", to: "2026-11-30" },
      "2026-12-26",
    );
    expect(history.points).toEqual([]);
    expect(history.first).toBeNull();
    expect(history.last).toBeNull();
    expect(history.change).toBeNull();
    expect(history.gradeChanges).toEqual([]);
  });

  it("returns an empty history when readings exist only before the range", () => {
    const history = buildHealthHistory(
      [wellness("2026-12-01", { steps: 9000 })],
      { from: "2026-12-10", to: "2026-12-15" },
      "2026-12-15",
    );
    expect(history.points).toEqual([]);
  });

  it("scores each day in the range and records grade changes", () => {
    const records: WellnessDay[] = [];
    for (let day = 1; day <= 12; day += 1) {
      records.push(
        wellness(`2026-12-${String(day).padStart(2, "0")}`, {
          steps: day <= 5 ? 6000 : 10000,
        }),
      );
    }
    const history = buildHealthHistory(
      records,
      { from: "2026-12-01", to: "2026-12-12" },
      "2026-12-12",
    );
    expect(history.points).toHaveLength(12);
    expect(history.first?.date).toBe("2026-12-01");
    expect(history.first?.score).toBe(72);
    expect(history.first?.grade.letter).toBe("B");
    expect(history.last?.date).toBe("2026-12-12");
    expect(history.last?.score).toBe(100);
    expect(history.last?.grade.letter).toBe("A");
    expect(history.change).toBe(28);
    expect(history.gradeChanges).toEqual([
      { date: "2026-12-08", from: "B", to: "A" },
    ]);
  });

  it("uses readings before the range as the HRV and resting HR baseline", () => {
    const records = history(
      "2026-12-26",
      {
        sleepSeconds: 7.5 * 3600,
        sleepScore: 82,
        hrv: 68,
        restingHeartRate: 50,
        steps: 9500,
        readiness: 82,
      },
      {
        hrv: 64,
        restingHeartRate: 52,
        sleepSeconds: 7.5 * 3600,
        sleepScore: 82,
        steps: 9000,
        readiness: 80,
      },
    );
    const range = { from: "2026-12-20", to: "2026-12-26" };
    const historyData = buildHealthHistory(records, range, "2026-12-26");
    expect(historyData.points).toHaveLength(7);
    const expected = buildHealthAssessment(records, "2026-12-20");
    expect(expected).not.toBeNull();
    expect(historyData.first?.score).toBe(expected?.score);
    expect(historyData.first?.grade.letter).toBe(expected?.grade.letter);
    const hrv = expected?.dimensions.find((item) => item.id === "hrv");
    expect(hrv?.score).not.toBeNull();
  });

  it("carries the score through gap days and stops at the last reading", () => {
    const records = [
      wellness("2026-12-02", { steps: 6000 }),
      wellness("2026-12-04", { steps: 6000 }),
      wellness("2026-12-06", { weightKg: 70 }),
    ];
    const historyData = buildHealthHistory(
      records,
      { from: "2026-12-01", to: "2026-12-08" },
      "2026-12-08",
    );
    expect(historyData.points.map((point) => point.date)).toEqual([
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
    ]);
    expect(historyData.points.map((point) => point.score)).toEqual([72, 72, 72]);
    expect(historyData.first?.date).toBe("2026-12-02");
    expect(historyData.last?.date).toBe("2026-12-04");
    expect(historyData.change).toBe(0);
  });

  it("covers an all-time range from the first reading and ignores days after today", () => {
    const records = [
      wellness("2026-12-01", { steps: 6000 }),
      wellness("2026-12-02", { steps: 6000 }),
      wellness("2026-12-03", { steps: 6000 }),
      wellness("2026-12-04", { steps: 2000 }),
    ];
    const historyData = buildHealthHistory(
      records,
      { from: MIN_DATE_KEY, to: "2026-12-10" },
      "2026-12-03",
    );
    expect(historyData.points.map((point) => point.date)).toEqual([
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
    ]);
    expect(historyData.last?.date).toBe("2026-12-03");
  });
});
