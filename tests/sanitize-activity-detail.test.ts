import { describe, expect, it } from "vitest";
import {
  MAX_STREAM_POINTS,
  toPublicActivityDetail,
  toPublicActivityStreams,
  toPublicIntervals,
} from "@/lib/intervals/sanitize";

const DETAIL_KEYS = [
  "id",
  "name",
  "description",
  "startDateLocal",
  "startDate",
  "type",
  "subType",
  "trainer",
  "commute",
  "race",
  "limited",
  "deviceName",
  "distanceMeters",
  "movingTimeSeconds",
  "elapsedTimeSeconds",
  "elevationGainMeters",
  "elevationLossMeters",
  "averageSpeedMps",
  "maxSpeedMps",
  "averageHeartRate",
  "maxHeartRate",
  "averageCadence",
  "maxCadence",
  "calories",
  "averageTempC",
  "hasWeather",
  "averageWeatherTempC",
  "averageFeelsLikeC",
  "averageWindSpeedMps",
  "averageWindGustMps",
  "prevailingWindDeg",
  "averageClouds",
  "headwindPercent",
  "tailwindPercent",
  "maxRain",
  "maxSnow",
  "averageWatts",
  "weightedAverageWatts",
  "maxWatts",
  "trainingLoad",
  "intensityPercent",
  "variabilityIndex",
  "ftpWatts",
  "joules",
  "weightKg",
  "decouplingPercent",
  "efficiencyFactor",
  "trimp",
  "strainScore",
  "powerLoad",
  "hrLoad",
  "paceLoad",
  "stanceTimeMs",
  "verticalOscillationMm",
  "verticalRatio",
  "strideLengthMeters",
  "stanceBalancePercent",
  "legSpringStiffness",
  "impactLoadingRate",
  "zoneSets",
].sort();

const RAW_DETAIL = {
  id: "i999",
  name: "  Long Ride  ",
  description: "  Steady endurance ride.  ",
  start_date_local: "2026-12-18T08:00:00",
  start_date: "2026-12-18T14:00:00Z",
  type: "Ride",
  sub_type: "RACE",
  trainer: false,
  commute: false,
  race: true,
  source: "GARMIN_CONNECT",
  device_name: "Garmin Edge 1040",
  distance: 100400,
  moving_time: 10800,
  elapsed_time: 11400,
  total_elevation_gain: 1420,
  total_elevation_loss: 1410,
  average_speed: 9.296,
  max_speed: 16.5,
  average_heartrate: 141,
  max_heartrate: 176,
  average_cadence: 86.2,
  calories: 2200,
  average_temp: 18,
  has_weather: true,
  average_weather_temp: 17.5,
  average_feels_like: 16.8,
  average_wind_speed: 4.2,
  average_wind_gust: 7.5,
  prevailing_wind_deg: 225,
  average_clouds: 40,
  headwind_percent: 30,
  tailwind_percent: 25,
  max_rain: 0,
  max_snow: 0,
  icu_average_watts: 182,
  icu_weighted_avg_watts: 205,
  icu_training_load: 310,
  icu_intensity: 87.4,
  icu_variability_index: 1.13,
  icu_ftp: 245,
  icu_joules: 1_965_600,
  icu_weight: 72.5,
  decoupling: 3.2,
  icu_efficiency_factor: 1.45,
  trimp: 220.4,
  strain_score: 140.2,
  power_load: 300,
  hr_load: 280,
  pace_load: null,
  icu_hr_zones: [142, 154, 163, 171, 190],
  icu_hr_zone_times: [120, 600, 1800, 3600, 0],
  icu_zone_times: [
    { id: "Z1", secs: 300 },
    { id: "Z2", secs: 1800 },
    { id: "Z3", secs: 2400 },
    { id: "SS", secs: 500 },
    { id: "Z4", secs: 1500 },
    { id: "Z5", secs: 600 },
    { id: "Z6", secs: 200 },
    { id: "Z7", secs: 0 },
  ],
  icu_power_zones: [55, 75, 90, 105, 120, 150, 999],
  threshold_pace: 3.5714,
  pace_zones: [77.5, 87.7, 94.3, 100, 103.4, 111.5, 999],
  pace_zone_times: [123, 665, 723, 203, 3, 0, 0],
  gap_zone_times: [177, 704, 347, 281, 82, 71, 54],
  use_gap_zone_times: true,
  // Must never leave the server.
  icu_api_key: "detail-secret-key",
  email: "runner@example.com",
  external_id: "external-999",
  strava_id: "strava-999",
  power_meter_serial: "serial-123",
  oauth_client_name: "Private App",
  icu_athlete_id: "i12345",
};

