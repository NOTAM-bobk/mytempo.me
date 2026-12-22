import { describe, expect, it } from "vitest";
import {
  EVENT_CATEGORY_OPTIONS,
  EVENT_SPORT_OPTIONS,
  eventCategorySupportsEndDate,
  eventRescheduleSchema,
  eventWriteSchema,
  buildComplianceMap,
  buildEventWriteInput,
  classifyCompliancePercent,
  defaultEventForm,
  eventTouchesRange,
  eventToFormValues,
  getComplianceDetail,
  getEventCategoryLabel,
  getEventSportOptions,
  getEventStartParts,
  hideCompletedEvents,
  isComplianceEvent,
  isManageableEvent,
  isMarkerEventCategory,
  shiftEventToDay,
  toUpstreamEventPayload,
  toUpstreamReschedulePayload,
  type EventFormValues,
} from "@/lib/planning";
import type {
  ActivitySummary,
  CalendarEventSummary,
} from "@/lib/intervals/types";

function makeEvent(
  overrides: Partial<CalendarEventSummary> & { id: string },
): CalendarEventSummary {
  return {
    startDateLocal: "2026-12-16T07:00:00",
    endDateLocal: null,
    category: "WORKOUT",
    type: "Run",
    name: "Planned run",
    description: null,
    plannedTimeSeconds: 3600,
    plannedDistanceMeters: 10000,
    plannedLoad: 80,
    ...overrides,
  };
}

function makeActivity(
  overrides: Partial<ActivitySummary> & { id: string },
): ActivitySummary {
  return {
    name: "Run",
    startDateLocal: "2026-12-16T07:05:00",
    startDate: "2026-12-16T12:05:00Z",
    type: "Run",
    distanceMeters: 10000,
    movingTimeSeconds: 3600,
    elevationGainMeters: 50,
    averageSpeedMps: 2.8,
    averageHeartRate: 145,
    averageWatts: null,
    trainingLoad: 80,
    limited: false,
    pairedEventId: null,
    compliance: null,
    ...overrides,
  };
}

function validForm(overrides: Partial<EventFormValues> = {}): EventFormValues {
  return {
    category: "RACE_B",
    type: "Run",
    name: "Autumn half",
    description: "Steady effort.",
    startDate: "2026-12-18",
    startTime: "07:30",
    allDay: false,
    endDate: "2026-12-20",
    durationMinutes: "90",
    distance: "10",
    load: "80",
    repeat: "none",
    repeatUntil: "",
    ...overrides,
  };
}

