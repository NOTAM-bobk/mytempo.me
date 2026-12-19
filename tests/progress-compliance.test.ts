import { describe, expect, it } from "vitest";
import { eachDayKey } from "@/lib/date-keys";
import {
  analyzeWeek,
  buildWeeklyHistory,
  isEasyPlannedEvent,
  isHardActivity,
  scoreDurationAdherence,
  scoreZoneDiscipline,
  zoneWeight,
  type WeekInput,
} from "@/lib/progress/compliance";
import {
  makeActivity,
  makeEvent,
  makeGarminDay,
  makeWellness,
  makeZones,
} from "./helpers/progress-fixtures";

const WEEK_START = "2026-12-14";
const TODAY_AFTER = "2026-12-21";

function zoneSet(
  id: string,
  buckets: readonly { zone: number; seconds: number }[],
) {
  return makeZones(id, buckets).zoneSets[0]!;
}

function baseInput(overrides: Partial<WeekInput> = {}): WeekInput {
  return {
    weekStart: WEEK_START,
    today: TODAY_AFTER,
    activities: [],
    events: [],
    wellness: [],
    zoneSummaries: [],
    garminDays: [],
    ...overrides,
  };
}

function plannedWeekInput(
  options: { lowReadiness?: "garmin" | "wellness" | "none"; blockSwap?: boolean } = {},
): WeekInput {
  const events = [
    makeEvent({
      id: "e1",
      name: "Easy run",
      startDateLocal: "2026-12-14T07:00:00",
      plannedTimeSeconds: 3600,
      plannedLoad: 50,
    }),
    makeEvent({
      id: "e2",
      name: "Threshold intervals",
      startDateLocal: "2026-12-16T07:00:00",
      plannedTimeSeconds: 3600,
      plannedLoad: 90,
    }),
    makeEvent({
      id: "e3",
      name: "Long ride",
      type: "Ride",
      startDateLocal: "2026-12-19T09:00:00",
      plannedTimeSeconds: 7200,
      plannedLoad: 120,
    }),
  ];
  const activities = [
    makeActivity({
      id: "a1",
      startDateLocal: "2026-12-14T07:05:00",
      startDate: "2026-12-14T12:05:00Z",
      movingTimeSeconds: 3600,
      trainingLoad: 50,
      pairedEventId: "e1",
      compliance: 100,
    }),
    makeActivity({
      id: "a2",
      startDateLocal: "2026-12-16T07:05:00",
      startDate: "2026-12-16T12:05:00Z",
      movingTimeSeconds: 3400,
      trainingLoad: 90,
      pairedEventId: "e2",
      compliance: 100,
    }),
  ];
  if (options.blockSwap) {
    activities.push(
      makeActivity({
        id: "a4",
        name: "Hard run",
        type: "Run",
        startDateLocal: "2026-12-19T09:05:00",
        startDate: "2026-12-19T14:05:00Z",
        movingTimeSeconds: 3600,
        trainingLoad: 60,
      }),
    );
  }
  const zoneSummaries = [
    makeZones("a1", [
      { zone: 1, seconds: 600 },
      { zone: 2, seconds: 3000 },
    ]),
    makeZones("a2", [
      { zone: 3, seconds: 1200 },
      { zone: 4, seconds: 2400 },
    ]),
    ...(options.blockSwap
      ? [
          makeZones("a4", [
            { zone: 2, seconds: 1800 },
            { zone: 4, seconds: 1800 },
          ]),
        ]
      : []),
  ];
  const garminDays =
    options.lowReadiness === "garmin"
      ? [makeGarminDay("2026-12-19", { hrvStatus: "LOW" })]
      : [];
  const wellness =
    options.lowReadiness === "wellness"
      ? [makeWellness("2026-12-19", { readiness: 35 })]
      : [];
  return baseInput({
    events,
    activities,
    zoneSummaries,
    garminDays,
    wellness,
  });
}