describe("toPublicActivityDetail", () => {
  it("returns only allowlisted detail fields", () => {
    const detail = toPublicActivityDetail(RAW_DETAIL);
    expect(detail).not.toBeNull();
    expect(Object.keys(detail!).sort()).toEqual(DETAIL_KEYS);
    expect(detail).toMatchObject({
      id: "i999",
      name: "Long Ride",
      description: "Steady endurance ride.",
      deviceName: "Garmin Edge 1040",
      type: "Ride",
      subType: "RACE",
      race: true,
      limited: false,
      distanceMeters: 100400,
      movingTimeSeconds: 10800,
      elapsedTimeSeconds: 11400,
      elevationGainMeters: 1420,
      elevationLossMeters: 1410,
      averageHeartRate: 141,
      maxHeartRate: 176,
      averageWatts: 182,
      weightedAverageWatts: 205,
      trainingLoad: 310,
      intensityPercent: 87.4,
      variabilityIndex: 1.13,
      ftpWatts: 245,
      joules: 1_965_600,
      weightKg: 72.5,
      decouplingPercent: 3.2,
      efficiencyFactor: 1.45,
      trimp: 220.4,
      strainScore: 140.2,
      powerLoad: 300,
      hrLoad: 280,
      paceLoad: null,
      hasWeather: true,
      averageClouds: 40,
      headwindPercent: 30,
      tailwindPercent: 25,
    });
  });

  it("never includes secrets, contact fields, or raw upstream extras", () => {
    const serialized = JSON.stringify(toPublicActivityDetail(RAW_DETAIL));
    for (const secret of [
      "detail-secret-key",
      "runner@example.com",
      "external-999",
      "strava-999",
      "serial-123",
      "Private App",
      "i12345",
      "icu_api_key",
    ]) {
      expect(serialized).not.toContain(secret);
    }
  });

  it("builds heart rate, power, and pace zone sets without the sweet-spot bucket", () => {
    const detail = toPublicActivityDetail(RAW_DETAIL)!;
    expect(detail.zoneSets.map((set) => set.kind)).toEqual([
      "heartRate",
      "power",
      "pace",
    ]);

    const heartRate = detail.zoneSets[0]!;
    expect(heartRate.totalSeconds).toBe(6120);
    expect(heartRate.buckets).toHaveLength(5);
    expect(heartRate.buckets[0]).toEqual({
      zone: 1,
      seconds: 120,
      lower: null,
      upper: 142,
    });
    expect(heartRate.buckets[1]).toEqual({
      zone: 2,
      seconds: 600,
      lower: 143,
      upper: 154,
    });

    const power = detail.zoneSets[1]!;
    expect(power.totalSeconds).toBe(6800);
    expect(power.buckets.map((bucket) => bucket.zone)).toEqual([
      1, 2, 3, 4, 5, 6, 7,
    ]);
    expect(power.buckets.map((bucket) => bucket.upper)).toEqual([
      135, 184, 221, 257, 294, 368, null,
    ]);
    expect(power.buckets[1]?.lower).toBe(135);

    const pace = detail.zoneSets[2]!;
    expect(pace.basis).toBe("gap");
    expect(pace.totalSeconds).toBe(1716);
    expect(pace.buckets).toHaveLength(7);
    expect(pace.buckets[0]?.lower).toBeNull();
    expect(pace.buckets[0]?.upper).toBeCloseTo(3.5714 * 0.775, 6);
    expect(pace.buckets[6]?.upper).toBeNull();
    expect(pace.buckets[6]?.lower).toBeCloseTo(3.5714 * 1.115, 6);
  });

  it("drops a zone set when bounds and times are misaligned", () => {
    const detail = toPublicActivityDetail({
      ...RAW_DETAIL,
      icu_hr_zones: [142, 154, 163],
    })!;
    expect(detail.zoneSets.some((set) => set.kind === "heartRate")).toBe(false);
  });

  it("uses raw pace zone times when GAP times are absent", () => {
    const detail = toPublicActivityDetail({
      ...RAW_DETAIL,
      gap_zone_times: null,
    })!;
    const pace = detail.zoneSets.find((set) => set.kind === "pace")!;
    expect(pace.basis).toBe("pace");
    expect(pace.totalSeconds).toBe(1717);
  });

  it("marks Strava restricted stubs as limited and hides fields", () => {
    const stub = toPublicActivityDetail({
      id: 16639341172,
      start_date_local: "2025-12-03T15:43:42",
      source: "STRAVA",
      _note: "STRAVA activities are not available via the API",
      icu_athlete_id: "i12345",
    });
    expect(stub).toMatchObject({
      id: "16639341172",
      name: "Limited activity",
      limited: true,
      description: null,
      deviceName: null,
      distanceMeters: null,
      movingTimeSeconds: null,
      trainingLoad: null,
      zoneSets: [],
    });
    expect(JSON.stringify(stub)).not.toContain("STRAVA activities");
    expect(JSON.stringify(stub)).not.toContain("i12345");
  });

  it("uses the validated route id when the stub omits its id", () => {
    const stub = toPublicActivityDetail(
      { source: "STRAVA", _note: "restricted" },
      "i555",
    );
    expect(stub?.id).toBe("i555");
    expect(stub?.limited).toBe(true);
  });

  it("does not mark a complete Strava activity as limited", () => {
    const detail = toPublicActivityDetail({
      id: "strava-full",
      source: "STRAVA",
      name: "Long Ride",
      distance: 50000,
      moving_time: 3600,
      start_date_local: "2026-11-20T12:00:00",
    });
    expect(detail?.limited).toBe(false);
    expect(detail?.name).toBe("Long Ride");
  });

  it("tolerates missing and invalid values", () => {
    const detail = toPublicActivityDetail({
      id: "odd",
      distance: -1,
      moving_time: "fast",
      total_elevation_gain: Number.NaN,
      icu_training_load: -2,
      icu_intensity: 0,
    });
    expect(detail).toMatchObject({
      id: "odd",
      name: "Untitled activity",
      limited: false,
      distanceMeters: null,
      movingTimeSeconds: null,
      elevationGainMeters: null,
      trainingLoad: null,
      intensityPercent: null,
      zoneSets: [],
    });
    expect(detail?.strideLengthMeters).toBeNull();
  });

  it("converts step length millimetres to stride metres when average_stride is absent", () => {
    const detail = toPublicActivityDetail({
      ...RAW_DETAIL,
      average_stride: null,
      average_step_length: 1110.5,
    });
    expect(detail?.strideLengthMeters).toBeCloseTo(1.1105, 4);
  });

  it("returns null for non-records", () => {
    expect(toPublicActivityDetail(null)).toBeNull();
    expect(toPublicActivityDetail([])).toBeNull();
    expect(toPublicActivityDetail("i1")).toBeNull();
    expect(toPublicActivityDetail({ name: "No id" })).toBeNull();
  });
});