describe("event form and payload validation", () => {
  it("builds a metric create payload with an exclusive end date", () => {
    const result = buildEventWriteInput(validForm(), "metric");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.input).toEqual({
      category: "RACE_B",
      type: "Run",
      name: "Autumn half",
      description: "Steady effort.",
      startDateLocal: "2026-12-18T07:30:00",
      endDateLocal: "2026-12-21T00:00:00",
      plannedTimeSeconds: 5400,
      plannedDistanceMeters: 10000,
      plannedLoad: 80,
    });
    expect(toUpstreamEventPayload(result.input, "create")).toEqual({
      category: "RACE_B",
      type: "Run",
      name: "Autumn half",
      description: "Steady effort.",
      start_date_local: "2026-12-18T07:30:00",
      end_date_local: "2026-12-21T00:00:00",
      moving_time: 5400,
      distance: 10000,
      icu_training_load: 80,
    });
  });

  it("converts imperial distances and rounds to centimetres", () => {
    const result = buildEventWriteInput(
      validForm({ distance: "10", endDate: "" }),
      "imperial",
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.input.plannedDistanceMeters).toBe(16093.44);
      expect(result.input.endDateLocal).toBeNull();
    }
  });

  it("clears fields on update and ignores targets for notes", () => {
    const result = buildEventWriteInput(
      validForm({
        category: "NOTE",
        name: "Travel week",
        allDay: true,
        endDate: "",
        durationMinutes: "60",
        distance: "5",
        load: "40",
      }),
      "metric",
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.input).toMatchObject({
      category: "NOTE",
      type: null,
      startDateLocal: "2026-12-18",
      endDateLocal: null,
      plannedTimeSeconds: null,
      plannedDistanceMeters: null,
      plannedLoad: null,
    });
    expect(toUpstreamEventPayload(result.input, "update")).toEqual({
      category: "NOTE",
      type: "",
      name: "Travel week",
      description: "Steady effort.",
      start_date_local: "2026-12-18",
      end_date_local: null,
      moving_time: 0,
      distance: 0,
      icu_training_load: 0,
      time_target: 0,
      distance_target: 0,
      load_target: 0,
    });
  });

  it("mirrors cleared and set targets on update so legacy target fields cannot linger", () => {
    const cleared = buildEventWriteInput(
      validForm({
        category: "WORKOUT",
        name: "Easy run",
        endDate: "",
        durationMinutes: "",
        distance: "",
        load: "",
      }),
      "metric",
    );
    expect(cleared.ok).toBe(true);
    if (!cleared.ok) return;
    expect(toUpstreamEventPayload(cleared.input, "update")).toMatchObject({
      moving_time: 0,
      distance: 0,
      icu_training_load: 0,
      time_target: 0,
      distance_target: 0,
      load_target: 0,
    });

    const filled = buildEventWriteInput(validForm({ endDate: "" }), "metric");
    expect(filled.ok).toBe(true);
    if (!filled.ok) return;
    expect(toUpstreamEventPayload(filled.input, "update")).toMatchObject({
      moving_time: 5400,
      distance: 10000,
      icu_training_load: 80,
      time_target: 5400,
      distance_target: 10000,
      load_target: 80,
    });
  });

  it("ignores end dates for single-day workouts and keeps all-day starts date-only", () => {
    const result = buildEventWriteInput(
      validForm({
        category: "WORKOUT",
        endDate: "2026-12-22",
        allDay: true,
        startTime: "",
      }),
      "metric",
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.input.startDateLocal).toBe("2026-12-18");
      expect(result.input.endDateLocal).toBeNull();
    }
  });

  it("reports field errors for invalid form values", () => {
    const result = buildEventWriteInput(
      validForm({
        name: "   ",
        type: "",
        startDate: "not-a-date",
        startTime: "25:00",
        endDate: "bad-date",
        durationMinutes: "0",
        distance: "-3",
        load: "1.5",
        description: "D".repeat(1001),
      }),
      "metric",
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(Object.keys(result.errors).sort()).toEqual(
      [
        "description",
        "distance",
        "durationMinutes",
        "endDate",
        "load",
        "name",
        "startDate",
        "startTime",
        "type",
      ].sort(),
    );
    expect(result.errors.name).toBe("Add a name for this event.");
  });

  it("rejects event spans longer than 31 days and end dates before start", () => {
    const tooLong = buildEventWriteInput(
      validForm({
        startDate: "2026-12-01",
        endDate: "2027-01-01",
      }),
      "metric",
    );
    expect(tooLong.ok).toBe(false);
    if (!tooLong.ok) {
      expect(tooLong.errors.endDate).toContain("31 days");
    }

    const reversed = buildEventWriteInput(
      validForm({
        startDate: "2026-12-10",
        endDate: "2026-12-09",
      }),
      "metric",
    );
    expect(reversed.ok).toBe(false);
    if (!reversed.ok) {
      expect(reversed.errors.endDate).toBe(
        "End date cannot be before the start date.",
      );
    }
  });

  it("validates write payloads strictly and checks NOTE rules", () => {
    expect(
      eventWriteSchema.safeParse({
        category: "WORKOUT",
        type: "Run",
        name: "Easy",
        description: null,
        startDateLocal: "2026-12-18T07:00:00",
        endDateLocal: null,
        plannedTimeSeconds: 1800,
        plannedDistanceMeters: null,
        plannedLoad: 30,
      }).success,
    ).toBe(true);

    expect(
      eventWriteSchema.safeParse({
        category: "NOTE",
        type: "Run",
        name: "Note",
        description: null,
        startDateLocal: "2026-12-18",
        endDateLocal: null,
        plannedTimeSeconds: null,
        plannedDistanceMeters: null,
        plannedLoad: null,
      }).success,
    ).toBe(false);

    expect(
      eventWriteSchema.safeParse({
        category: "NOTE",
        type: null,
        name: "Note",
        description: null,
        startDateLocal: "2026-12-18",
        endDateLocal: "2026-12-22T00:00:00",
        plannedTimeSeconds: 60,
        plannedDistanceMeters: null,
        plannedLoad: null,
      }).success,
    ).toBe(false);

    expect(
      eventWriteSchema.safeParse({
        category: "WORKOUT",
        type: "Run",
        name: "Easy",
        description: null,
        startDateLocal: "2026-12-18T07:00:00",
        endDateLocal: null,
        plannedTimeSeconds: 1800,
        plannedDistanceMeters: null,
        plannedLoad: 30,
        extra: true,
      }).success,
    ).toBe(false);

    expect(
      eventWriteSchema.safeParse({
        category: "WORKOUT",
        type: "Run",
        name: "Easy",
        description: null,
        startDateLocal: "2026-12-18T07:00:00",
        endDateLocal: "2026-12-18T00:00:00",
        plannedTimeSeconds: 1800,
        plannedDistanceMeters: null,
        plannedLoad: 30,
      }).success,
    ).toBe(false);
  });

  it("validates reschedule payloads separately from full updates", () => {
    const parsed = eventRescheduleSchema.safeParse({
      startDateLocal: "2026-12-19T07:00:00",
      endDateLocal: null,
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(toUpstreamReschedulePayload(parsed.data)).toEqual({
        start_date_local: "2026-12-19T07:00:00",
        end_date_local: null,
      });
    }

    expect(
      eventRescheduleSchema.safeParse({
        startDateLocal: "2026-12-19T07:00:00",
        endDateLocal: null,
        name: "No",
      }).success,
    ).toBe(false);
    expect(
      eventRescheduleSchema.safeParse({
        startDateLocal: "2026-12-19T07:00:00",
        endDateLocal: "2026-12-19T00:00:00",
      }).success,
    ).toBe(false);
  });

  it("starts notes all day and keeps unknown sport types selectable", () => {
    const note = defaultEventForm("2026-12-18", "NOTE");
    expect(note.allDay).toBe(true);
    expect(note.category).toBe("NOTE");
    const workout = defaultEventForm("2026-12-18");
    expect(workout.allDay).toBe(false);
    expect(workout.startTime).toBe("07:00");

    const options = getEventSportOptions("Rowing");
    expect(options.some((option) => option.value === "Rowing")).toBe(true);
    expect(options.some((option) => option.value === "Run")).toBe(true);
    expect(getEventSportOptions("Run").filter((o) => o.value === "Run")).toHaveLength(1);
  });

  it("fills edit forms with inclusive end dates and display units", () => {
    const race = makeEvent({
      id: "r1",
      category: "RACE_A",
      startDateLocal: "2026-12-18T07:00:00",
      endDateLocal: "2026-12-21T00:00:00",
      plannedTimeSeconds: 5400,
      plannedDistanceMeters: 16093.44,
      plannedLoad: 80,
      description: "Race plan",
    });
    expect(eventToFormValues(race, "imperial")).toMatchObject({
      category: "RACE_A",
      type: "Run",
      name: "Planned run",
      description: "Race plan",
      startDate: "2026-12-18",
      startTime: "07:00",
      allDay: false,
      endDate: "2026-12-20",
      durationMinutes: "90",
      distance: "10",
      load: "80",
    });
    expect(eventToFormValues(race, "metric").distance).toBe("16.09");

    const allDay = makeEvent({
      id: "w1",
      startDateLocal: "2026-12-18T00:00:00",
    });
    expect(eventToFormValues(allDay, "metric")).toMatchObject({
      allDay: true,
      endDate: "",
      startTime: "07:00",
    });
    expect(getEventStartParts("2026-12-18T00:00:00")).toEqual({
      date: "2026-12-18",
      time: null,
    });
    expect(getEventStartParts("2026-12-18T06:30:00")).toEqual({
      date: "2026-12-18",
      time: "06:30",
    });
  });

  it("recognizes compliance events and edits only writable unlocked events", () => {
    expect(isComplianceEvent(makeEvent({ id: "1" }))).toBe(true);
    expect(isComplianceEvent(makeEvent({ id: "2", category: "RACE_C" }))).toBe(true);
    expect(isComplianceEvent(makeEvent({ id: "3", category: "NOTE" }))).toBe(false);
    expect(isComplianceEvent(makeEvent({ id: "4", category: "GOAL" }))).toBe(false);

    expect(isManageableEvent(makeEvent({ id: "5" }))).toBe(true);
    expect(isManageableEvent(makeEvent({ id: "6", canEdit: false }))).toBe(false);
    expect(isManageableEvent(makeEvent({ id: "7", category: "TARGET" }))).toBe(true);
    expect(isManageableEvent(makeEvent({ id: "8", category: "HOLIDAY" }))).toBe(true);
    expect(isManageableEvent(makeEvent({ id: "9", category: "GOAL" }))).toBe(false);
  });
});

