import { describe, expect, it } from "vitest";
import {
  buildActivityStatGroups,
  buildZoneDistributions,
  formatCompassDirection,
  formatPercent,
  formatWindSpeed,
} from "@/lib/activity-analysis";
import {
  toPublicActivityDetail,
  toPublicActivityStreams,
  toPublicIntervals,
} from "@/lib/intervals/sanitize";
import { computeSplits } from "@/lib/intervals/splits";
import type { ActivityStreamsResponse } from "@/lib/intervals/types";

const DETAIL_KEYS = [
  "id",
  "name",
  "type",
  "startDateLocal",
  "startDate",
  "limited",
  "distanceMeters",
  "movingTimeSeconds",
  "elapsedTimeSeconds",
  "averageSpeedMps",
  "maxSpeedMps",
  "elevationGainMeters",
  "elevationLossMeters",
  "calories",
  "averageAltitudeMeters",
  "minAltitudeMeters",
  "maxAltitudeMeters",
  "averageHeartRate",
  "maxHeartRate",
  "restingHeartRate",
  "lthr",
  "decouplingPercent",
  "averageWatts",
  "normalizedPowerWatts",
  "intensityPercent",
  "variabilityIndex",
  "ftpWatts",
  "workKj",
  "wattsPerKg",
  "efficiencyFactor",
  "averageCadence",
  "averageStrideMeters",
  "groundContactTimeMs",
  "verticalOscillationMm",
  "verticalRatioPercent",
  "stanceTimeBalancePercent",
  "lrBalancePercent",
  "averageTempC",
  "minTempC",
  "maxTempC",
  "averageWeatherTempC",
  "averageFeelsLikeC",
  "averageWindSpeedMps",
  "averageWindGustMps",
  "prevailingWindDeg",
  "headwindPercent",
  "tailwindPercent",
  "averageCloudsPercent",
  "trainingLoad",
  "perceivedExertion",
  "feel",
  "compliance",
  "polarizationIndex",
  "strainScore",
  "trimp",
  "weightKg",
  "hrZoneTimes",
  "powerZoneTimes",
  "paceZoneTimes",
  "hrZones",
  "powerZones",
  "paceZones",
  "thresholdPaceMps",
  "useGapZoneTimes",
  "availableStreams",
].sort();

const RAW_DETAIL = {
  id: "i203735252",
  name: "  Long Sunday Ride  ",
  type: "Ride",
  start_date_local: "2026-12-13T08:15:00",
  start_date: "2026-12-13T08:15:00Z",
  source: "GARMIN_CONNECT",
  distance: 108000,
  moving_time: 10800,
  elapsed_time: 11400,
  average_speed: 10,
  max_speed: 16.5,
  total_elevation_gain: 1450,
  total_elevation_loss: 1440,
  calories: 2600,
  average_altitude: 320,
  min_altitude: 120,
  max_altitude: 780,
  average_heartrate: 142,
  max_heartrate: 178,
  icu_resting_hr: 48,
  lthr: 168,
  decoupling: 3.2,
  icu_average_watts: 205,
  icu_weighted_avg_watts: 218,
  icu_intensity: 72,
  icu_variability_index: 1.06,
  icu_ftp: 300,
  icu_joules: 2214000,
  icu_weight: 72.5,
  icu_efficiency_factor: 1.21,
  average_cadence: 86,
  average_stride: 1.2,
  average_stance_time: 250,
  average_vertical_oscillation: 8.6,
  average_vertical_ratio: 7.1,
  average_stance_time_balance: 50.4,
  avg_lr_balance: 51.2,
  average_temp: 12,
  min_temp: 8,
  max_temp: 15,
  average_weather_temp: 11,
  average_feels_like: 10,
  average_wind_speed: 4.5,
  average_wind_gust: 7.2,
  prevailing_wind_deg: 315,
  headwind_percent: 35,
  tailwind_percent: 41,
  average_clouds: 22,
  icu_training_load: 185,
  perceived_exertion: 6.5,
  feel: 3,
  compliance: 98,
  polarization_index: 1.4,
  strain_score: 12.1,
  trimp: 220.5,
  icu_hr_zone_times: [300, 900, 4200, 4800, 600],
  icu_zone_times: [
    { id: "Z1", secs: 600 },
    { id: "Z2", secs: 1800 },
    { id: "Z3", secs: 5400 },
    { id: "Z4", secs: 3000 },
  ],
  pace_zone_times: null,
  icu_hr_zones: [120, 140, 160, 175, 190],
  icu_power_zones: [50, 75, 90, 105, 120, 150, 999],
  pace_zones: null,
  threshold_pace: null,
  use_gap_zone_times: false,
  stream_types: [
    "time",
    "distance",
    "latlng",
    "raw_watts",
    "raw_heartrate",
    "secret-stream",
  ],
  // Fields that must never leave the server.
  icu_api_key: "detail-secret-key",
  email: "rider@example.com",
  external_id: "ext-999",
  device_name: "Garmin Edge 1040",
  description: "private notes",
  _note: "internal note",
  oauth_client_name: "Private App",
  athlete_id: "i12345",
};

