import { describe, expect, it } from "vitest";
import {
  toPublicActivities,
  toPublicActivity,
  toPublicEvent,
  toPublicEvents,
  toPublicWellness,
} from "@/lib/intervals/sanitize";

const ACTIVITY_KEYS = [
  "averageHeartRate",
  "averageSpeedMps",
  "averageWatts",
  "compliance",
  "distanceMeters",
  "elevationGainMeters",
  "id",
  "limited",
  "movingTimeSeconds",
  "name",
  "pairedEventId",
  "startDate",
  "startDateLocal",
  "trainingLoad",
  "type",
];

const RAW_ACTIVITY = {
  id: "a123",
  name: "  Morning Run  ",
  start_date_local: "2026-12-18T06:30:00",
  start_date: "2026-12-18T12:30:00Z",
  type: "Run",
  distance: 10000,
  moving_time: 3000,
  total_elevation_gain: 120,
  average_speed: 3.2,
  average_heartrate: 150,
  icu_average_watts: null,
  icu_training_load: 74,
  source: "GARMIN_CONNECT",
  // Fields that must never leave the server.
  icu_api_key: "activity-secret-key",
  email: "runner@example.com",
  external_id: "external-123",
  device_name: "Garmin Forerunner",
  _note: "internal note",
  oauth_client_name: "Some App",
  tags: ["private-tag"],
};

describe("toPublicActivity", () => {
  it("returns only allowlisted activity fields", () => {
    const activity = toPublicActivity(RAW_ACTIVITY);
    expect(activity).not.toBeNull();
    expect(Object.keys(activity!).sort()).toEqual(ACTIVITY_KEYS);
    expect(activity).toEqual({
      id: "a123",
      name: "Morning Run",
      startDateLocal: "2026-12-18T06:30:00",
      startDate: "2026-12-18T12:30:00Z",
      type: "Run",
      distanceMeters: 10000,
      movingTimeSeconds: 3000,
      elevationGainMeters: 120,
      averageSpeedMps: 3.2,
      averageHeartRate: 150,
      averageWatts: null,
      trainingLoad: 74,
      limited: false,
      pairedEventId: null,
      compliance: null,
    });
  });

  it("forwards the paired event id and compliance value", () => {
    const activity = toPublicActivity({
      ...RAW_ACTIVITY,
      paired_event_id: 9010,
      compliance: 106.25,
    });
    expect(activity?.pairedEventId).toBe("9010");
    expect(activity?.compliance).toBe(106.25);

    const ignored = toPublicActivity({
      ...RAW_ACTIVITY,
      compliance: -1,
    });
    expect(ignored?.compliance).toBe(-1);
    expect(ignored?.pairedEventId).toBeNull();
  });

  it("never includes secrets, contact fields, or raw upstream extras", () => {
    const serialized = JSON.stringify(toPublicActivity(RAW_ACTIVITY));
    for (const secret of [
      "activity-secret-key",
      "runner@example.com",
      "external-123",
      "Garmin Forerunner",
      "internal note",
      "Some App",
      "private-tag",
      "icu_api_key",
    ]) {
      expect(serialized).not.toContain(secret);
    }
  });

  it("detects Strava restricted stubs with a _note and hides the note", () => {
    const stub = toPublicActivity({
      id: 16639341172,
      icu_athlete_id: "i12345",
      start_date_local: "2025-12-03T15:43:42",
      source: "STRAVA",
      _note: "STRAVA activities are not available via the API",
    });
    expect(stub).toMatchObject({
      id: "16639341172",
      name: "Limited activity",
      limited: true,
      type: null,
      distanceMeters: null,
      movingTimeSeconds: null,
      trainingLoad: null,
    });
    expect(JSON.stringify(stub)).not.toContain("STRAVA activities");
    expect(JSON.stringify(stub)).not.toContain("icu_athlete_id");
  });

  it("detects Strava stubs even when the note is missing", () => {
    const stub = toPublicActivity({
      id: "strava-2",
      source: "STRAVA",
      start_date_local: "2026-11-20T07:00:00",
    });
    expect(stub?.limited).toBe(true);
    expect(stub?.name).toBe("Limited activity");
  });

  it("marks a no-note Strava stub with name and type as limited when metrics are missing", () => {
    const stub = toPublicActivity({
      id: "strava-3",
      source: "STRAVA",
      name: "Lunch Run",
      type: "Run",
      start_date_local: "2026-11-21T12:00:00",
    });
    expect(stub?.limited).toBe(true);
    expect(stub?.name).toBe("Lunch Run");
  });

  it("does not mark a Strava-sourced activity as limited when data is present", () => {
    const activity = toPublicActivity({
      id: "strava-full",
      source: "STRAVA",
      name: "Lunch Ride",
      type: "Ride",
      distance: 25000,
      moving_time: 3600,
      start_date_local: "2026-11-20T12:00:00",
    });
    expect(activity?.limited).toBe(false);
    expect(activity?.name).toBe("Lunch Ride");
  });

  it("tolerates odd or missing values and falls back safely", () => {
    const activity = toPublicActivity({
      id: "odd",
      name: "   ",
      type: 42,
      distance: -5,
      moving_time: "fast",
      average_speed: 0,
      average_heartrate: Number.NaN,
      icu_average_watts: -10,
      icu_training_load: -3,
      start_date_local: "",
    });
    expect(activity).toEqual({
      id: "odd",
      name: "Untitled activity",
      startDateLocal: null,
      startDate: null,
      type: null,
      distanceMeters: null,
      movingTimeSeconds: null,
      elevationGainMeters: null,
      averageSpeedMps: null,
      averageHeartRate: null,
      averageWatts: null,
      trainingLoad: null,
      limited: false,
      pairedEventId: null,
      compliance: null,
    });
  });

  it("falls back to icu_distance when distance is missing", () => {
    expect(
      toPublicActivity({ id: "d1", icu_distance: 4200 })?.distanceMeters,
    ).toBe(4200);
  });

  it("returns null for entries without an id", () => {
    expect(toPublicActivity(null)).toBeNull();
    expect(toPublicActivity([])).toBeNull();
    expect(toPublicActivity({ name: "No id" })).toBeNull();
    expect(toPublicActivity({ id: "   " })).toBeNull();
  });
});