describe("drag-to-reschedule payloads", () => {
  it("moves timed events and keeps the time suffix", () => {
    const event = makeEvent({
      id: "e1",
      startDateLocal: "2026-12-18T07:00:00",
      endDateLocal: null,
    });
    expect(shiftEventToDay(event, "2026-12-19")).toEqual({
      startDateLocal: "2026-12-19T07:00:00",
      endDateLocal: null,
    });
  });

  it("shifts exclusive end dates by the same number of days", () => {
    const race = makeEvent({
      id: "e2",
      category: "RACE_B",
      startDateLocal: "2026-12-18",
      endDateLocal: "2026-12-21T00:00:00",
    });
    expect(shiftEventToDay(race, "2026-12-20")).toEqual({
      startDateLocal: "2026-12-20",
      endDateLocal: "2026-12-23T00:00:00",
    });

    const single = makeEvent({
      id: "e3",
      startDateLocal: "2026-12-18",
      endDateLocal: "2026-12-19T00:00:00",
    });
    expect(shiftEventToDay(single, "2026-12-15")).toEqual({
      startDateLocal: "2026-12-15",
      endDateLocal: "2026-12-16T00:00:00",
    });
  });

  it("rejects invalid target days", () => {
    const event = makeEvent({ id: "e4" });
    expect(shiftEventToDay(event, "2026-02-30")).toBeNull();
    expect(shiftEventToDay(event, "1999-01-01")).toBeNull();
  });

  it("checks whether an event touches a fetch range using covered days", () => {
    const race = makeEvent({
      id: "e5",
      category: "RACE_A",
      startDateLocal: "2026-12-18",
      endDateLocal: "2026-12-21T00:00:00",
    });
    expect(eventTouchesRange(race, { from: "2026-12-01", to: "2026-12-18" })).toBe(true);
    expect(eventTouchesRange(race, { from: "2026-12-20", to: "2026-12-31" })).toBe(true);
    expect(eventTouchesRange(race, { from: "2026-12-21", to: "2026-12-31" })).toBe(false);
    expect(eventTouchesRange(race, { from: "2026-12-01", to: "2026-12-17" })).toBe(false);
  });
});