describe("toPublicActivityDetail", () => {
  it("returns only allowlisted detail fields", () => {
    const detail = toPublicActivityDetail(RAW_DETAIL);
    expect(detail).not.toBeNull();
    expect(Object.keys(detail!).sort()).toEqual(DETAIL_KEYS);
  });

  it("maps metrics, zones and available streams", () => {
    const detail = toPublicActivityDetail(RAW_DETAIL)!;
    expect(detail).toMatchObject({
      id: "i203735252",
      name: "Long Sunday Ride",
      type: "Ride",
      startDateLocal: "2026-12-13T08:15:00",
      startDate: "2026-12-13T08:15:00Z",
      limited: false,
      distanceMeters: 108000,
      movingTimeSeconds: 10800,
      elapsedTimeSeconds: 11400,
      averageSpeedMps: 10,
      maxSpeedMps: 16.5,
      elevationGainMeters: 1450,
      elevationLossMeters: 1440,
      calories: 2600,
      averageAltitudeMeters: 320,
      minAltitudeMeters: 120,
      maxAltitudeMeters: 780,
      averageHeartRate: 142,
      maxHeartRate: 178,
      restingHeartRate: 48,
      lthr: 168,
      decouplingPercent: 3.2,
      averageWatts: 205,
      normalizedPowerWatts: 218,
      intensityPercent: 72,
      variabilityIndex: 1.06,
      ftpWatts: 300,
      workKj: 2214,
      efficiencyFactor: 1.21,
      averageCadence: 86,
      averageStrideMeters: 1.2,
      groundContactTimeMs: 250,
      verticalOscillationMm: 8.6,
      verticalRatioPercent: 7.1,
      stanceTimeBalancePercent: 50.4,
      lrBalancePercent: 51.2,
      averageTempC: 12,
      minTempC: 8,
      maxTempC: 15,
      averageWeatherTempC: 11,
      averageFeelsLikeC: 10,
      averageWindSpeedMps: 4.5,
      averageWindGustMps: 7.2,
      prevailingWindDeg: 315,
      headwindPercent: 35,
      tailwindPercent: 41,
      averageCloudsPercent: 22,
      trainingLoad: 185,
      perceivedExertion: 6.5,
      feel: 3,
      compliance: 98,
      polarizationIndex: 1.4,
      strainScore: 12.1,
      trimp: 220.5,
      weightKg: 72.5,
      hrZoneTimes: [300, 900, 4200, 4800, 600],
      powerZoneTimes: [
        { id: "Z1", secs: 600 },
        { id: "Z2", secs: 1800 },
        { id: "Z3", secs: 5400 },
        { id: "Z4", secs: 3000 },
      ],
      paceZoneTimes: null,
      hrZones: [120, 140, 160, 175, 190],
      powerZones: [50, 75, 90, 105, 120, 150, 999],
      paceZones: null,
      thresholdPaceMps: null,
      useGapZoneTimes: false,
      availableStreams: ["time", "distance", "latlng", "watts", "heartrate"],
    });
    expect(detail.wattsPerKg).toBeCloseTo(205 / 72.5, 5);
  });

  it("never includes secrets, contact fields, or raw upstream extras", () => {
    const serialized = JSON.stringify(toPublicActivityDetail(RAW_DETAIL));
    for (const secret of [
      "detail-secret-key",
      "rider@example.com",
      "ext-999",
      "Garmin Edge 1040",
      "private notes",
      "internal note",
      "Private App",
      "secret-stream",
      "raw_watts",
      "raw_heartrate",
      "icu_api_key",
      "athlete_id",
      "GARMIN_CONNECT",
    ]) {
      expect(serialized).not.toContain(secret);
    }
  });

  it("turns Strava stubs into a limited detail with no metrics", () => {
    const stub = toPublicActivityDetail({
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
      averageHeartRate: null,
      hrZoneTimes: null,
      availableStreams: [],
    });
    expect(Object.keys(stub!).sort()).toEqual(DETAIL_KEYS);
    const serialized = JSON.stringify(stub);
    expect(serialized).not.toContain("STRAVA activities");
    expect(serialized).not.toContain("icu_athlete_id");
  });

  it("keeps a Strava-sourced activity when full data is present", () => {
    const detail = toPublicActivityDetail({
      id: "strava-full",
      source: "STRAVA",
      name: "Lunch Ride",
      type: "Ride",
      start_date_local: "2026-11-20T12:00:00",
      distance: 25000,
      moving_time: 3600,
      average_speed: 6.94,
    });
    expect(detail?.limited).toBe(false);
    expect(detail?.distanceMeters).toBe(25000);
    expect(detail?.availableStreams).toHaveLength(10);
  });

  it("tolerates missing and invalid values without breaking", () => {
    const detail = toPublicActivityDetail({
      id: "odd",
      name: "   ",
      type: 42,
      distance: -5,
      moving_time: "fast",
      average_speed: 0,
      average_heartrate: Number.NaN,
      icu_joules: -10,
      icu_hr_zone_times: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
      icu_zone_times: "none",
      stream_types: "not-an-array",
    });
    expect(detail).not.toBeNull();
    expect(detail!.name).toBe("Untitled activity");
    expect(detail!.type).toBeNull();
    expect(detail!.distanceMeters).toBeNull();
    expect(detail!.movingTimeSeconds).toBeNull();
    expect(detail!.workKj).toBeNull();
    expect(detail!.hrZoneTimes).toBeNull();
    expect(detail!.powerZoneTimes).toBeNull();
    expect(detail!.availableStreams).toHaveLength(10);
    expect(toPublicActivityDetail(null)).toBeNull();
    expect(toPublicActivityDetail([])).toBeNull();
    expect(toPublicActivityDetail({ name: "No id" })).toBeNull();
  });
});