describe("duration adherence", () => {
  it("scores within 15% as 100, then 75, 40, and 10", () => {
    expect(scoreDurationAdherence(3600, 3600)).toBe(100);
    expect(scoreDurationAdherence(3600, 3060)).toBe(100);
    expect(scoreDurationAdherence(3600, 4140)).toBe(100);
    expect(scoreDurationAdherence(3600, 2700)).toBe(75);
    expect(scoreDurationAdherence(3600, 2500)).toBe(40);
    expect(scoreDurationAdherence(3600, 1800)).toBe(40);
    expect(scoreDurationAdherence(3600, 5400)).toBe(40);
    expect(scoreDurationAdherence(3600, 1700)).toBe(10);
    expect(scoreDurationAdherence(3600, 5500)).toBe(10);
    expect(scoreDurationAdherence(0, 3600)).toBe(0);
    expect(scoreDurationAdherence(3600, -1)).toBe(0);
  });
});

describe("easy session detection and zone weights", () => {
  it("detects easy sessions from words or low load per hour", () => {
    expect(isEasyPlannedEvent(makeEvent({ id: "1", name: "Easy run" }))).toBe(true);
    expect(isEasyPlannedEvent(makeEvent({ id: "2", name: "Zone 2 spin" }))).toBe(true);
    expect(
      isEasyPlannedEvent(makeEvent({ id: "3", name: "Recovery jog", description: null })),
    ).toBe(true);
    expect(
      isEasyPlannedEvent(
        makeEvent({ id: "4", name: "Threshold intervals", plannedLoad: 90 }),
      ),
    ).toBe(false);
    expect(
      isEasyPlannedEvent(
        makeEvent({ id: "5", name: "Tempo", plannedLoad: 40, plannedTimeSeconds: 3600 }),
      ),
    ).toBe(true);
    expect(
      isEasyPlannedEvent(
        makeEvent({ id: "6", name: "Long ride", plannedLoad: 90, plannedTimeSeconds: 7200 }),
      ),
    ).toBe(true);
    expect(
      isEasyPlannedEvent(
        makeEvent({ id: "7", name: "Long ride", plannedLoad: 130, plannedTimeSeconds: 7200 }),
      ),
    ).toBe(false);
  });

  it("rewards zone 2 on easy days and threshold zones on regular days", () => {
    expect(zoneWeight(true, 1)).toBe(0.7);
    expect(zoneWeight(true, 2)).toBe(1);
    expect(zoneWeight(true, 3)).toBe(0.35);
    expect(zoneWeight(true, 4)).toBe(0.05);
    expect(zoneWeight(false, 1)).toBe(0.2);
    expect(zoneWeight(false, 4)).toBe(1);
    expect(zoneWeight(false, 6)).toBe(0.85);
    expect(zoneWeight(false, 7)).toBe(0.7);

    const easy = scoreZoneDiscipline(
      zoneSet("z1", [
        { zone: 1, seconds: 1500 },
        { zone: 2, seconds: 2100 },
        { zone: 3, seconds: 600 },
      ]),
      true,
    );
    expect(easy).not.toBeNull();
    expect(easy!.score).toBe(80);
    expect(easy!.aboveTargetShare).toBeCloseTo(600 / 4200);

    const tooHard = scoreZoneDiscipline(
      zoneSet("z2", [
        { zone: 2, seconds: 1800 },
        { zone: 5, seconds: 1800 },
      ]),
      true,
    );
    expect(tooHard!.score).toBe(53);
    expect(tooHard!.aboveTargetShare).toBeCloseTo(0.5);

    expect(
      scoreZoneDiscipline(zoneSet("z3", [{ zone: 2, seconds: 0 }]), false),
    ).toBeNull();
  });

  it("classifies hard activities from zone time share or training load", () => {
    const zones = makeZones("a1", [
      { zone: 2, seconds: 2700 },
      { zone: 3, seconds: 900 },
    ]);
    expect(isHardActivity(makeActivity({ id: "a1" }), zones)).toBe(true);
    expect(
      isHardActivity(
        makeActivity({ id: "a2" }),
        makeZones("a2", [
          { zone: 2, seconds: 3000 },
          { zone: 3, seconds: 600 },
        ]),
      ),
    ).toBe(false);
    expect(
      isHardActivity(makeActivity({ id: "a3", trainingLoad: 60 }), undefined),
    ).toBe(true);
    expect(
      isHardActivity(makeActivity({ id: "a4", trainingLoad: 40 }), undefined),
    ).toBe(false);
    expect(
      isHardActivity(
        makeActivity({ id: "a5", limited: true, trainingLoad: 100 }),
        undefined,
      ),
    ).toBe(false);
  });
});