describe("compliance", () => {
  it("classifies completion thresholds", () => {
    expect(classifyCompliancePercent(120)).toBe("done");
    expect(classifyCompliancePercent(80)).toBe("done");
    expect(classifyCompliancePercent(79.9)).toBe("partial");
    expect(classifyCompliancePercent(50)).toBe("partial");
    expect(classifyCompliancePercent(49.9)).toBe("missed");
    expect(classifyCompliancePercent(0)).toBe("missed");
  });

  it("uses intervals.icu compliance for paired activities", () => {
    const event = makeEvent({ id: "9010", plannedLoad: 80 });
    const activity = makeActivity({
      id: "a1",
      pairedEventId: "9010",
      compliance: 106.25,
      trainingLoad: 60,
    });
    const map = buildComplianceMap([event], [activity], "2026-12-18");
    expect(map.get("9010")).toEqual({
      state: "done",
      percent: 106,
      basis: "paired",
    });
    expect(getComplianceDetail(map.get("9010")!)).toBe("106% from intervals.icu");

    const ignored = buildComplianceMap(
      [event],
      [{ ...activity, compliance: -1 }],
      "2026-12-18",
    );
    expect(ignored.get("9010")).toEqual({
      state: "done",
      percent: null,
      basis: "paired",
    });
    expect(getComplianceDetail(ignored.get("9010")!)).toBe(
      "Marked done in intervals.icu.",
    );
  });

  it("falls back to planned load, then time, then distance", () => {
    const loadEvent = makeEvent({ id: "e1", plannedLoad: 100 });
    const loadActivity = makeActivity({ id: "a1", trainingLoad: 62 });
    expect(
      buildComplianceMap([loadEvent], [loadActivity], "2026-12-18").get("e1"),
    ).toEqual({ state: "partial", percent: 62, basis: "load" });

    const timeEvent = makeEvent({
      id: "e2",
      plannedLoad: null,
      plannedTimeSeconds: 3600,
    });
    const timeActivity = makeActivity({
      id: "a2",
      trainingLoad: null,
      movingTimeSeconds: 1800,
    });
    expect(
      buildComplianceMap([timeEvent], [timeActivity], "2026-12-18").get("e2"),
    ).toEqual({ state: "partial", percent: 50, basis: "time" });

    const distanceEvent = makeEvent({
      id: "e3",
      plannedLoad: null,
      plannedTimeSeconds: null,
      plannedDistanceMeters: 10000,
    });
    const distanceActivity = makeActivity({
      id: "a3",
      trainingLoad: null,
      movingTimeSeconds: null,
      distanceMeters: 8500,
    });
    expect(
      buildComplianceMap(
        [distanceEvent],
        [distanceActivity],
        "2026-12-18",
      ).get("e3"),
    ).toEqual({ state: "done", percent: 85, basis: "distance" });
  });

  it("sums several linked activities toward the ratio", () => {
    const event = makeEvent({ id: "e1", plannedLoad: 100 });
    const a1 = makeActivity({ id: "a1", pairedEventId: "e1", trainingLoad: 40 });
    const a2 = makeActivity({
      id: "a2",
      pairedEventId: "e1",
      startDateLocal: "2026-12-16T17:00:00",
      trainingLoad: 25,
    });
    expect(
      buildComplianceMap([event], [a1, a2], "2026-12-18").get("e1"),
    ).toEqual({ state: "partial", percent: 65, basis: "load" });
  });

  it("marks events done when a matching activity exists without targets", () => {
    const event = makeEvent({
      id: "e1",
      plannedLoad: null,
      plannedTimeSeconds: null,
      plannedDistanceMeters: null,
    });
    const activity = makeActivity({ id: "a1" });
    const result = buildComplianceMap([event], [activity], "2026-12-18").get(
      "e1",
    );
    expect(result).toEqual({
      state: "done",
      percent: null,
      basis: "activity",
    });
    expect(getComplianceDetail(result!)).toBe("Matched to an activity.");
  });

  it("handles upcoming, missed, and target-less missed events", () => {
    const future = makeEvent({ id: "f1", startDateLocal: "2026-12-20T07:00:00" });
    const past = makeEvent({ id: "m1", startDateLocal: "2026-12-10T07:00:00" });
    const pastNoTargets = makeEvent({
      id: "m2",
      startDateLocal: "2026-12-10T07:00:00",
      plannedLoad: null,
      plannedTimeSeconds: null,
      plannedDistanceMeters: null,
    });
    const map = buildComplianceMap(
      [future, past, pastNoTargets],
      [],
      "2026-12-18",
    );
    expect(map.get("f1")).toEqual({
      state: "upcoming",
      percent: null,
      basis: null,
    });
    expect(map.get("m1")).toEqual({ state: "missed", percent: 0, basis: null });
    expect(map.get("m2")).toEqual({
      state: "missed",
      percent: null,
      basis: null,
    });
    expect(getComplianceDetail(map.get("f1")!)).toBe(
      "No matching activity yet.",
    );
    expect(getComplianceDetail(map.get("m1")!)).toBe(
      "No matching activity found.",
    );
  });

  it("assigns each unpaired activity once, to the closest event", () => {
    const events = [
      makeEvent({ id: "e1", plannedLoad: 50, startDateLocal: "2026-12-16T07:00:00" }),
      makeEvent({ id: "e2", plannedLoad: 100, startDateLocal: "2026-12-16T17:00:00" }),
      makeEvent({ id: "e3", plannedLoad: 100, startDateLocal: "2026-12-16T18:00:00" }),
    ];
    const activity = makeActivity({ id: "a1", trainingLoad: 95 });
    const map = buildComplianceMap(events, [activity], "2026-12-18");
    // The single activity goes to the event with the closest load, so the
    // other same-day events stay missed instead of sharing one session.
    expect(map.get("e2")).toEqual({ state: "done", percent: 95, basis: "load" });
    expect(map.get("e1")).toEqual({ state: "missed", percent: 0, basis: null });
    expect(map.get("e3")).toEqual({ state: "missed", percent: 0, basis: null });
  });

  it("does not reuse activities paired to other events, in other sports, or limited ones", () => {
    const event = makeEvent({ id: "e1", plannedLoad: 100 });
    const pairedElsewhere = makeActivity({
      id: "a1",
      pairedEventId: "9999",
      trainingLoad: 100,
    });
    const otherSport = makeActivity({ id: "a2", type: "Ride", trainingLoad: 100 });
    const limited = makeActivity({ id: "a3", limited: true, trainingLoad: 100 });
    const map = buildComplianceMap(
      [event],
      [pairedElsewhere, otherSport, limited],
      "2026-12-18",
    );
    expect(map.get("e1")?.state).toBe("missed");
  });

  it("matches multi-day races by covered days", () => {
    const race = makeEvent({
      id: "r1",
      category: "RACE_A",
      type: "Run",
      startDateLocal: "2026-12-18",
      endDateLocal: "2026-12-21T00:00:00",
      plannedLoad: 100,
    });
    const stage = makeActivity({
      id: "a1",
      startDateLocal: "2026-12-20T08:00:00",
      trainingLoad: 88,
    });
    expect(buildComplianceMap([race], [stage], "2026-12-18").get("r1")).toEqual({
      state: "done",
      percent: 88,
      basis: "load",
    });
  });

  it("ignores notes and road-map goals and defaults missing targets", () => {
    const note = makeEvent({ id: "n1", category: "NOTE", type: null });
    const goal = makeEvent({ id: "g1", category: "GOAL" });
    const map = buildComplianceMap([note, goal], [], "2026-12-18");
    expect(map.size).toBe(0);

    const event = makeEvent({ id: "e1", plannedLoad: null, plannedTimeSeconds: null, plannedDistanceMeters: null });
    const activity = makeActivity({
      id: "a1",
      trainingLoad: null,
      movingTimeSeconds: null,
      distanceMeters: null,
    });
    expect(buildComplianceMap([event], [activity], "2026-12-18").get("e1")).toEqual({
      state: "done",
      percent: null,
      basis: "activity",
    });
  });
});