describe("toPublicIntervals", () => {
  const RAW_INTERVALS = {
    icu_intervals: [
      {
        id: "int-1",
        type: "WORK",
        label: "3 x 8 min",
        start_index: 10,
        end_index: 120,
        start_time: 10,
        moving_time: 480,
        elapsed_time: 500,
        distance: 2500,
        average_watts: 320,
        weighted_average_watts: 325,
        max_watts: 410,
        average_heartrate: 168,
        max_heartrate: 178,
        average_speed: 5.2,
        average_cadence: 180,
        gap: 5.3,
        total_elevation_gain: 12,
        zone: 4,
        // Private extras that must not be forwarded.
        secret_field: "interval-secret",
        device_name: "Watch",
        icu_api_key: "interval-key",
      },
      { label: "Recovery", type: "RECOVERY", moving_time: 120 },
    ],
    icu_groups: [{ id: "secret-group", name: "private" }],
  };

  it("returns allowlisted intervals only", () => {
    const intervals = toPublicIntervals(RAW_INTERVALS);
    expect(intervals).toHaveLength(2);
    expect(Object.keys(intervals![0]!).sort()).toEqual(
      [
        "id",
        "type",
        "label",
        "startIndex",
        "endIndex",
        "startTimeSeconds",
        "movingTimeSeconds",
        "elapsedTimeSeconds",
        "distanceMeters",
        "averageWatts",
        "weightedAverageWatts",
        "maxWatts",
        "averageHeartRate",
        "maxHeartRate",
        "averageSpeedMps",
        "averageCadence",
        "gapMps",
        "elevationGainMeters",
        "zone",
      ].sort(),
    );
    expect(intervals![0]).toEqual({
      id: "int-1",
      type: "WORK",
      label: "3 x 8 min",
      startIndex: 10,
      endIndex: 120,
      startTimeSeconds: 10,
      movingTimeSeconds: 480,
      elapsedTimeSeconds: 500,
      distanceMeters: 2500,
      averageWatts: 320,
      weightedAverageWatts: 325,
      maxWatts: 410,
      averageHeartRate: 168,
      maxHeartRate: 178,
      averageSpeedMps: 5.2,
      averageCadence: 180,
      gapMps: 5.3,
      elevationGainMeters: 12,
      zone: 4,
    });
    expect(intervals![1]).toMatchObject({
      id: "2",
      label: "Recovery",
      type: "RECOVERY",
      movingTimeSeconds: 120,
    });
    const serialized = JSON.stringify(intervals);
    expect(serialized).not.toContain("interval-secret");
    expect(serialized).not.toContain("secret-group");
    expect(serialized).not.toContain("interval-key");
  });

  it("returns an empty list when intervals are absent and null for bad shapes", () => {
    expect(toPublicIntervals({})).toEqual([]);
    expect(toPublicIntervals({ icu_intervals: null })).toEqual([]);
    expect(toPublicIntervals({ icu_intervals: "bad" })).toBeNull();
    expect(toPublicIntervals([])).toBeNull();
    expect(toPublicIntervals(null)).toBeNull();
  });
});