function makeStreamSet(count: number) {
  const time: number[] = [];
  const distance: (number | null)[] = [];
  const watts: (number | null)[] = [];
  const heartrate: (number | null)[] = [];
  const speed: (number | null)[] = [];
  const cadence: (number | null)[] = [];
  const altitude: (number | null)[] = [];
  const fixedAltitude: (number | null)[] = [];
  const temp: (number | null)[] = [];
  const lat: (number | null)[] = [];
  const lng: (number | null)[] = [];
  for (let index = 0; index < count; index += 1) {
    time.push(index);
    distance.push(index * 3);
    watts.push(index % 200);
    heartrate.push(index === 0 ? 0 : 120 + (index % 30));
    speed.push(index === 0 ? 0 : 3 + (index % 5) * 0.1);
    cadence.push(index % 100);
    altitude.push(100 + index * 0.01);
    fixedAltitude.push(200 + index * 0.02);
    temp.push(20 + (index % 4) * 0.5);
    lat.push(40 + index * 0.00001);
    lng.push(-74 - index * 0.00001);
  }
  return [
    { type: "time", data: time },
    { type: "distance", data: distance },
    { type: "watts", data: watts },
    { type: "heartrate", data: heartrate },
    { type: "velocity_smooth", data: speed },
    { type: "cadence", data: cadence },
    { type: "altitude", data: altitude },
    { type: "fixed_altitude", data: fixedAltitude },
    { type: "temp", data: temp },
    { type: "latlng", data: lat, data2: lng },
    { type: "secret_metric", data: time.map(() => 1) },
    { type: "time", data: [], name: "icu_api_key=secret" },
  ];
}

