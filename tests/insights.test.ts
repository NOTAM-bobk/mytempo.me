import { describe, expect, it } from "vitest";
import {
  buildAdaptiveTips,
  buildFitnessInsights,
  buildTrainingSnapshot,
  getTrainingFetchRange,
} from "@/lib/insights";
import { formatDayShort } from "@/lib/calendar-format";
import { addDays, MIN_DATE_KEY } from "@/lib/date-keys";
import type {
  ActivitySummary,
  WellnessDay,
} from "@/lib/intervals/types";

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

function activity(
  id: string,
  date: string,
  patch: Partial<ActivitySummary> = {},
): ActivitySummary {
  return {
    id,
    name: "Run",
    startDateLocal: `${date}T07:00:00`,
    startDate: `${date}T12:00:00Z`,
    type: "Run",
    distanceMeters: 10_000,
    movingTimeSeconds: 3_600,
    elevationGainMeters: null,
    averageSpeedMps: null,
    averageHeartRate: null,
    averageWatts: null,
    trainingLoad: 50,
    limited: false,
    ...patch,
  };
}

const TODAY = "2026-12-18";

/** Seven recent days at low recovery values, a steady 28-day baseline, and high load. */
function strainedInput() {
  const wellnessRecords: WellnessDay[] = [];
  for (let offset = 0; offset < 7; offset += 1) {
    wellnessRecords.push(
      wellness(addDays(TODAY, -offset), {
        hrv: 50,
        restingHeartRate: 52,
        sleepSeconds: 6 * 3_600,
        readiness: 70,
      }),
    );
  }
  for (let offset = 7; offset < 35; offset += 1) {
    wellnessRecords.push(
      wellness(addDays(TODAY, -offset), {
        hrv: 60,
        restingHeartRate: 48,
        sleepSeconds: 8 * 3_600,
        readiness: 65,
      }),
    );
  }
  wellnessRecords.push(
    wellness(addDays(TODAY, -28), { ctl: 50, atl: 48 }),
  );
  wellnessRecords.push(
    wellness(TODAY, { ctl: 60, atl: 50, rampRate: 2 }),
  );

  const activities = [
    activity("recent-1", addDays(TODAY, -2), { trainingLoad: 100 }),
    activity("recent-2", addDays(TODAY, -1), { trainingLoad: 80 }),
    activity("recent-3", TODAY, { trainingLoad: 60 }),
    activity("limited", addDays(TODAY, -3), {
      trainingLoad: 500,
      limited: true,
    }),
    activity("base-1", addDays(TODAY, -10), { trainingLoad: 100 }),
    activity("base-2", addDays(TODAY, -14), { trainingLoad: 100 }),
    activity("base-3", addDays(TODAY, -21), { trainingLoad: 100 }),
    activity("base-4", addDays(TODAY, -28), { trainingLoad: 100 }),
  ];

  return { wellness: wellnessRecords, activities };
}

describe("getTrainingFetchRange", () => {
  it("extends the fetch to cover the 5-week insight window", () => {
    const range = { from: "2026-12-01", to: TODAY };
    expect(getTrainingFetchRange(range, TODAY)).toEqual({
      from: addDays(TODAY, -34),
      to: TODAY,
    });
  });

  it("keeps an earlier chart range and clamps at the minimum date", () => {
    const longRange = { from: "2026-10-01", to: TODAY };
    expect(getTrainingFetchRange(longRange, TODAY)).toEqual({
      from: "2026-09-25",
      to: TODAY,
    });

    const earlyToday = "2000-01-10";
    expect(
      getTrainingFetchRange({ from: MIN_DATE_KEY, to: earlyToday }, earlyToday),
    ).toEqual({ from: MIN_DATE_KEY, to: earlyToday });
  });
});