function makeRunStreams(samples: number, totalMeters: number) {
  const time: number[] = [];
  const distance: number[] = [];
  const heartrate: number[] = [];
  const altitude: number[] = [];
  const latlng: [number, number][] = [];
  for (let index = 0; index < samples; index += 1) {
    const t = (10800 * index) / (samples - 1);
    const d = (totalMeters * index) / (samples - 1);
    time.push(t);
    distance.push(d);
    heartrate.push(140 + (index % 10));
    altitude.push(100 + d * 0.01);
    latlng.push([45 + d * 1e-5, -73 + d * 1e-5]);
  }
  return { time, distance, heartrate, altitude, latlng };
}

describe("toPublicActivityStreams", () => {
  it("downsamples a 3-hour run to about 1500 points and keeps full-resolution splits", () => {
    const raw = makeRunStreams(10801, 30000);
    const response = toPublicActivityStreams([
      { type: "time", data: raw.time },
      { type: "distance", data: raw.distance },
      { type: "heartrate", data: raw.heartrate },
      { type: "altitude", data: raw.altitude },
      { type: "latlng", data: raw.latlng },
      { type: "raw_secret", data: raw.time },
    ]);
    expect(response).not.toBeNull();
    const data = response as ActivityStreamsResponse;
    expect(data.length).toBe(10801);
    expect(data.indices).toHaveLength(1500);
    expect(data.indices[0]).toBe(0);
    expect(data.indices[data.indices.length - 1]).toBe(10800);
    for (let index = 1; index < data.indices.length; index += 1) {
      expect(data.indices[index]!).toBeGreaterThan(data.indices[index - 1]!);
    }
    expect(data.streams.map((stream) => stream.type)).toEqual([
      "time",
      "distance",
      "latlng",
      "altitude",
      "heartrate",
    ]);
    for (const stream of data.streams) {
      expect(stream.data).toHaveLength(1500);
      if (stream.type === "latlng") {
        expect(stream.data2).toHaveLength(1500);
      }
    }
    const latlng = data.streams.find((stream) => stream.type === "latlng")!;
    expect(latlng.data[0]).toBeCloseTo(45, 6);
    expect(latlng.data2![0]).toBeCloseTo(-73, 6);
    expect(latlng.data[latlng.data.length - 1]).toBeCloseTo(45.3, 6);

    // Three hours at 2.78 m/s = 30 km, 360 s per km.
    const km = data.splits.km!;
    expect(km.unitMeters).toBe(1000);
    expect(km.splits).toHaveLength(30);
    for (const split of km.splits) {
      expect(split.partial).toBe(false);
      expect(split.durationSeconds).toBeCloseTo(360, 2);
      expect(split.paceSecondsPerUnit).toBeCloseTo(360, 2);
      expect(split.distanceMeters).toBe(1000);
      expect(split.averageHeartRate).toBeGreaterThanOrEqual(140);
      expect(split.averageHeartRate).toBeLessThanOrEqual(150);
      expect(split.elevationChangeMeters).toBeCloseTo(10, 2);
    }
    expect(km.fastestSplitIndex).not.toBeNull();
    expect(km.fastestSplitIndex!).toBeGreaterThanOrEqual(0);
    expect(km.fastestSplitIndex!).toBeLessThan(30);

    const mile = data.splits.mile!;
    expect(mile.unitMeters).toBeCloseTo(1609.344, 5);
    expect(mile.splits).toHaveLength(19);
    expect(mile.splits[0]!.partial).toBe(false);
    expect(mile.splits[0]!.distanceMeters).toBeCloseTo(1609.344, 3);
    expect(mile.splits[0]!.paceSecondsPerUnit).toBeCloseTo(579.36, 2);
    expect(mile.splits[18]!.partial).toBe(true);
    expect(mile.splits[18]!.distanceMeters).toBeCloseTo(1031.808, 3);
  });

  it("accepts latitude and longitude in separate arrays", () => {
    const response = toPublicActivityStreams([
      { type: "latlng", data: [40, 41], data2: [-70, -71] },
      { type: "watts", data: [100, 250] },
    ]);
    expect(response).not.toBeNull();
    expect(response!.length).toBe(2);
    expect(response!.indices).toEqual([0, 1]);
    expect(response!.splits.km).toBeNull();
    expect(response!.splits.mile).toBeNull();
    const latlng = response!.streams.find((stream) => stream.type === "latlng")!;
    expect(latlng.data).toEqual([40, 41]);
    expect(latlng.data2).toEqual([-70, -71]);
    const watts = response!.streams.find((stream) => stream.type === "watts")!;
    expect(watts.data).toEqual([100, 250]);
  });

  it("computes a partial final split and ignores invalid latlng pairs", () => {
    const response = toPublicActivityStreams([
      { type: "time", data: [0, 400, 500] },
      { type: "distance", data: [0, 2000, 2500] },
      { type: "latlng", data: [[95, 0], [45, 200], [46, -73]] },
    ]);
    const km = response!.splits.km!;
    expect(km.splits).toHaveLength(3);
    expect(km.splits.map((split) => split.distanceMeters)).toEqual([1000, 1000, 500]);
    expect(km.splits.map((split) => split.partial)).toEqual([false, false, true]);
    expect(km.splits[2]!.durationSeconds).toBeCloseTo(100, 5);
    expect(km.splits[2]!.paceSecondsPerUnit).toBeCloseTo(200, 5);
    expect(km.fastestSplitIndex).toBe(0);
    const latlng = response!.streams.find((stream) => stream.type === "latlng")!;
    // An out-of-range coordinate pair becomes null instead of reaching the map.
    expect(latlng.data).toEqual([null, null, 46]);
    expect(latlng.data2).toEqual([null, null, -73]);
  });

  it("handles empty, missing and malformed stream payloads", () => {
    expect(toPublicActivityStreams(null)).toBeNull();
    expect(toPublicActivityStreams("nope")).toBeNull();
    expect(toPublicActivityStreams(42)).toBeNull();
    expect(toPublicActivityStreams([])).toEqual({
      streams: [],
      indices: [],
      length: 0,
      splits: { km: null, mile: null },
    });
    expect(toPublicActivityStreams({ streams: [] })).toEqual({
      streams: [],
      indices: [],
      length: 0,
      splits: { km: null, mile: null },
    });
    expect(
      toPublicActivityStreams([{ type: "secret", data: [1, 2] }]),
    ).toEqual({
      streams: [],
      indices: [],
      length: 0,
      splits: { km: null, mile: null },
    });
    expect(
      toPublicActivityStreams([{ type: "watts", data: ["secret", null] }]),
    ).toEqual({
      streams: [],
      indices: [],
      length: 0,
      splits: { km: null, mile: null },
    });
  });

  it("does not treat raw_watts as the allowlisted watts stream", () => {
    const response = toPublicActivityStreams([
      { type: "raw_watts", data: [100, 200] },
      { type: "watts", data: [150, 250] },
    ]);
    expect(response!.streams.map((stream) => stream.type)).toEqual(["watts"]);
    expect(response!.streams[0]!.data).toEqual([150, 250]);
  });
});

