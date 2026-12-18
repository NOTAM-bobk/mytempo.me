import { describe, expect, it } from "vitest";
import {
  collectSportGroups,
  filterActivitiesBySports,
  filterEventsBySports,
  getActivityDateKey,
  getEventCoveredDays,
  getEventLastDay,
  getMonthDays,
  getMonthGridDays,
  getViewWindow,
  getWeekDays,
  groupActivitiesByDate,
  groupEventsByDate,
  shiftCalendarAnchor,
  summarizeRange,
  summarizeWeek,
  summarizeWeeks,
} from "@/lib/calendar";
import {
  formatCalendarTitle,
  formatDateRange,
  formatEventCategory,
  formatWeekLabel,
  getEventTimeLabel,
  getLocalTimeLabel,
} from "@/lib/calendar-format";
import {
  addDays,
  addMonthsToKey,
  dateKeyFromDateTime,
  eachDayKey,
  endOfMonthKey,
  isValidDateKey,
  startOfWeekKey,
} from "@/lib/date-keys";
import type {
  ActivitySummary,
  CalendarEventSummary,
} from "@/lib/intervals/types";

function activity(
  overrides: Partial<ActivitySummary> & { id: string },
): ActivitySummary {
  return {
    name: "Session",
    startDateLocal: "2026-12-16T06:30:00",
    startDate: "2026-12-16T12:30:00Z",
    type: "Run",
    distanceMeters: 10000,
    movingTimeSeconds: 3000,
    elevationGainMeters: 100,
    averageSpeedMps: 3.2,
    averageHeartRate: 150,
    averageWatts: null,
    trainingLoad: 70,
    limited: false,
    ...overrides,
  };
}

function event(
  overrides: Partial<CalendarEventSummary> & { id: string },
): CalendarEventSummary {
  return {
    startDateLocal: "2026-12-19T07:00:00",
    endDateLocal: null,
    category: "WORKOUT",
    type: "Ride",
    name: "Long ride",
    description: null,
    plannedTimeSeconds: 5400,
    plannedDistanceMeters: 40000,
    plannedLoad: 95,
    ...overrides,
  };
}

describe("date key helpers", () => {
  it("validates real calendar dates", () => {
    expect(isValidDateKey("2026-12-18")).toBe(true);
    expect(isValidDateKey("2024-02-29")).toBe(true);
    expect(isValidDateKey("2026-02-29")).toBe(false);
    expect(isValidDateKey("2026-02-30")).toBe(false);
    expect(isValidDateKey("2026-13-01")).toBe(false);
    expect(isValidDateKey("2026-9-1")).toBe(false);
    expect(isValidDateKey("today")).toBe(false);
  });

  it("reads date parts from date-time strings", () => {
    expect(dateKeyFromDateTime("2026-12-18T06:30:00")).toBe("2026-12-18");
    expect(dateKeyFromDateTime("2026-12-18")).toBe("2026-12-18");
    expect(dateKeyFromDateTime("2026-02-30T06:30:00")).toBeNull();
    expect(dateKeyFromDateTime(null)).toBeNull();
  });

  it("adds days and months across boundaries, clamping month ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addMonthsToKey("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonthsToKey("2026-03-31", -1)).toBe("2026-02-28");
    expect(addMonthsToKey("2026-12-18", 1)).toBe("2027-01-18");
  });

  it("computes week starts for Monday and Sunday and lists inclusive days", () => {
    expect(startOfWeekKey("2026-12-16", 1)).toBe("2026-12-14");
    expect(startOfWeekKey("2026-12-16", 0)).toBe("2026-12-13");
    expect(endOfMonthKey("2026-12-18")).toBe("2026-12-31");
    expect(eachDayKey("2026-12-30", "2027-01-02")).toEqual([
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
    ]);
    expect(eachDayKey("2026-12-10", "2026-12-01")).toEqual([]);
    expect(eachDayKey("bad", "2026-12-01")).toEqual([]);
  });
});