describe("buildTrainingSnapshot", () => {
  it("summarizes recent load, baselines, and fitness a month ago", () => {
    const input = strainedInput();
    const snapshot = buildTrainingSnapshot({ today: TODAY, ...input });

    expect(snapshot.hasData).toBe(true);
    expect(snapshot.load).toEqual({
      load: 240,
      baselinePerWeek: 100,
      changePercent: 140,
      sessions: 3,
      activeDays: 3,
    });
    expect(snapshot.sleepHours7d).toBe(6);
    expect(snapshot.sleepHoursBaseline).toBe(8);
    expect(snapshot.hrv7d).toBe(50);
    expect(snapshot.hrvBaseline).toBe(60);
    expect(snapshot.restingHr7d).toBe(52);
    expect(snapshot.restingHrBaseline).toBe(48);
    expect(snapshot.readiness7d).toBe(70);
    expect(snapshot.readinessBaseline).toBe(65);
    expect(snapshot.sleepNights7d).toBe(7);
    expect(snapshot.sleepDebtSeconds7d).toBe(14 * 3_600);
    expect(snapshot.steps7d).toBeNull();
    expect(snapshot.stepsBaseline).toBeNull();
    expect(snapshot.weightLatest).toBeNull();
    expect(snapshot.weightMonthAgo).toBeNull();
    expect(snapshot.lastSessionDate).toBe(TODAY);
    expect(snapshot.fitnessMonthAgo).toEqual({
      date: addDays(TODAY, -28),
      ctl: 50,
    });
    expect(snapshot.pmc).toMatchObject({
      date: TODAY,
      ctl: 60,
      atl: 50,
      form: 10,
      rampRate: 2,
    });
  });

  it("returns empty window values when there is no data", () => {
    const snapshot = buildTrainingSnapshot({
      today: TODAY,
      wellness: [],
      activities: [],
    });
    expect(snapshot.hasData).toBe(false);
    expect(snapshot.load).toEqual({
      load: 0,
      baselinePerWeek: null,
      changePercent: null,
      sessions: 0,
      activeDays: 0,
    });
    expect(snapshot.sleepHours7d).toBeNull();
    expect(snapshot.sleepNights7d).toBe(0);
    expect(snapshot.sleepDebtSeconds7d).toBeNull();
    expect(snapshot.steps7d).toBeNull();
    expect(snapshot.readinessBaseline).toBeNull();
    expect(snapshot.weightLatest).toBeNull();
    expect(snapshot.fitnessMonthAgo).toBeNull();
    expect(snapshot.pmc).toBeNull();
  });
});