describe("computeSplits", () => {
  it("returns null when distance or time is missing or flat", () => {
    expect(
      computeSplits({ time: null, distance: null, altitude: null, heartrate: null }, 1000),
    ).toBeNull();
    expect(
      computeSplits({ time: [0, 10], distance: null, altitude: null, heartrate: null }, 1000),
    ).toBeNull();
    expect(
      computeSplits(
        { time: [0, 10, 20], distance: [100, 100, 100], altitude: null, heartrate: null },
        1000,
      ),
    ).toBeNull();
    expect(
      computeSplits(
        { time: [0, 10], distance: [0, 1000], altitude: null, heartrate: null },
        0,
      ),
    ).toBeNull();
  });

  it("finds the fastest full split and computes heart rate and elevation", () => {
    const splits = computeSplits(
      {
        time: [0, 300, 580, 900],
        distance: [0, 1000, 2000, 3000],
        altitude: [100, 110, 105, 130],
        heartrate: [150, 160, 170, 180],
      },
      1000,
    );
    expect(splits).not.toBeNull();
    expect(splits!.splits.map((split) => split.durationSeconds)).toEqual([
      300, 280, 320,
    ]);
    expect(splits!.splits.map((split) => split.paceSecondsPerUnit)).toEqual([
      300, 280, 320,
    ]);
    expect(splits!.splits.map((split) => split.averageHeartRate)).toEqual([
      160, 170, 180,
    ]);
    expect(
      splits!.splits.map((split) => split.elevationChangeMeters),
    ).toEqual([10, -5, 25]);
    expect(splits!.fastestSplitIndex).toBe(1);
    expect(splits!.splits.map((split) => split.number)).toEqual([1, 2, 3]);
  });

  it("scales a partial split up to a full-unit pace and skips it for fastest", () => {
    const splits = computeSplits(
      {
        time: [0, 400, 500],
        distance: [0, 2000, 2500],
        altitude: null,
        heartrate: null,
      },
      1000,
    );
    expect(splits!.splits).toHaveLength(3);
    expect(splits!.splits[2]).toMatchObject({
      number: 3,
      partial: true,
      distanceMeters: 500,
    });
    expect(splits!.splits[2]!.paceSecondsPerUnit).toBeCloseTo(200, 5);
    expect(splits!.fastestSplitIndex).toBe(0);
    expect(splits!.splits[1]!.averageHeartRate).toBeNull();
    expect(splits!.splits[1]!.elevationChangeMeters).toBeNull();
  });

  it("supports mile units", () => {
    const splits = computeSplits(
      {
        time: [0, 320, 600],
        distance: [0, 1609.344, 3000],
        altitude: null,
        heartrate: null,
      },
      1609.344,
    );
    expect(splits!.splits).toHaveLength(2);
    expect(splits!.splits[0]).toMatchObject({ partial: false, number: 1 });
    expect(splits!.splits[0]!.paceSecondsPerUnit).toBeCloseTo(320, 5);
    expect(splits!.splits[1]!.partial).toBe(true);
    expect(splits!.splits[1]!.distanceMeters).toBeCloseTo(1390.656, 3);
    expect(splits!.fastestSplitIndex).toBe(0);
  });
});