describe("calendar windows", () => {
  it("builds a week window with a one-week buffer on both sides", () => {
    const window = getViewWindow("week", "2026-12-16", 1);
    expect(window.visibleStart).toBe("2026-12-14");
    expect(window.visibleEnd).toBe("2026-12-20");
    expect(window.fetchStart).toBe("2026-12-07");
    expect(window.fetchEnd).toBe("2026-12-27");
    expect(window.weeks).toEqual(["2026-12-14"]);
    expect(getWeekDays("2026-12-16", 1)).toHaveLength(7);
  });

  it("uses Sunday as the first column when selected", () => {
    const window = getViewWindow("week", "2026-12-16", 0);
    expect(window.visibleStart).toBe("2026-12-13");
    expect(window.visibleEnd).toBe("2026-12-19");
  });

  it("builds the month grid and weeks for December 2026", () => {
    const grid = getMonthGridDays("2026-12-18", 1);
    expect(grid[0]).toBe("2026-11-30");
    expect(grid[grid.length - 1]).toBe("2027-01-03");
    expect(grid).toHaveLength(35);

    const window = getViewWindow("month", "2026-12-18", 1);
    expect(window.visibleStart).toBe("2026-11-30");
    expect(window.visibleEnd).toBe("2027-01-03");
    expect(window.fetchStart).toBe("2026-11-23");
    expect(window.fetchEnd).toBe("2027-01-10");
    expect(window.weeks).toEqual([
      "2026-11-30",
      "2026-12-07",
      "2026-12-14",
      "2026-12-21",
      "2026-12-28",
    ]);
  });

  it("uses a month range for agenda view", () => {
    const window = getViewWindow("agenda", "2026-12-18", 1);
    expect(window.visibleStart).toBe("2026-12-01");
    expect(window.visibleEnd).toBe("2026-12-31");
    expect(window.fetchStart).toBe("2026-11-24");
    expect(window.fetchEnd).toBe("2027-01-07");
    expect(window.weeks[0]).toBe("2026-11-30");
    expect(window.weeks[window.weeks.length - 1]).toBe("2026-12-28");
    expect(getMonthDays("2026-12-18")).toHaveLength(31);
  });

  it("shifts anchors by week or month and clamps month ends", () => {
    expect(shiftCalendarAnchor("week", "2026-12-16", 1)).toBe("2026-12-23");
    expect(shiftCalendarAnchor("week", "2026-12-16", -1)).toBe("2026-12-09");
    expect(shiftCalendarAnchor("month", "2026-01-31", 1)).toBe("2026-02-28");
    expect(shiftCalendarAnchor("agenda", "2026-01-15", -1)).toBe("2025-12-15");
  });
});

describe("calendar grouping and filtering", () => {
  it("groups activities by local day and sorts by time", () => {
    const morning = activity({ id: "a1", startDateLocal: "2026-12-16T06:30:00" });
    const evening = activity({ id: "a2", startDateLocal: "2026-12-16T18:00:00" });
    const ride = activity({
      id: "a3",
      startDateLocal: null,
      startDate: "2026-12-17T12:00:00Z",
    });
    const undated = activity({
      id: "a4",
      startDateLocal: null,
      startDate: null,
    });

    expect(getActivityDateKey(ride)).toBe("2026-12-17");
    expect(getActivityDateKey(undated)).toBeNull();

    const grouped = groupActivitiesByDate([evening, ride, morning, undated]);
    expect(grouped.get("2026-12-16")?.map((item) => item.id)).toEqual([
      "a1",
      "a2",
    ]);
    expect(grouped.get("2026-12-17")?.map((item) => item.id)).toEqual(["a3"]);
    expect(grouped.size).toBe(2);
  });

  it("shows multi-day events on every day they cover, treating end dates as exclusive", () => {
    const race = event({
      id: "e1",
      category: "RACE_A",
      startDateLocal: "2026-12-18",
      // Exclusive end: Dec 18-20 are covered, Dec 21 is not.
      endDateLocal: "2026-12-21T00:00:00",
    });
    const single = event({
      id: "e2",
      startDateLocal: "2026-12-19T07:00:00",
      endDateLocal: "2026-12-20T00:00:00",
    });
    const backwards = event({
      id: "e3",
      startDateLocal: "2026-12-19",
      endDateLocal: "2026-12-17",
    });

    expect(getEventLastDay(race)).toBe("2026-12-20");
    expect(getEventLastDay(single)).toBe("2026-12-19");
    expect(getEventCoveredDays(race)).toEqual([
      "2026-12-18",
      "2026-12-19",
      "2026-12-20",
    ]);
    expect(getEventCoveredDays(backwards)).toEqual(["2026-12-19"]);

    const grouped = groupEventsByDate([race, single]);
    expect(grouped.get("2026-12-18")?.map((item) => item.id)).toEqual(["e1"]);
    expect(grouped.get("2026-12-19")?.map((item) => item.id)).toEqual([
      "e1",
      "e2",
    ]);
    expect(grouped.get("2026-12-20")?.map((item) => item.id)).toEqual(["e1"]);
    expect(grouped.get("2026-12-21")).toBeUndefined();
  });

  it("caps very long event spans at 31 days", () => {
    const huge = event({
      id: "e9",
      category: "NOTE",
      startDateLocal: "2026-12-01",
      endDateLocal: "2027-06-01T00:00:00",
    });
    const days = getEventCoveredDays(huge);
    expect(days).toHaveLength(31);
    expect(days[0]).toBe("2026-12-01");
    expect(days[days.length - 1]).toBe("2026-12-31");
  });

  it("filters activities and typed events by sport, keeping untyped notes", () => {
    const run = activity({ id: "run", type: "Run" });
    const ride = activity({ id: "ride", type: "GravelRide" });
    const strength = activity({ id: "lift", type: "WeightTraining" });
    const limited = activity({ id: "stub", type: null, limited: true });
    const activities = [run, ride, strength, limited];

    expect(filterActivitiesBySports(activities, new Set())).toHaveLength(4);
    expect(
      filterActivitiesBySports(activities, new Set(["run"])).map((a) => a.id),
    ).toEqual(["run"]);

    const ridePlan = event({ id: "p1", type: "Ride" });
    const runPlan = event({ id: "p2", type: "Run" });
    const note = event({ id: "n1", category: "NOTE", type: null });
    const events = [ridePlan, runPlan, note];

    expect(filterEventsBySports(events, new Set(["ride"])).map((e) => e.id)).toEqual(
      ["p1", "n1"],
    );
    expect(collectSportGroups(activities, events)).toEqual([
      "run",
      "ride",
      "strength",
      "other",
    ]);
  });
});