describe("toPublicActivities", () => {
  it("returns null when the upstream payload is not an array", () => {
    expect(toPublicActivities(null)).toBeNull();
    expect(toPublicActivities({ activities: [] })).toBeNull();
    expect(toPublicActivities("nope")).toBeNull();
  });

  it("drops malformed entries and keeps valid ones", () => {
    const activities = toPublicActivities([
      RAW_ACTIVITY,
      null,
      { name: "missing id" },
      { id: "ok-2", name: "Evening Ride", type: "Ride" },
    ]);
    expect(activities?.map((item) => item.id)).toEqual(["a123", "ok-2"]);
  });
});

const EVENT_KEYS = [
  "canEdit",
  "category",
  "description",
  "endDateLocal",
  "id",
  "name",
  "plannedDistanceMeters",
  "plannedLoad",
  "plannedTimeSeconds",
  "startDateLocal",
  "type",
];

describe("toPublicEvent", () => {
  const rawEvent = {
    id: 555,
    start_date_local: "2026-12-19T07:00:00",
    end_date_local: "2026-12-19T09:00:00",
    category: "workout",
    type: "Ride",
    name: "Long ride",
    description: "  Steady endurance.  ",
    time_target: 5400,
    moving_time: 7200,
    distance_target: 40000,
    distance: 50000,
    icu_training_load: 95,
    load_target: 80,
    hide_from_athlete: false,
    athlete_id: "i12345",
    created_by_id: "i12345",
    workout_doc: { secret: "do-not-forward" },
    external_id: "plan-123",
  };

  it("returns only allowlisted event fields", () => {
    const event = toPublicEvent(rawEvent);
    expect(event).not.toBeNull();
    expect(Object.keys(event!).sort()).toEqual(EVENT_KEYS);
    expect(event).toEqual({
      id: "555",
      startDateLocal: "2026-12-19T07:00:00",
      endDateLocal: "2026-12-19T09:00:00",
      category: "WORKOUT",
      type: "Ride",
      name: "Long ride",
      description: "Steady endurance.",
      // Workout fields win over TARGET fields when both are present.
      plannedTimeSeconds: 7200,
      plannedDistanceMeters: 50000,
      plannedLoad: 95,
      canEdit: true,
    });
    const serialized = JSON.stringify(event);
    expect(serialized).not.toContain("do-not-forward");
    expect(serialized).not.toContain("plan-123");
    expect(serialized).not.toContain("created_by_id");
  });

  it("falls back to TARGET fields when workout fields are missing", () => {
    const event = toPublicEvent({
      id: "e2",
      start_date_local: "2026-12-20",
      category: "TARGET",
      time_target: 2400,
      distance_target: 12000,
      load_target: 30,
    });
    expect(event).toMatchObject({
      name: "Planned workout",
      plannedTimeSeconds: 2400,
      plannedDistanceMeters: 12000,
      plannedLoad: 30,
    });
  });

  it("treats zero workout and target fields as cleared", () => {
    const event = toPublicEvent({
      id: "e3",
      start_date_local: "2026-12-20",
      category: "WORKOUT",
      moving_time: 0,
      distance: 0,
      icu_training_load: 0,
      time_target: 0,
      distance_target: 0,
      load_target: 0,
    });
    expect(event?.plannedTimeSeconds).toBeNull();
    expect(event?.plannedDistanceMeters).toBeNull();
    expect(event?.plannedLoad).toBeNull();
  });

  it("marks events as read-only when intervals.icu locks them", () => {
    const event = toPublicEvent({
      ...rawEvent,
      athlete_cannot_edit: true,
    });
    expect(event?.canEdit).toBe(false);
    expect(
      toPublicEvent({ ...rawEvent, athlete_cannot_edit: "yes" })?.canEdit,
    ).toBe(true);
  });

  it("hides events marked hide_from_athlete and drops malformed entries", () => {
    expect(
      toPublicEvent({ ...rawEvent, hide_from_athlete: true }),
    ).toBeNull();
    expect(toPublicEvent({ ...rawEvent, id: null })).toBeNull();
    expect(toPublicEvent({ ...rawEvent, start_date_local: "" })).toBeNull();
    expect(toPublicEvent(null)).toBeNull();
  });

  it("clips very long names and descriptions", () => {
    const event = toPublicEvent({
      ...rawEvent,
      name: "N".repeat(300),
      description: "D".repeat(2000),
    });
    expect(event?.name).toHaveLength(160);
    expect(event?.description).toHaveLength(1000);
  });

  it("names notes and goals when the name is missing", () => {
    expect(
      toPublicEvent({
        id: 1,
        start_date_local: "2026-12-20",
        category: "NOTE",
      })?.name,
    ).toBe("Note");
    expect(
      toPublicEvent({
        id: 2,
        start_date_local: "2026-12-20",
        category: "RACE_A",
      })?.name,
    ).toBe("Race");
    expect(
      toPublicEvent({
        id: 3,
        start_date_local: "2026-12-20",
        category: "GOAL",
      })?.name,
    ).toBe("Goal");
  });
});