describe("hideCompletedEvents", () => {
  it("removes done workouts and races but keeps partial, missed, upcoming, and notes", () => {
    const done = makeEvent({ id: "done", plannedLoad: 100 });
    const partial = makeEvent({
      id: "partial",
      startDateLocal: "2026-12-17T07:00:00",
      plannedLoad: 100,
    });
    const missed = makeEvent({
      id: "missed",
      startDateLocal: "2026-12-15T07:00:00",
      plannedLoad: 100,
    });
    const upcoming = makeEvent({
      id: "upcoming",
      startDateLocal: "2026-12-20T07:00:00",
      plannedLoad: 100,
    });
    const note = makeEvent({
      id: "note",
      category: "NOTE",
      type: null,
      startDateLocal: "2026-12-16T07:00:00",
    });
    const events = [done, partial, missed, upcoming, note];
    const activities = [
      makeActivity({ id: "a1", trainingLoad: 100 }),
      makeActivity({
        id: "a2",
        startDateLocal: "2026-12-17T07:05:00",
        startDate: "2026-12-17T12:05:00Z",
        trainingLoad: 60,
      }),
    ];
    const compliance = buildComplianceMap(events, activities, "2026-12-18");
    expect(compliance.get("done")?.state).toBe("done");
    expect(compliance.get("partial")?.state).toBe("partial");
    expect(compliance.get("missed")?.state).toBe("missed");
    expect(compliance.get("upcoming")?.state).toBe("upcoming");

    const visible = hideCompletedEvents(events, compliance);
    expect(visible.map((event) => event.id)).toEqual([
      "partial",
      "missed",
      "upcoming",
      "note",
    ]);
  });

  it("keeps events that have no compliance entry", () => {
    const events = [makeEvent({ id: "e1" }), makeEvent({ id: "e2", category: "GOAL" })];
    expect(hideCompletedEvents(events, new Map())).toEqual(events);
  });
});