describe("weekly summaries", () => {
  const activities = [
    activity({
      id: "a1",
      startDateLocal: "2026-12-14T06:30:00",
      distanceMeters: 8000,
      movingTimeSeconds: 2400,
      elevationGainMeters: 60,
      trainingLoad: 50,
    }),
    activity({
      id: "a2",
      startDateLocal: "2026-12-16T18:00:00",
      type: "Ride",
      distanceMeters: 32000,
      movingTimeSeconds: 3600,
      elevationGainMeters: 300,
      trainingLoad: 80,
    }),
    activity({
      id: "a3",
      startDateLocal: "2026-12-21T06:30:00",
      distanceMeters: 5000,
      movingTimeSeconds: 1500,
      elevationGainMeters: 20,
      trainingLoad: 30,
    }),
    activity({
      id: "stub",
      startDateLocal: "2026-12-17T07:00:00",
      type: null,
      distanceMeters: null,
      movingTimeSeconds: null,
      elevationGainMeters: null,
      averageHeartRate: null,
      trainingLoad: null,
      limited: true,
    }),
  ];

  const events = [
    event({
      id: "e1",
      startDateLocal: "2026-12-19T07:00:00",
      plannedTimeSeconds: 5400,
      plannedDistanceMeters: 40000,
      plannedLoad: 95,
    }),
    event({
      id: "e2",
      startDateLocal: "2026-12-15T18:00:00",
      category: "WORKOUT",
      plannedTimeSeconds: 2400,
      plannedDistanceMeters: null,
      plannedLoad: 40,
    }),
    event({
      id: "n1",
      startDateLocal: "2026-12-15T09:00:00",
      category: "NOTE",
      type: null,
      plannedTimeSeconds: 9999,
      plannedDistanceMeters: 9999,
      plannedLoad: 9999,
    }),
    event({
      id: "e3",
      startDateLocal: "2026-12-22T07:00:00",
      plannedTimeSeconds: null,
      plannedDistanceMeters: null,
      plannedLoad: null,
    }),
  ];

  it("totals completed work in the week and leaves out neighbouring weeks", () => {
    const summary = summarizeWeek(activities, events, "2026-12-14");
    expect(summary).toEqual({
      weekStart: "2026-12-14",
      weekEnd: "2026-12-20",
      completedCount: 3,
      timeSeconds: 6000,
      distanceMeters: 40000,
      elevationMeters: 360,
      load: 130,
      plannedCount: 2,
      plannedTimeSeconds: 7800,
      plannedDistanceMeters: 40000,
      plannedLoad: 135,
    });
  });

  it("returns null planned targets when the week has no targets", () => {
    const summary = summarizeWeek(activities, events, "2026-12-21");
    expect(summary.completedCount).toBe(1);
    expect(summary.timeSeconds).toBe(1500);
    expect(summary.plannedCount).toBe(1);
    expect(summary.plannedTimeSeconds).toBeNull();
    expect(summary.plannedDistanceMeters).toBeNull();
    expect(summary.plannedLoad).toBeNull();
  });

  it("summarizes only a sub-range, such as the in-month days of a partial week", () => {
    const withNovember = [
      ...activities,
      activity({
        id: "nov-30",
        startDateLocal: "2026-11-30T18:00:00",
        distanceMeters: 0,
        movingTimeSeconds: 2400,
        elevationGainMeters: 0,
        trainingLoad: 35,
      }),
    ];
    const fullWeek = summarizeRange(
      withNovember,
      events,
      "2026-11-30",
      "2026-12-06",
    );
    expect(fullWeek.weekStart).toBe("2026-11-30");
    expect(fullWeek.weekEnd).toBe("2026-12-06");
    expect(fullWeek.completedCount).toBe(1);
    expect(fullWeek.load).toBe(35);

    const decemberOnly = summarizeRange(
      withNovember,
      events,
      "2026-12-01",
      "2026-12-06",
    );
    expect(decemberOnly.completedCount).toBe(0);
    expect(decemberOnly.timeSeconds).toBe(0);
    expect(decemberOnly.load).toBe(0);
  });

  it("summarizes several weeks at once", () => {
    const summaries = summarizeWeeks(activities, events, [
      "2026-12-14",
      "2026-12-21",
    ]);
    expect(summaries).toHaveLength(2);
    expect(summaries[0]?.load).toBe(130);
    expect(summaries[1]?.load).toBe(30);
  });

  it("counts multi-day races and TARGET events in every week they cover", () => {
    const spanning = [
      event({
        id: "race",
        category: "RACE_A",
        startDateLocal: "2026-12-18T07:00:00",
        endDateLocal: "2026-12-23T00:00:00",
        plannedTimeSeconds: 7200,
        plannedDistanceMeters: 21000,
        plannedLoad: 150,
      }),
      event({
        id: "target",
        category: "TARGET",
        startDateLocal: "2026-12-16T06:00:00",
        endDateLocal: null,
        plannedTimeSeconds: null,
        plannedDistanceMeters: null,
        plannedLoad: 40,
      }),
    ];

    const firstWeek = summarizeWeek([], spanning, "2026-12-14");
    expect(firstWeek.plannedCount).toBe(2);
    expect(firstWeek.plannedTimeSeconds).toBe(7200);
    expect(firstWeek.plannedDistanceMeters).toBe(21000);
    expect(firstWeek.plannedLoad).toBe(190);

    const secondWeek = summarizeWeek([], spanning, "2026-12-21");
    expect(secondWeek.plannedCount).toBe(1);
    expect(secondWeek.plannedTimeSeconds).toBe(7200);
    expect(secondWeek.plannedLoad).toBe(150);

    const laterWeek = summarizeWeek([], spanning, "2026-12-28");
    expect(laterWeek.plannedCount).toBe(0);
    expect(laterWeek.plannedLoad).toBeNull();
  });
});