describe("buildZoneDistributions", () => {
  const detail = toPublicActivityDetail({
    id: "z1",
    name: "Zones",
    type: "Ride",
    distance: 10000,
    moving_time: 2200,
    icu_ftp: 300,
    icu_power_zones: [50, 75, 90, 105, 120, 150, 999],
    icu_zone_times: [
      { id: "Z1", secs: 600 },
      { id: "Z2", secs: 1200 },
      { id: "Z3", secs: 300 },
      { id: "Z4", secs: 0 },
      { id: "Z5", secs: 60 },
      { id: "Z6", secs: 30 },
      { id: "Z7", secs: 10 },
    ],
    icu_hr_zones: [120, 140, 160, 175, 190],
    icu_hr_zone_times: [300, 600, 900, 300, 0],
    threshold_pace: 4,
    pace_zones: [70, 85, 95, 100, 105, 999],
    pace_zone_times: [60, 120, 30, 0, 0, 10],
  })!;

  it("builds power, heart rate and pace zone bars with time and percent", () => {
    const distributions = buildZoneDistributions(detail, "metric");
    expect(distributions.map((item) => item.id)).toEqual([
      "power",
      "hr",
      "pace",
    ]);

    const power = distributions[0]!;
    expect(power.totalSeconds).toBe(2200);
    expect(power.zones).toHaveLength(6);
    expect(power.zones.map((zone) => zone.label)).toEqual([
      "Z1",
      "Z2",
      "Z3",
      "Z5",
      "Z6",
      "Z7",
    ]);
    expect(power.zones.map((zone) => zone.rangeLabel)).toEqual([
      "≤ 150 W",
      "151–225 W",
      "226–270 W",
      "316–360 W",
      "361–450 W",
      "> 451 W",
    ]);
    expect(power.zones[1]!.seconds).toBe(1200);
    expect(power.zones[1]!.percent).toBeCloseTo((1200 / 2200) * 100, 5);
    expect(power.zones[1]!.colorIndex).toBe(2);
    const powerPercent = power.zones.reduce((sum, zone) => sum + zone.percent, 0);
    expect(powerPercent).toBeCloseTo(100, 5);

    const hr = distributions[1]!;
    expect(hr.totalSeconds).toBe(2100);
    expect(hr.zones).toHaveLength(4);
    expect(hr.zones.map((zone) => zone.rangeLabel)).toEqual([
      "≤ 120 bpm",
      "121–140 bpm",
      "141–160 bpm",
      "161–175 bpm",
    ]);
    expect(hr.zones[2]!.seconds).toBe(900);
    expect(hr.zones[2]!.percent).toBeCloseTo((900 / 2100) * 100, 5);

    const pace = distributions[2]!;
    expect(pace.totalSeconds).toBe(220);
    expect(pace.zones).toHaveLength(4);
    expect(pace.zones[0]!.rangeLabel).toBe("slower than 5:57 /km");
    expect(pace.zones[1]!.rangeLabel).toBe("4:54–5:57 /km");
    expect(pace.zones[2]!.rangeLabel).toBe("4:23–4:54 /km");
    expect(pace.zones[3]!.rangeLabel).toBe("faster than 3:58 /km");
    expect(pace.zones[1]!.percent).toBeCloseTo((120 / 220) * 100, 5);
  });

  it("uses mile pace labels for imperial units", () => {
    const pace = buildZoneDistributions(detail, "imperial").find(
      (item) => item.id === "pace",
    )!;
    expect(pace.zones[0]!.rangeLabel).toMatch(/\/mi$/);
    expect(pace.zones[0]!.rangeLabel).toContain("9:35");
  });

  it("returns no distributions when zone data is missing", () => {
    const empty = toPublicActivityDetail({
      id: "empty",
      name: "Empty",
      type: "Ride",
    })!;
    expect(buildZoneDistributions(empty, "metric")).toEqual([]);
    const zero = toPublicActivityDetail({
      id: "zero",
      name: "Zero",
      type: "Ride",
      icu_hr_zone_times: [0, 0],
      icu_zone_times: [{ id: "Z1", secs: 0 }],
    })!;
    expect(buildZoneDistributions(zero, "metric")).toEqual([]);
  });

  it("formats percentages, wind speed and compass direction", () => {
    expect(formatPercent(0)).toBe("0%");
    expect(formatPercent(0.4)).toBe("0.4%");
    expect(formatPercent(9.9)).toBe("9.9%");
    expect(formatPercent(34.6)).toBe("35%");
    expect(formatPercent(Number.NaN)).toBe("0%");
    expect(formatWindSpeed(10, "metric")).toBe("36 km/h");
    expect(formatWindSpeed(10, "imperial")).toBe("22 mph");
    expect(formatWindSpeed(null, "metric")).toBe("—");
    expect(formatWindSpeed(-1, "metric")).toBe("—");
    expect(formatCompassDirection(0)).toBe("N");
    expect(formatCompassDirection(315)).toBe("NW");
    expect(formatCompassDirection(360)).toBe("N");
    expect(formatCompassDirection(-45)).toBe("NW");
    expect(formatCompassDirection(Number.NaN)).toBeNull();
    expect(formatCompassDirection(null)).toBeNull();
  });
});