describe("toPublicEvents", () => {
  it("returns null for non-arrays and filters hidden or malformed events", () => {
    expect(toPublicEvents(null)).toBeNull();
    expect(toPublicEvents({})).toBeNull();
    const events = toPublicEvents([
      { id: 1, start_date_local: "2026-12-19", category: "WORKOUT" },
      { id: 2, start_date_local: "2026-12-20", hide_from_athlete: true },
      null,
      { id: 3, start_date_local: "" },
    ]);
    expect(events?.map((event) => event.id)).toEqual(["1"]);
  });
});

describe("toPublicWellness", () => {
  const RAW_WELLNESS = {
    id: "2026-12-18",
    restingHR: 48,
    hrv: 72.5,
    sleepSecs: 27000,
    sleepScore: 84,
    steps: 8412,
    weight: 72.5,
    ctl: 62.4,
    atl: 58.1,
    rampRate: 2.4,
    readiness: 78,
    soreness: 2,
    mood: 4,
    comments: "private comment",
    email: "runner@example.com",
    icu_api_key: "wellness-secret",
  };

  it("returns only allowlisted wellness fields", () => {
    const wellness = toPublicWellness(RAW_WELLNESS);
    expect(wellness).toEqual({
      date: "2026-12-18",
      restingHeartRate: 48,
      hrv: 72.5,
      sleepSeconds: 27000,
      sleepScore: 84,
      steps: 8412,
      weightKg: 72.5,
      ctl: 62.4,
      atl: 58.1,
      rampRate: 2.4,
      readiness: 78,
    });
    expect(Object.keys(wellness!).sort()).toEqual([
      "atl",
      "ctl",
      "date",
      "hrv",
      "rampRate",
      "readiness",
      "restingHeartRate",
      "sleepScore",
      "sleepSeconds",
      "steps",
      "weightKg",
    ]);
    const serialized = JSON.stringify(wellness);
    expect(serialized).not.toContain("private comment");
    expect(serialized).not.toContain("runner@example.com");
    expect(serialized).not.toContain("wellness-secret");
    expect(serialized).not.toContain("soreness");
  });

  it("tolerates missing and invalid values", () => {
    const wellness = toPublicWellness({
      id: "2026-12-18",
      restingHR: -2,
      hrv: null,
      sleepSecs: "long",
      sleepScore: -1,
      steps: -5,
      weight: 0,
      ctl: 0,
      atl: null,
      rampRate: "fast",
      readiness: Number.NaN,
    });
    expect(wellness).toEqual({
      date: "2026-12-18",
      restingHeartRate: null,
      hrv: null,
      sleepSeconds: null,
      sleepScore: null,
      steps: null,
      weightKg: null,
      ctl: 0,
      atl: null,
      rampRate: null,
      readiness: null,
    });
  });

  it("returns null for non-records or records without an id", () => {
    expect(toPublicWellness(null)).toBeNull();
    expect(toPublicWellness([])).toBeNull();
    expect(toPublicWellness("2026-12-18")).toBeNull();
    expect(toPublicWellness({ restingHR: 50 })).toBeNull();
    expect(toPublicWellness({ id: "not-a-date", restingHR: 50 })).toBeNull();
  });
});