describe("toPublicActivityStreams", () => {
  it("returns null for non-arrays and empty streams for an empty list", () => {
    expect(toPublicActivityStreams(null)).toBeNull();
    expect(toPublicActivityStreams({ streams: [] })).toBeNull();
    const empty = toPublicActivityStreams([]);
    expect(empty).toEqual({
      originalLength: 0,
      time: [],
      distance: [],
      watts: [],
      heartrate: [],
      speed: [],
      cadence: [],
      altitude: [],
      temp: [],
      latitude: [],
      longitude: [],
    });
  });

  it("downsamples aligned streams to the point cap and keeps endpoints", () => {
    const streams = toPublicActivityStreams(makeStreamSet(5001))!;
    expect(streams.originalLength).toBe(5001);
    expect(streams.time).toHaveLength(MAX_STREAM_POINTS);
    expect(streams.time[0]).toBe(0);
    expect(streams.time[streams.time.length - 1]).toBe(5000);
    expect(streams.distance).toHaveLength(MAX_STREAM_POINTS);
    expect(streams.watts[0]).toBe(0);
    expect(streams.cadence[0]).toBe(0);
    expect(streams.heartrate[0]).toBeNull();
    expect(streams.speed[0]).toBe(0);
    // Corrected altitude is preferred when it has values.
    expect(streams.altitude[0]).toBe(200);
    expect(streams.latitude[0]).toBe(40);
    expect(streams.longitude[0]).toBe(-74);
    expect(Object.keys(streams).sort()).toEqual([
      "altitude",
      "cadence",
      "distance",
      "heartrate",
      "latitude",
      "longitude",
      "originalLength",
      "speed",
      "temp",
      "time",
      "watts",
    ]);
    expect(JSON.stringify(streams)).not.toContain("secret");
  });

  it("drops null and non-increasing time samples while keeping rows aligned", () => {
    const streams = toPublicActivityStreams([
      {
        type: "time",
        data: [0, null, 1, 1, 2, 1.5, 3],
      },
      {
        type: "distance",
        data: [0, 99, 10, 20, 30, 40, 50],
      },
    ])!;
    expect(streams.originalLength).toBe(4);
    expect(streams.time).toEqual([0, 1, 2, 3]);
    expect(streams.distance).toEqual([0, 10, 30, 50]);
    expect(streams.watts).toEqual([null, null, null, null]);
    expect(streams.heartrate).toEqual([null, null, null, null]);
  });

  it("accepts lat/lng pairs and rejects out-of-range coordinates", () => {
    const streams = toPublicActivityStreams([
      { type: "time", data: [0, 1, 2, 3] },
      {
        type: "latlng",
        data: [
          [40, -74],
          [41, -75],
          [999, -74],
          [42, 200],
        ],
      },
    ])!;
    expect(streams.latitude).toEqual([40, 41, null, null]);
    expect(streams.longitude).toEqual([-74, -75, null, null]);
  });

  it("returns empty streams when no usable time stream exists", () => {
    const streams = toPublicActivityStreams([
      { type: "watts", data: [1, 2, 3] },
      { type: "time", data: [] },
    ]);
    expect(streams?.originalLength).toBe(0);
    expect(streams?.time).toEqual([]);
  });

  it("keeps zero heart rate as a gap", () => {
    const streams = toPublicActivityStreams([
      { type: "time", data: [0, 1, 2] },
      { type: "heartrate", data: [0, 140, -5] },
    ])!;
    expect(streams.heartrate).toEqual([null, 140, null]);
  });
});