describe("buildFitnessInsights", () => {
  it("reports fitness trend, load, recovery markers, and consistency", () => {
    const snapshot = buildTrainingSnapshot({
      today: TODAY,
      ...strainedInput(),
    });
    const insights = buildFitnessInsights(snapshot);

    expect(insights.map((insight) => insight.id)).toEqual([
      "fitness-trend",
      "training-load",
      "workload-ratio",
      "sleep",
      "sleep-debt",
      "hrv",
      "resting-hr",
      "readiness",
      "consistency",
    ]);

    expect(insights[0]).toMatchObject({
      label: "Fitness trend",
      value: "+10.0 / 4 wk",
      tone: "watch",
    });
    expect(insights[0]?.detail).toContain("up from 50.0 on");

    expect(insights[1]).toMatchObject({
      label: "Training load (7 days)",
      value: "240",
      detail:
        "Last 7 days are 140% above your 4-week weekly average of 100 load.",
      tone: "watch",
    });

    expect(insights[2]).toMatchObject({
      label: "Workload ratio",
      value: "2.4×",
      detail:
        "Last 7 days carry 2.4× the load of your 4-week weekly average. The usual target range is 0.8× to 1.3×.",
      tone: "watch",
    });

    expect(insights[3]).toMatchObject({
      label: "Sleep (7-day avg)",
      value: "6h",
      detail: "120 min below your 4-week average of 8h.",
      tone: "watch",
    });

    expect(insights[4]).toMatchObject({
      label: "Sleep debt (7 days)",
      value: "14h",
      detail: "Across 7 nights with sleep data, against an 8h nightly target.",
      tone: "watch",
    });

    expect(insights[5]).toMatchObject({
      label: "HRV (7-day avg)",
      value: "50 ms",
      detail: "17% below your 28-day baseline of 60 ms.",
      tone: "watch",
    });

    expect(insights[6]).toMatchObject({
      label: "Resting HR (7-day avg)",
      value: "52 bpm",
      detail: "4 bpm above your 28-day baseline of 48 bpm.",
      tone: "watch",
    });

    expect(insights[7]).toMatchObject({
      label: "Readiness (7-day avg)",
      value: "70",
      detail: "5 points above your 28-day baseline of 65.",
      tone: "good",
    });

    expect(insights[8]).toMatchObject({
      label: "Active days (last 7)",
      value: "3 of 7",
      detail: "3 sessions in the last 7 days.",
      tone: "neutral",
    });
  });

  it("reports steps and weight change with unit conversion", () => {
    const wellnessRecords: WellnessDay[] = [];
    for (let offset = 0; offset < 7; offset += 1) {
      wellnessRecords.push(
        wellness(addDays(TODAY, -offset), { steps: 12_000, weightKg: 80 }),
      );
    }
    for (let offset = 7; offset < 35; offset += 1) {
      wellnessRecords.push(
        wellness(addDays(TODAY, -offset), {
          steps: 10_000,
          weightKg: offset === 28 ? 82 : 81,
        }),
      );
    }
    const snapshot = buildTrainingSnapshot({
      today: TODAY,
      wellness: wellnessRecords,
      activities: [],
    });
    const metricById = new Map(
      buildFitnessInsights(snapshot, "metric").map((insight) => [
        insight.id,
        insight,
      ]),
    );
    expect(metricById.get("steps")).toMatchObject({
      label: "Steps (7-day avg)",
      value: "12,000",
      detail: "20% above your 28-day baseline of 10,000 steps a day.",
      tone: "neutral",
    });

    const todayLabel = formatDayShort(TODAY, true);
    const monthAgoLabel = formatDayShort(addDays(TODAY, -28), true);
    expect(metricById.get("weight")).toMatchObject({
      label: "Weight (28 days)",
      value: "-2.0 kg",
      detail: `Latest weight is 80.0 kg on ${todayLabel}, down from 82.0 kg on ${monthAgoLabel}.`,
      tone: "neutral",
    });

    const imperialById = new Map(
      buildFitnessInsights(snapshot, "imperial").map((insight) => [
        insight.id,
        insight,
      ]),
    );
    expect(imperialById.get("weight")).toMatchObject({
      value: "-4.4 lb",
      detail: `Latest weight is 176.4 lb on ${todayLabel}, down from 180.8 lb on ${monthAgoLabel}.`,
    });
  });

  it("returns nothing without training or wellness data", () => {
    const snapshot = buildTrainingSnapshot({
      today: TODAY,
      wellness: [],
      activities: [],
    });
    expect(buildFitnessInsights(snapshot)).toEqual([]);
  });

  it("marks restful recovery markers as good and tolerates missing baselines", () => {
    const snapshot = buildTrainingSnapshot({
      today: TODAY,
      wellness: [
        wellness(TODAY, {
          ctl: 55,
          atl: 50,
          hrv: 65,
          sleepSeconds: 7.5 * 3_600,
          restingHeartRate: 46,
        }),
        wellness(addDays(TODAY, -1), {
          ctl: 54,
          atl: 50,
          hrv: 60,
          sleepSeconds: 7.5 * 3_600,
          restingHeartRate: 47,
        }),
        wellness(addDays(TODAY, -2), {
          hrv: 62,
          sleepSeconds: 7 * 3_600,
          restingHeartRate: 47,
        }),
      ],
      activities: [],
    });
    const insights = buildFitnessInsights(snapshot);
    const byId = new Map(insights.map((insight) => [insight.id, insight]));

    expect(byId.get("fitness-trend")).toBeUndefined();
    expect(byId.get("sleep")).toMatchObject({
      value: "7h 20m",
      detail: "7-day average sleep.",
      tone: "good",
    });
    expect(byId.get("sleep-debt")).toMatchObject({
      value: "2h",
      detail: "Across 3 nights with sleep data, against an 8h nightly target.",
      tone: "neutral",
    });
    expect(byId.get("steps")).toBeUndefined();
    expect(byId.get("weight")).toBeUndefined();
    expect(byId.get("readiness")).toBeUndefined();
    expect(byId.get("hrv")).toMatchObject({
      value: "62 ms",
      detail: "7-day average.",
      tone: "neutral",
    });
    expect(byId.get("resting-hr")).toMatchObject({
      value: "47 bpm",
      detail: "7-day average.",
    });
    expect(byId.get("training-load")).toBeUndefined();
  });
});

