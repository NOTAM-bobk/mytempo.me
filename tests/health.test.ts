import { describe, expect, it } from "vitest";
import type { WellnessDay } from "@/lib/intervals/types";
import { addDays } from "@/lib/date-keys";
import {
  buildHealthAssessment,
  gradeForHealthScore,
  HEALTH_DIMENSION_IDS,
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
});