const INTERVAL_KEYS = [
  "id",
  "type",
  "label",
  "startIndex",
  "endIndex",
  "startTimeSeconds",
  "endTimeSeconds",
  "movingTimeSeconds",
  "elapsedTimeSeconds",
  "distanceMeters",
  "averageSpeedMps",
  "averageWatts",
  "weightedAverageWatts",
  "averageHeartRate",
  "maxHeartRate",
  "averageCadence",
].sort();

describe("toPublicIntervals", () => {
  const raw = {
    id: "i999",
    analyzed: "2026-12-18T09:00:00",
    icu_intervals: [
      {
        id: 12,
        type: "work",
        label: "  Threshold  ",
        start_index: 1582.9,
        end_index: 2301,
        start_time: 1582,
        end_time: 2301,
        moving_time: 719,
        elapsed_time: 725,
        distance: 3872.1,
        average_speed: 5.38,
        average_watts: 327,
        weighted_average_watts: 331,
        average_heartrate: 173,
        max_heartrate: 185,
        average_cadence: 72,
        icu_api_key: "interval-secret",
        _note: "private note",
      },
      { start_index: null, moving_time: 60 },
      { label: "empty" },
      null,
    ],
  };

  it("returns only allowlisted interval fields", () => {
    const intervals = toPublicIntervals(raw);
    expect(intervals).toHaveLength(2);
    expect(Object.keys(intervals![0]!).sort()).toEqual(INTERVAL_KEYS);
    expect(intervals![0]).toEqual({
      id: "12",
      type: "WORK",
      label: "Threshold",
      startIndex: 1582,
      endIndex: 2301,
      startTimeSeconds: 1582,
      endTimeSeconds: 2301,
      movingTimeSeconds: 719,
      elapsedTimeSeconds: 725,
      distanceMeters: 3872.1,
      averageSpeedMps: 5.38,
      averageWatts: 327,
      weightedAverageWatts: 331,
      averageHeartRate: 173,
      maxHeartRate: 185,
      averageCadence: 72,
    });
    expect(intervals![1]).toMatchObject({
      id: null,
      type: null,
      movingTimeSeconds: 60,
      startIndex: null,
    });
    const serialized = JSON.stringify(intervals);
    expect(serialized).not.toContain("interval-secret");
    expect(serialized).not.toContain("private note");
    expect(serialized).not.toContain("i999");
  });

  it("returns an empty list when intervals are absent and null for bad payloads", () => {
    expect(toPublicIntervals({ id: "x" })).toEqual([]);
    expect(toPublicIntervals({ icu_intervals: null })).toEqual([]);
    expect(toPublicIntervals({ icu_intervals: "nope" })).toBeNull();
    expect(toPublicIntervals(null)).toBeNull();
    expect(toPublicIntervals([])).toBeNull();
  });
});