describe("expanded event types", () => {
  it("lists intervals.icu categories and many sport types", () => {
    expect(EVENT_CATEGORY_OPTIONS.map((option) => option.value)).toEqual([
      "WORKOUT",
      "RACE_A",
      "RACE_B",
      "RACE_C",
      "TARGET",
      "PLAN",
      "HOLIDAY",
      "SICK",
      "INJURED",
      "NOTE",
    ]);
    expect(getEventCategoryLabel("TARGET")).toBe("Goal");
    expect(getEventCategoryLabel("PLAN")).toBe("Training phase");
    expect(getEventCategoryLabel("HOLIDAY")).toBe("Holiday");
    expect(getEventCategoryLabel("SICK")).toBe("Sick");
    expect(getEventCategoryLabel("INJURED")).toBe("Injured");

    const sportValues = EVENT_SPORT_OPTIONS.map((option) => option.value);
    expect(sportValues.length).toBeGreaterThan(40);
    expect(new Set(sportValues).size).toBe(sportValues.length);
    for (const value of [
      "Run",
      "TrailRun",
      "GravelRide",
      "MountainBikeRide",
      "VirtualRun",
      "Rowing",
      "Yoga",
      "WeightTraining",
      "AlpineSki",
      "Other",
    ]) {
      expect(sportValues).toContain(value);
    }

    expect(isMarkerEventCategory("HOLIDAY")).toBe(true);
    expect(isMarkerEventCategory("WORKOUT")).toBe(false);
    expect(eventCategorySupportsEndDate("RACE_A")).toBe(true);
    expect(eventCategorySupportsEndDate("PLAN")).toBe(true);
    expect(eventCategorySupportsEndDate("HOLIDAY")).toBe(true);
    expect(eventCategorySupportsEndDate("TARGET")).toBe(false);
    expect(eventCategorySupportsEndDate("WORKOUT")).toBe(false);
  });

  it("handles marker categories without sport or targets", () => {
    const holiday = defaultEventForm("2026-12-24", "HOLIDAY");
    expect(holiday.allDay).toBe(true);
    const result = buildEventWriteInput(
      { ...holiday, name: "Family holiday", endDate: "2026-12-27" },
      "metric",
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.input).toMatchObject({
      category: "HOLIDAY",
      type: null,
      startDateLocal: "2026-12-24",
      endDateLocal: "2026-12-28T00:00:00",
      plannedTimeSeconds: null,
      plannedDistanceMeters: null,
      plannedLoad: null,
    });

    expect(
      eventWriteSchema.safeParse({
        category: "HOLIDAY",
        type: null,
        name: "Family holiday",
        description: null,
        startDateLocal: "2026-12-24",
        endDateLocal: "2026-12-28T00:00:00",
        plannedTimeSeconds: null,
        plannedDistanceMeters: null,
        plannedLoad: null,
      }).success,
    ).toBe(true);
    expect(
      eventWriteSchema.safeParse({
        category: "INJURED",
        type: "Run",
        name: "Shin pain",
        description: null,
        startDateLocal: "2026-12-24",
        endDateLocal: null,
        plannedTimeSeconds: null,
        plannedDistanceMeters: null,
        plannedLoad: null,
      }).success,
    ).toBe(false);

    const edit = eventToFormValues(
      makeEvent({
        id: "h1",
        category: "HOLIDAY",
        type: null,
        name: "Family holiday",
        startDateLocal: "2026-12-24",
        endDateLocal: "2026-12-28T00:00:00",
        plannedLoad: 20,
      }),
      "metric",
    );
    expect(edit).toMatchObject({
      category: "HOLIDAY",
      allDay: true,
      endDate: "2026-12-27",
      load: "",
      durationMinutes: "",
    });
  });

  it("accepts goal and training phase events with sport and targets", () => {
    const goal = buildEventWriteInput(
      {
        ...defaultEventForm("2026-12-24", "TARGET"),
        name: "Sub-3:30 marathon",
        endDate: "2026-12-27",
        durationMinutes: "30",
        load: "45",
      },
      "metric",
    );
    expect(goal.ok).toBe(true);
    if (!goal.ok) return;
    expect(goal.input).toMatchObject({
      category: "TARGET",
      type: "Run",
      endDateLocal: null,
      plannedTimeSeconds: 1800,
      plannedLoad: 45,
    });

    expect(
      eventWriteSchema.safeParse({
        category: "PLAN",
        type: "Ride",
        name: "Base phase",
        description: null,
        startDateLocal: "2026-12-24",
        endDateLocal: "2027-01-21T00:00:00",
        plannedTimeSeconds: null,
        plannedDistanceMeters: null,
        plannedLoad: null,
      }).success,
    ).toBe(true);
    expect(
      eventWriteSchema.safeParse({
        category: "PLAN",
        type: null,
        name: "Base phase",
        description: null,
        startDateLocal: "2026-12-24",
        endDateLocal: null,
        plannedTimeSeconds: null,
        plannedDistanceMeters: null,
        plannedLoad: null,
      }).success,
    ).toBe(false);
  });
});