describe("analyzeWeek", () => {
  it("applies the 40/25/25/10 weights for a planned week with a smart swap", () => {
    const analysis = analyzeWeek(plannedWeekInput({ lowReadiness: "garmin" }));
    const breakdown = analysis.breakdown;

    expect(breakdown.mode).toBe("planned");
    expect(breakdown.activeComponents).toEqual([
      "sessionCompletion",
      "durationAdherence",
      "zoneDiscipline",
      "restDayCompliance",
    ]);
    expect(breakdown.sessionCompletion).toBe(100);
    expect(breakdown.durationAdherence).toBe(100);
    expect(breakdown.zoneDiscipline).toBe(96);
    expect(breakdown.restDayCompliance).toBe(100);
    expect(breakdown.overallScore).toBe(99);
    expect(breakdown.plannedSessions).toBe(3);
    expect(breakdown.completedSessions).toBe(3);
    expect(breakdown.smartSwaps).toBe(1);
    expect(breakdown.restDaysPlanned).toBe(4);
    expect(breakdown.restDaysHonored).toBe(4);
    expect(breakdown.activeDays).toBe(2);
    expect(analysis.plannedLoad).toBe(260);
    expect(analysis.actualLoad).toBe(140);
    expect(analysis.isComplete).toBe(true);

    const swapped = analysis.planned.find((item) => item.event.id === "e3");
    expect(swapped?.outcome).toBe("swapped");
    expect(swapped?.credit).toBe(1);
    expect(swapped?.lowReadiness).toBe(true);
    expect(swapped?.easyTarget).toBe(false);

    const easy = analysis.planned.find((item) => item.event.id === "e1");
    expect(easy?.outcome).toBe("completed");
    expect(easy?.easyTarget).toBe(true);
    expect(easy?.aboveTargetShare).toBe(0);
    expect(easy?.durationScore).toBe(100);
  });

  it("treats a missed session as missed without a low-readiness signal", () => {
    const analysis = analyzeWeek(plannedWeekInput());
    const breakdown = analysis.breakdown;
    expect(breakdown.smartSwaps).toBe(0);
    expect(breakdown.sessionCompletion).toBe(67);
    expect(breakdown.completedSessions).toBe(2);
    expect(breakdown.overallScore).toBe(86);
    expect(breakdown.summaryNote.length).toBeGreaterThan(0);
    expect(
      analysis.planned.find((item) => item.event.id === "e3")?.outcome,
    ).toBe("missed");
  });

  it("accepts intervals wellness readiness for a smart swap", () => {
    const analysis = analyzeWeek(
      plannedWeekInput({ lowReadiness: "wellness" }),
    );
    expect(analysis.breakdown.smartSwaps).toBe(1);
    expect(
      analysis.planned.find((item) => item.event.id === "e3")?.outcome,
    ).toBe("swapped");
  });

  it("does not credit a swap when a hard session happened that day", () => {
    const analysis = analyzeWeek(
      plannedWeekInput({ lowReadiness: "garmin", blockSwap: true }),
    );
    const item = analysis.planned.find((entry) => entry.event.id === "e3");
    expect(item?.outcome).toBe("missed");
    expect(analysis.breakdown.smartSwaps).toBe(0);
    expect(analysis.breakdown.sessionCompletion).toBe(67);
  });

  it("uses a consistency and recovery fallback when nothing is planned", () => {
    const activities = [
      makeActivity({
        id: "f1",
        startDateLocal: "2026-12-14T07:00:00",
        startDate: "2026-12-14T12:00:00Z",
        movingTimeSeconds: 1800,
        trainingLoad: 20,
      }),
      makeActivity({
        id: "f2",
        startDateLocal: "2026-12-16T07:00:00",
        startDate: "2026-12-16T12:00:00Z",
        movingTimeSeconds: 1800,
        trainingLoad: 20,
      }),
      makeActivity({
        id: "f3",
        startDateLocal: "2026-12-18T07:00:00",
        startDate: "2026-12-18T12:00:00Z",
        movingTimeSeconds: 1800,
        trainingLoad: 20,
      }),
    ];
    const wellness = eachDayKey("2026-12-14", "2026-12-20").map((day) =>
      makeWellness(day, { sleepSeconds: 8 * 3600 }),
    );
    const breakdown = analyzeWeek(
      baseInput({ activities, wellness }),
    ).breakdown;
    expect(breakdown.mode).toBe("fallback");
    expect(breakdown.hasPlannedSessions).toBe(false);
    expect(breakdown.consistencyScore).toBe(60);
    expect(breakdown.recoveryScore).toBe(100);
    expect(breakdown.overallScore).toBe(72);
    expect(breakdown.summaryNote).toContain("No planned sessions");
    expect(Number.isNaN(breakdown.overallScore)).toBe(false);
  });

  it("scores a recovery-only unplanned week from recovery, not 0%", () => {
    const wellness = eachDayKey("2026-12-14", "2026-12-20").map((day) =>
      makeWellness(day, { sleepSeconds: 8 * 3600 }),
    );
    const breakdown = analyzeWeek(baseInput({ wellness })).breakdown;
    expect(breakdown.mode).toBe("fallback");
    expect(breakdown.consistencyScore).toBe(0);
    expect(breakdown.recoveryScore).toBe(100);
    expect(breakdown.overallScore).toBe(30);
  });

  it("returns an empty week instead of 0% when there is no data", () => {
    const breakdown = analyzeWeek(baseInput()).breakdown;
    expect(breakdown.mode).toBe("empty");
    expect(breakdown.overallScore).toBe(0);
    expect(breakdown.summaryNote).toBe(
      "No sessions or recovery readings in this week yet.",
    );
  });

  it("handles a week that has not started yet", () => {
    const breakdown = analyzeWeek(
      baseInput({ weekStart: "2026-12-21", today: "2026-12-19" }),
    ).breakdown;
    expect(breakdown.mode).toBe("empty");
    expect(breakdown.evaluatedDays).toBe(0);
    expect(breakdown.summaryNote).toBe("This week has not started yet.");
    expect(breakdown.overallScore).toBe(0);
  });

  it("evaluates the current week only to date", () => {
    const analysis = analyzeWeek(
      baseInput({
        weekStart: WEEK_START,
        today: "2026-12-16",
        events: [
          makeEvent({
            id: "today-run",
            startDateLocal: "2026-12-16T07:00:00",
            plannedLoad: 80,
            plannedTimeSeconds: 3600,
          }),
          makeEvent({
            id: "friday-run",
            startDateLocal: "2026-12-18T07:00:00",
          }),
        ],
        activities: [
          makeActivity({
            id: "today-act",
            startDateLocal: "2026-12-16T07:05:00",
            startDate: "2026-12-16T12:05:00Z",
            pairedEventId: "today-run",
            compliance: 100,
          }),
        ],
      }),
    );
    expect(analysis.isComplete).toBe(false);
    expect(analysis.evaluatedThrough).toBe("2026-12-16");
    expect(analysis.evaluatedDays).toBe(3);
    expect(analysis.breakdown.plannedSessions).toBe(2);
    expect(analysis.planned.find((p) => p.event.id === "friday-run")?.outcome).toBe(
      "upcoming",
    );
    expect(analysis.breakdown.overallScore).toBeGreaterThan(0);
  });

  it("builds consecutive Monday weeks for history", () => {
    const weeks = buildWeeklyHistory({
      today: TODAY_AFTER,
      firstWeekStart: "2026-12-07",
      lastWeekStart: WEEK_START,
      activities: [],
      events: [],
      wellness: [],
      zoneSummaries: [],
      garminDays: [],
    });
    expect(weeks.map((week) => week.weekStart)).toEqual([
      "2026-12-07",
      WEEK_START,
    ]);
  });
});