describe("buildAdaptiveTips", () => {
  it("puts load, recovery, and sleep warnings first and caps at four", () => {
    const snapshot = buildTrainingSnapshot({
      today: TODAY,
      ...strainedInput(),
    });
    const tips = buildAdaptiveTips(snapshot);

    expect(tips.map((tip) => tip.id)).toEqual([
      "slow-the-build",
      "prioritize-recovery",
      "protect-sleep",
      "stay-consistent",
    ]);
    expect(tips[0]).toMatchObject({
      tone: "watch",
      href: "/planning",
      linkLabel: "Plan an easier week",
    });
    expect(tips[1]?.body).toBe(
      "HRV is 17% below your baseline and resting HR is 4 bpm above it. Make the next hard session shorter and easier, and aim for an earlier night.",
    );
    expect(tips[2]?.body).toContain("You average 6h of sleep");
  });

  it("suggests a recovery day instead of an easy day when form is overloaded", () => {
    const snapshot = buildTrainingSnapshot({
      today: TODAY,
      wellness: [
        wellness(TODAY, {
          ctl: 30,
          atl: 70,
          rampRate: 10,
          sleepSeconds: 5 * 3_600,
        }),
      ],
      activities: [],
    });
    const tips = buildAdaptiveTips(snapshot);

    expect(tips.map((tip) => tip.id)).toEqual([
      "slow-the-build",
      "take-a-recovery-day",
      "protect-sleep",
      "stay-consistent",
    ]);
    expect(tips.some((tip) => tip.id === "keep-today-easy")).toBe(false);
    expect(tips[1]).toMatchObject({ tone: "watch", href: "/calendar" });
  });

  it("gives positive tips to a fresh, well-recovered athlete", () => {
    const wellnessRecords: WellnessDay[] = [];
    for (let offset = 0; offset < 35; offset += 1) {
      wellnessRecords.push(
        wellness(addDays(TODAY, -offset), {
          hrv: 60,
          restingHeartRate: 48,
          sleepSeconds: 7.5 * 3_600,
        }),
      );
    }
    wellnessRecords.push(wellness(TODAY, { ctl: 60, atl: 52, rampRate: 0.5 }));
    const activities = [
      activity("recent", addDays(TODAY, -3), { trainingLoad: 100 }),
      activity("base-1", addDays(TODAY, -14), { trainingLoad: 100 }),
      activity("base-2", addDays(TODAY, -21), { trainingLoad: 100 }),
      activity("base-3", addDays(TODAY, -28), { trainingLoad: 100 }),
      activity("base-4", addDays(TODAY, -33), { trainingLoad: 100 }),
    ];
    const snapshot = buildTrainingSnapshot({
      today: TODAY,
      wellness: wellnessRecords,
      activities,
    });
    const tips = buildAdaptiveTips(snapshot);

    expect(tips.slice(0, 2).map((tip) => tip.id)).toEqual([
      "you-are-fresh",
      "good-time-to-build",
    ]);
    expect(tips[0]).toMatchObject({
      tone: "good",
      href: "/planning",
      linkLabel: "Plan a workout",
    });
    expect(tips[0]?.body).toContain("Your last session was 3 days ago.");
    expect(tips.every((tip) => tip.tone !== "watch")).toBe(true);
  });

  it("does not say to build when a load jump already calls for slowing down", () => {
    const wellnessRecords: WellnessDay[] = [];
    for (let offset = 0; offset < 35; offset += 1) {
      wellnessRecords.push(
        wellness(addDays(TODAY, -offset), {
          hrv: 60,
          restingHeartRate: 48,
          sleepSeconds: 8 * 3_600,
        }),
      );
    }
    // Ramp rate is steady, but the 7-day load is well above the 4-week baseline.
    wellnessRecords.push(wellness(TODAY, { ctl: 60, atl: 52, rampRate: 2 }));
    const activities = [
      activity("recent-1", TODAY, { trainingLoad: 100 }),
      activity("recent-2", addDays(TODAY, -1), { trainingLoad: 100 }),
      activity("base-1", addDays(TODAY, -14), { trainingLoad: 100 }),
      activity("base-2", addDays(TODAY, -21), { trainingLoad: 100 }),
      activity("base-3", addDays(TODAY, -28), { trainingLoad: 100 }),
      activity("base-4", addDays(TODAY, -33), { trainingLoad: 100 }),
    ];
    const snapshot = buildTrainingSnapshot({
      today: TODAY,
      wellness: wellnessRecords,
      activities,
    });
    expect(snapshot.load.changePercent).toBeGreaterThan(35);
    expect(snapshot.pmc?.rampRate).toBe(2);

    const tips = buildAdaptiveTips(snapshot);
    expect(tips.some((tip) => tip.id === "slow-the-build")).toBe(true);
    expect(tips.some((tip) => tip.id === "good-time-to-build")).toBe(false);
    expect(tips.some((tip) => tip.id === "keep-the-rhythm")).toBe(false);
  });

  it("does not say to build while recovery markers ask for recovery", () => {
    const snapshot = buildTrainingSnapshot({
      today: TODAY,
      wellness: [
        wellness(TODAY, {
          ctl: 20,
          atl: 65,
          rampRate: 1,
          hrv: 60,
          restingHeartRate: 48,
          sleepSeconds: 8 * 3_600,
        }),
        wellness(addDays(TODAY, -10), {
          hrv: 60,
          restingHeartRate: 48,
          sleepSeconds: 8 * 3_600,
        }),
      ],
      activities: [
        activity("today", TODAY, { trainingLoad: 40 }),
        activity("base-1", addDays(TODAY, -14), { trainingLoad: 40 }),
        activity("base-2", addDays(TODAY, -21), { trainingLoad: 40 }),
        activity("base-3", addDays(TODAY, -28), { trainingLoad: 40 }),
      ],
    });
    const tips = buildAdaptiveTips(snapshot);
    expect(tips.some((tip) => tip.id === "take-a-recovery-day")).toBe(true);
    expect(tips.some((tip) => tip.id === "good-time-to-build")).toBe(false);
  });

  it("asks for recovery data when wellness is missing", () => {
    const snapshot = buildTrainingSnapshot({
      today: TODAY,
      wellness: [],
      activities: [activity("a1", TODAY, { trainingLoad: 60 })],
    });
    const tips = buildAdaptiveTips(snapshot);

    expect(tips.map((tip) => tip.id)).toEqual([
      "stay-consistent",
      "log-recovery-daily",
    ]);
  });

  it("suggests a gentle restart after an empty training week", () => {
    const snapshot = buildTrainingSnapshot({
      today: TODAY,
      wellness: [],
      activities: [
        activity("base-1", addDays(TODAY, -8), { trainingLoad: 100 }),
        activity("base-2", addDays(TODAY, -14), { trainingLoad: 100 }),
        activity("base-3", addDays(TODAY, -21), { trainingLoad: 100 }),
        activity("base-4", addDays(TODAY, -28), { trainingLoad: 100 }),
      ],
    });
    const tips = buildAdaptiveTips(snapshot);

    expect(tips.map((tip) => tip.id)).toEqual([
      "restart-gently",
      "stay-consistent",
      "log-recovery-daily",
    ]);
    expect(tips[0]?.body).toContain("no load logged in the last 7 days");
  });

  it("returns no tips before any data exists", () => {
    const snapshot = buildTrainingSnapshot({
      today: TODAY,
      wellness: [],
      activities: [],
    });
    expect(buildAdaptiveTips(snapshot)).toEqual([]);
  });
});