describe("buildActivityStatGroups", () => {
  const rawRun = {
    id: "r1",
    name: "Tempo Run",
    type: "Run",
    start_date_local: "2026-12-13T07:00:00",
    distance: 10000,
    moving_time: 2400,
    elapsed_time: 2500,
    average_speed: 4.1667,
    max_speed: 5,
    total_elevation_gain: 42,
    calories: 700,
    average_heartrate: 165,
    max_heartrate: 182,
    average_cadence: 178,
    average_stride: 1.32,
    average_temp: 18,
    average_wind_speed: 3,
    prevailing_wind_deg: 315,
    icu_training_load: 88,
  };

  function groupItems(groups: ReturnType<typeof buildActivityStatGroups>) {
    const map: Record<string, Record<string, string>> = {};
    for (const group of groups) {
      map[group.id] = {};
      for (const item of group.items) map[group.id]![item.label] = item.value;
    }
    return map;
  }

  it("builds run stats in metric and hides empty groups", () => {
    const detail = toPublicActivityDetail(rawRun)!;
    const groups = buildActivityStatGroups(detail, "metric");
    expect(groups.map((group) => group.id)).toEqual([
      "overview",
      "heart-rate",
      "cadence",
      "environment",
      "load",
    ]);
    expect(groups.every((group) => group.items.length > 0)).toBe(true);
    const items = groupItems(groups);
    expect(items.overview).toMatchObject({
      Distance: "10.00 km",
      "Moving time": "40:00",
      "Elapsed time": "41:40",
      "Avg pace": "4:00 /km",
      "Best pace": "3:20 /km",
      "Elevation gain": "42 m",
      Calories: "700 kcal",
    });
    expect(items["heart-rate"]).toEqual({
      "Avg HR": "165 bpm",
      "Max HR": "182 bpm",
    });
    expect(items.cadence).toEqual({
      "Avg cadence": "178 spm",
      "Stride length": "1.32 m",
    });
    expect(items.environment).toEqual({
      "Avg temp": "18°C",
      Wind: "11 km/h",
      "Wind direction": "NW",
    });
    expect(items.load).toEqual({ "Training load": "88" });
    expect(items.power).toBeUndefined();
  });

  it("converts stats to imperial units", () => {
    const detail = toPublicActivityDetail(rawRun)!;
    const items = groupItems(buildActivityStatGroups(detail, "imperial"));
    expect(items.overview).toMatchObject({
      Distance: "6.21 mi",
      "Avg pace": "6:26 /mi",
      "Best pace": "5:22 /mi",
      "Elevation gain": "138 ft",
    });
    expect(items.environment).toMatchObject({
      "Avg temp": "64°F",
      Wind: "7 mph",
    });
  });

  it("shows only the groups that have data", () => {
    const onlyHr = toPublicActivityDetail({
      id: "hr-only",
      name: "HR only",
      type: "Run",
      average_heartrate: 150,
    })!;
    const groups = buildActivityStatGroups(onlyHr, "metric");
    expect(groups.map((group) => group.id)).toEqual(["heart-rate"]);
    expect(groups[0]!.items).toEqual([{ label: "Avg HR", value: "150 bpm" }]);

    const limitedStub = toPublicActivityDetail({
      id: "stub",
      source: "STRAVA",
      _note: "hidden",
    })!;
    expect(buildActivityStatGroups(limitedStub, "metric")).toEqual([]);
  });

  it("builds ride power and environment stats and ignores invalid numbers", () => {
    const ride = toPublicActivityDetail({
      id: "ride-1",
      name: "Ride",
      type: "Ride",
      distance: 50000,
      moving_time: 5400,
      average_speed: 9.26,
      icu_average_watts: 210,
      icu_weighted_avg_watts: 225,
      icu_intensity: 75,
      icu_ftp: 280,
      icu_joules: 1134000,
      icu_weight: 70,
      icu_efficiency_factor: 1.25,
      icu_variability_index: 1.07,
      icu_training_load: 140,
      average_wind_speed: -4,
      average_temp: Number.NaN,
      average_clouds: 40,
      average_stance_time_balance: Number.NaN,
    })!;
    const groups = buildActivityStatGroups(ride, "metric");
    const items = groupItems(groups);
    expect(groups.map((group) => group.id)).toEqual([
      "overview",
      "power",
      "environment",
      "load",
    ]);
    expect(items.overview).toMatchObject({
      Distance: "50.00 km",
      "Avg speed": "33.3 km/h",
    });
    expect(items.power).toMatchObject({
      "Avg power": "210 W",
      "Normalized power": "225 W",
      "FTP used": "280 W",
      "Work": "1134 kJ",
      "Watts per kg": "3.00 W/kg",
    });
    expect(items.environment).toEqual({ "Cloud cover": "40%" });
    expect(items.load).toEqual({ "Training load": "140", Weight: "70.0 kg" });
    const serialized = JSON.stringify(groups);
    expect(serialized).not.toContain("NaN");
    expect(serialized).not.toContain("—");
  });
});