describe("calendar and event formatting", () => {
  it("formats local times without shifting timezones", () => {
    expect(getLocalTimeLabel("2026-12-18T06:42:00")).toBe("6:42 AM");
    expect(getLocalTimeLabel("2026-12-18T18:05:00")).toBe("6:05 PM");
    expect(getLocalTimeLabel("2026-12-18T00:15:00")).toBe("12:15 AM");
    expect(getLocalTimeLabel("2026-12-18T12:00:00")).toBe("12:00 PM");
    expect(getLocalTimeLabel("2026-12-18")).toBeNull();
    expect(getLocalTimeLabel(null)).toBeNull();
  });

  it("treats midnight event starts as all day", () => {
    expect(getEventTimeLabel("2026-12-18T00:00:00")).toBeNull();
    expect(getEventTimeLabel("2026-12-18")).toBeNull();
    expect(getEventTimeLabel("2026-12-18T07:05:00")).toBe("7:05 AM");
    expect(getEventTimeLabel("2026-12-18T00:15:00")).toBe("12:15 AM");
    expect(getEventTimeLabel(null)).toBeNull();
  });

  it("formats date ranges, week labels, titles, and categories", () => {
    expect(formatDateRange("2026-12-14", "2026-12-20")).toBe(
      "Dec 14 – 20, 2026",
    );
    expect(formatDateRange("2026-12-28", "2027-01-03")).toBe(
      "Dec 28, 2026 – Jan 3, 2027",
    );
    expect(formatDateRange("2026-11-30", "2026-12-06")).toBe(
      "Nov 30 – Dec 6, 2026",
    );
    expect(formatWeekLabel("2026-12-14")).toBe("Week of Dec 14 – 20, 2026");
    expect(formatCalendarTitle("week", "2026-12-16", 1)).toBe(
      "Dec 14 – 20, 2026",
    );
    expect(formatCalendarTitle("month", "2026-12-16", 1)).toBe(
      "December 2026",
    );
    expect(formatCalendarTitle("agenda", "2026-12-16", 1)).toBe(
      "December 2026",
    );
    expect(formatEventCategory("WORKOUT")).toBe("Workout");
    expect(formatEventCategory("NOTE")).toBe("Note");
    expect(formatEventCategory("RACE_B")).toBe("Race");
    expect(formatEventCategory("GOAL")).toBe("Goal");
    expect(formatEventCategory("CAMP")).toBe("Camp");
  });
});