describe("sport mix insights and tips", () => {
  function mixedInput() {
    return {
      today: TODAY,
      wellness: [],
      activities: [
        activity("run-1", addDays(TODAY, -1), {
          type: "Run",
          trainingLoad: 60,
        }),
        activity("run-2", addDays(TODAY, -2), {
          type: "Run",
          trainingLoad: 40,
        }),
        activity("ride-1", addDays(TODAY, -3), {
          type: "Ride",
          trainingLoad: 100,
        }),
      ],
    };
  }

  it("splits recent training by sport load and reports the mix", () => {
    const snapshot = buildTrainingSnapshot(mixedInput());
    expect(snapshot.sportMixBasis).toBe("load");
    expect(snapshot.sportMix).toEqual([
      { group: "run", sessions: 2, load: 100, share: 0.5 },
      { group: "ride", sessions: 1, load: 100, share: 0.5 },
    ]);

    const mix = buildFitnessInsights(snapshot).find(
      (insight) => insight.id === "sport-mix",
    );
    expect(mix).toMatchObject({
      label: "Sport mix (7 days)",
      value: "Run 50%",
      detail: "Run 50% · Ride 50% of training load.",
      tone: "good",
    });
  });

  it("uses session counts when no recent load is logged", () => {
    const snapshot = buildTrainingSnapshot({
      today: TODAY,
      wellness: [],
      activities: [
        activity("run-1", addDays(TODAY, -1), { trainingLoad: null }),
        activity("run-2", addDays(TODAY, -2), { trainingLoad: null }),
        activity("ride-1", addDays(TODAY, -3), {
          type: "Ride",
          trainingLoad: null,
        }),
      ],
    });
    expect(snapshot.sportMixBasis).toBe("sessions");
    expect(snapshot.sportMix).toEqual([
      { group: "run", sessions: 2, load: 0, share: 2 / 3 },
      { group: "ride", sessions: 1, load: 0, share: 1 / 3 },
    ]);
    const mix = buildFitnessInsights(snapshot).find(
      (insight) => insight.id === "sport-mix",
    );
    expect(mix?.detail).toBe("Run 67% · Ride 33% of sessions.");
  });

  it("omits the sport mix insight when only one sport was trained", () => {
    const snapshot = buildTrainingSnapshot({
      today: TODAY,
      wellness: [],
      activities: [
        activity("run-1", addDays(TODAY, -1), { trainingLoad: 60 }),
        activity("run-2", addDays(TODAY, -2), { trainingLoad: 60 }),
      ],
    });
    expect(snapshot.sportMix).toHaveLength(1);
    expect(
      buildFitnessInsights(snapshot).some(
        (insight) => insight.id === "sport-mix",
      ),
    ).toBe(false);
  });

  it("suggests variety after repeated single-sport sessions", () => {
    const snapshot = buildTrainingSnapshot({
      today: TODAY,
      wellness: [],
      activities: [
        activity("run-1", addDays(TODAY, -1), { trainingLoad: 60 }),
        activity("run-2", addDays(TODAY, -2), { trainingLoad: 60 }),
      ],
    });
    const tip = buildAdaptiveTips(snapshot).find(
      (item) => item.id === "vary-your-sports",
    );
    expect(tip).toMatchObject({
      title: "Add some variety",
      tone: "neutral",
    });
    expect(tip?.body).toContain("2 run sessions and no other sport.");
  });

  it("praises a balanced mix of sports", () => {
    const tip = buildAdaptiveTips(buildTrainingSnapshot(mixedInput())).find(
      (item) => item.id === "good-sport-mix",
    );
    expect(tip).toMatchObject({ title: "Good sport mix", tone: "good" });
    expect(tip?.body).toContain("run and ride sessions");
  });
});
