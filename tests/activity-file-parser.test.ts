import { describe, expect, it } from "vitest";
import { Encoder, Profile } from "@garmin/fitsdk";
import {
  ActivityFileParseError,
  EMPTY_RAW_TOTALS,
  defaultActivityTitle,
  estimateTrainingLoad,
  haversineMeters,
  normalizeActivity,
  normalizeActivitySport,
  type RawActivity,
} from "@/lib/activity-files/normalize";
import { parseActivityFile } from "@/lib/activity-files/parse";
import { gzipBytes } from "@/lib/activity-files/streams";

const encoder = new TextEncoder();

function degToSemicircles(degrees: number): number {
  return Math.round((degrees * 2 ** 31) / 180);
}

type FitRecordInput = {
  time: Date;
  lat?: number;
  lon?: number;
  heartRate?: number;
  power?: number;
  speed?: number;
  distance?: number;
  altitude?: number;
  cadence?: number;
  temperature?: number;
};

type FitMesg = Parameters<Encoder["writeMesg"]>[0];

function writeMesg(fit: Encoder, mesg: Record<string, unknown>): void {
  fit.writeMesg(mesg as unknown as FitMesg);
}

function buildFit(options: {
  start: Date;
  records: FitRecordInput[];
  session?: Record<string, unknown>;
  workoutName?: string;
}): Uint8Array {
  const fit = new Encoder();
  writeMesg(fit, {
    mesgNum: Profile.MesgNum.FILE_ID,
    type: "activity",
    manufacturer: "garmin",
    product: 1,
    timeCreated: options.start,
  });
  if (options.workoutName) {
    writeMesg(fit, {
      mesgNum: Profile.MesgNum.WORKOUT,
      wktName: options.workoutName,
    });
  }
  for (const record of options.records) {
    writeMesg(fit, {
      mesgNum: Profile.MesgNum.RECORD,
      timestamp: record.time,
      ...(record.lat !== undefined
        ? { positionLat: degToSemicircles(record.lat) }
        : {}),
      ...(record.lon !== undefined
        ? { positionLong: degToSemicircles(record.lon) }
        : {}),
      ...(record.heartRate !== undefined ? { heartRate: record.heartRate } : {}),
      ...(record.power !== undefined ? { power: record.power } : {}),
      ...(record.speed !== undefined ? { speed: record.speed } : {}),
      ...(record.distance !== undefined ? { distance: record.distance } : {}),
      ...(record.altitude !== undefined ? { altitude: record.altitude } : {}),
      ...(record.cadence !== undefined ? { cadence: record.cadence } : {}),
      ...(record.temperature !== undefined
        ? { temperature: record.temperature }
        : {}),
    });
  }
  if (options.session) {
    writeMesg(fit, {
      mesgNum: Profile.MesgNum.SESSION,
      ...options.session,
    });
  }
  writeMesg(fit, {
    mesgNum: Profile.MesgNum.ACTIVITY,
    timestamp: options.records[options.records.length - 1]?.time ?? options.start,
    totalTimerTime: 9,
    numSessions: 1,
  });
  return fit.close();
}

async function expectParseError(
  promise: Promise<unknown>,
  code: string,
): Promise<ActivityFileParseError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(ActivityFileParseError);
    const parseError = error as ActivityFileParseError;
    expect(parseError.code).toBe(code);
    expect(parseError.message.length).toBeGreaterThan(10);
    return parseError;
  }
  throw new Error(`Expected parse error ${code}, but parsing succeeded.`);
}

describe("FIT parsing with Garmin's FIT SDK", () => {
  it("extracts summary, arrays, sport, title, and device load", async () => {
    const start = new Date("2026-12-20T07:00:01Z");
    const records: FitRecordInput[] = Array.from({ length: 10 }, (_, index) => ({
      time: new Date(start.getTime() + index * 1_000),
      lat: 40.5 + index * 0.0001,
      lon: -105.25 - index * 0.0001,
      heartRate: 140 + index,
      power: 200 + index * 10,
      speed: 8 + index * 0.1,
      distance: 8.05 * (index + 1),
      altitude: 1600 + index,
      cadence: 85 + (index % 2),
      temperature: 12,
    }));
    const bytes = buildFit({
      start,
      records,
      workoutName: "Sweet Spot 3x12",
      session: {
        timestamp: records[records.length - 1]!.time,
        startTime: start,
        sport: "cycling",
        subSport: "virtualActivity",
        totalElapsedTime: 9,
        totalTimerTime: 9,
        totalDistance: 80.5,
        totalCalories: 180,
        totalAscent: 12,
        trainingStressScore: 55.5,
      },
    });

    const parsed = await parseActivityFile({
      bytes,
      fileName: "sweet-spot.fit",
    });

    expect(parsed.format).toBe("fit");
    expect(parsed.compressed).toBe(false);
    expect(parsed.title).toBe("Sweet Spot 3x12");
    expect(parsed.sport).toBe("VirtualRide");
    expect(parsed.startedAt).toBe("2026-12-20T07:00:01.000Z");
    expect(parsed.durationSeconds).toBe(9);
    expect(parsed.movingTimeSeconds).toBe(9);
    expect(parsed.distanceMeters).toBe(80.5);
    expect(parsed.averageHeartRate).toBe(144.5);
    expect(parsed.maxHeartRate).toBe(149);
    expect(parsed.averagePowerWatts).toBe(245);
    expect(parsed.maxPowerWatts).toBe(290);
    expect(parsed.averageSpeedMps).toBeCloseTo(80.5 / 9, 2);
    expect(parsed.elevationGainMeters).toBe(12);
    expect(parsed.calories).toBe(180);
    expect(parsed.trainingLoad).toBe(55.5);
    expect(parsed.trainingLoadSource).toBe("device");
    expect(parsed.sampleCount).toBe(10);
    expect(parsed.streams.time).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(parsed.streams.heartrate[0]).toBe(140);
    expect(parsed.streams.heartrate[9]).toBe(149);
    expect(parsed.streams.watts[9]).toBe(290);
    expect(parsed.streams.cadence[1]).toBe(86);
    expect(parsed.streams.altitude[0]).toBe(1600);
    expect(parsed.streams.temp[0]).toBe(12);
    expect(parsed.streams.distance[9]).toBe(80.5);
    expect(parsed.streams.latitude[0]).toBeCloseTo(40.5, 5);
    expect(parsed.streams.longitude[0]).toBeCloseTo(-105.25, 5);
    expect(parsed.streams.latitude[9]).toBeCloseTo(40.5009, 5);
  });

  it("reads gzip-compressed FIT files and estimates load from heart rate", async () => {
    const start = new Date("2026-12-20T06:30:00Z");
    const records: FitRecordInput[] = Array.from({ length: 11 }, (_, index) => ({
      time: new Date(start.getTime() + index * 1_000),
      heartRate: 150,
      speed: 3,
      distance: (index + 1) * 3,
    }));
    const bytes = buildFit({
      start,
      records,
      session: {
        startTime: start,
        sport: "running",
        totalElapsedTime: 10,
        totalTimerTime: 10,
        totalDistance: 33,
      },
    });
    const gz = await gzipBytes(bytes);

    const parsed = await parseActivityFile({ bytes: gz, fileName: "run.fit.gz" });

    expect(parsed.compressed).toBe(true);
    expect(parsed.title).toBe("Morning Run");
    expect(parsed.sport).toBe("Run");
    expect(parsed.averageHeartRate).toBe(150);
    expect(parsed.maxHeartRate).toBe(150);
    expect(parsed.averagePowerWatts).toBeNull();
    expect(parsed.trainingLoadSource).toBe("heart_rate");
    // 10 s at 150/160 of threshold: (10 / 3600) * (150 / 160)^2 * 100.
    expect(parsed.trainingLoad).toBeCloseTo(0.2, 1);
    expect(parsed.calories).toBeNull();
  });

  it("rejects files that are not FIT activity recordings", async () => {
    const notFit = encoder.encode("this is not a fit file at all");
    await expectParseError(
      parseActivityFile({ bytes: notFit, fileName: "broken.fit" }),
      "invalid_file",
    );

    const emptyActivity = buildFit({
      start: new Date("2026-12-20T07:00:00Z"),
      records: [],
    });
    await expectParseError(
      parseActivityFile({ bytes: emptyActivity, fileName: "empty.fit" }),
      "too_few_points",
    );
  });
});

function buildGpx(options: { withTime?: boolean; points?: number } = {}): string {
  const withTime = options.withTime ?? true;
  const points = options.points ?? 6;
  const rows = Array.from({ length: points }, (_, index) => {
    const lat = (40 + index * 0.0001).toFixed(4);
    const lon = (-105 - index * 0.0001).toFixed(4);
    const time = withTime
      ? `<time>2026-12-20T07:00:0${index}Z</time>`
      : "";
    return `<trkpt lat="${lat}" lon="${lon}"><ele>${1600 + index}</ele>${time}<extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>${140 + index * 2}</gpxtpx:hr><gpxtpx:cad>88</gpxtpx:cad><gpxtpx:atemp>12</gpxtpx:atemp></gpxtpx:TrackPointExtension><power>${250 + index * 5}</power></extensions></trkpt>`;
  }).join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="unit-test" xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1">
  <metadata><name>Foothills &amp; tempo</name></metadata>
  <trk><name>Foothills tempo</name><type>running</type><trkseg>${rows}</trkseg></trk>
</gpx>`;
}

describe("GPX parsing", () => {
  it("builds distance and speed from GPS and reads extensions", async () => {
    const parsed = await parseActivityFile({
      bytes: encoder.encode(buildGpx()),
      fileName: "foothills.gpx",
    });

    expect(parsed.format).toBe("gpx");
    expect(parsed.title).toBe("Foothills & tempo");
    expect(parsed.sport).toBe("Run");
    expect(parsed.startedAt).toBe("2026-12-20T07:00:00.000Z");
    expect(parsed.durationSeconds).toBe(5);
    expect(parsed.movingTimeSeconds).toBe(5);
    expect(parsed.averageHeartRate).toBe(145);
    expect(parsed.maxHeartRate).toBe(150);
    expect(parsed.averagePowerWatts).toBe(262.5);
    expect(parsed.maxPowerWatts).toBe(275);
    expect(parsed.elevationGainMeters).toBe(5);
    // Each second moves about 11.1 m north and 8.5 m east (about 14 m).
    expect(parsed.averageSpeedMps).toBeGreaterThan(13);
    expect(parsed.averageSpeedMps).toBeLessThan(15);
    expect(parsed.streams.distance[0]).toBe(0);
    expect(parsed.streams.distance[5]).toBeGreaterThan(60);
    expect(parsed.streams.speed[1]).toBeGreaterThan(13);
    expect(parsed.streams.altitude[5]).toBe(1605);
    expect(parsed.streams.temp[0]).toBe(12);
    expect(parsed.streams.cadence[0]).toBe(88);
    expect(parsed.streams.latitude[0]).toBe(40);
    expect(parsed.streams.longitude[5]).toBeCloseTo(-105.0005, 5);
    expect(parsed.trainingLoadSource).toBe("heart_rate");
  });

  it("accepts gzipped GPX and falls back to a time-of-day title", async () => {
    const gpx = `<?xml version="1.0"?><gpx version="1.1"><trk><trkseg>
      <trkpt lat="40.0" lon="-105.0"><time>2026-12-20T18:00:00Z</time></trkpt>
      <trkpt lat="40.0002" lon="-105.0"><time>2026-12-20T18:00:10Z</time></trkpt>
    </trkseg></trk></gpx>`;
    const gz = await gzipBytes(encoder.encode(gpx));
    const parsed = await parseActivityFile({ bytes: gz, fileName: "evening.gpx.gz" });
    expect(parsed.compressed).toBe(true);
    expect(parsed.title).toBe("Evening Workout");
    expect(parsed.sport).toBe("Other");
    expect(parsed.durationSeconds).toBe(10);
    expect(parsed.distanceMeters).toBeGreaterThan(20);
    expect(parsed.trainingLoad).toBeNull();
    expect(parsed.streams.heartrate.every((value) => value === null)).toBe(true);
  });

  it("rejects GPX files without timestamps or points", async () => {
    await expectParseError(
      parseActivityFile({
        bytes: encoder.encode(buildGpx({ withTime: false })),
        fileName: "no-time.gpx",
      }),
      "no_time",
    );
    await expectParseError(
      parseActivityFile({
        bytes: encoder.encode(buildGpx({ points: 1 })),
        fileName: "one-point.gpx",
      }),
      "too_few_points",
    );
  });
});

function buildTcx(): string {
  const points = Array.from({ length: 4 }, (_, index) => {
    const second = index + 1;
    return `<Trackpoint>
      <Time>2026-12-21T06:00:0${second}Z</Time>
      <Position><LatitudeDegrees>${(40.5 + index * 0.0001).toFixed(4)}</LatitudeDegrees><LongitudeDegrees>${(-105.25 - index * 0.0001).toFixed(4)}</LongitudeDegrees></Position>
      <AltitudeMeters>${1600 + index}</AltitudeMeters>
      <DistanceMeters>${10 * second}</DistanceMeters>
      <HeartRateBpm><Value>${128 + index * 2}</Value></HeartRateBpm>
      <Cadence>85</Cadence>
      <Extensions><TPX xmlns="http://www.garmin.com/xmlschemas/ActivityExtension/v2"><Speed>${10 + index}</Speed><Watts>${200 + index * 20}</Watts></TPX></Extensions>
    </Trackpoint>`;
  }).join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2">
  <Activities>
    <Activity Sport="Biking">
      <Id>2026-12-21T06:00:00Z</Id>
      <Lap StartTime="2026-12-21T06:00:00Z">
        <TotalTimeSeconds>4</TotalTimeSeconds>
        <DistanceMeters>40</DistanceMeters>
        <Calories>2</Calories>
        <AverageHeartRateBpm><Value>130</Value></AverageHeartRateBpm>
        <MaximumHeartRateBpm><Value>138</Value></MaximumHeartRateBpm>
        <Intensity>Active</Intensity>
        <Track>${points}</Track>
      </Lap>
      <Notes>Commute spin</Notes>
    </Activity>
  </Activities>
</TrainingCenterDatabase>`;
}

describe("TCX parsing", () => {
  it("reads laps, trackpoints, heart rate, cadence, speed, and power", async () => {
    const parsed = await parseActivityFile({
      bytes: encoder.encode(buildTcx()),
      fileName: "commute.tcx",
    });

    expect(parsed.format).toBe("tcx");
    expect(parsed.title).toBe("Commute spin");
    expect(parsed.sport).toBe("Ride");
    expect(parsed.startedAt).toBe("2026-12-21T06:00:00.000Z");
    expect(parsed.durationSeconds).toBe(4);
    // The first trackpoint is one second after the lap start, so three
    // one-second intervals have a known speed.
    expect(parsed.movingTimeSeconds).toBe(3);
    expect(parsed.distanceMeters).toBe(40);
    expect(parsed.calories).toBe(2);
    expect(parsed.averageHeartRate).toBe(131);
    expect(parsed.maxHeartRate).toBe(134);
    expect(parsed.averagePowerWatts).toBe(230);
    expect(parsed.maxPowerWatts).toBe(260);
    expect(parsed.elevationGainMeters).toBe(3);
    expect(parsed.streams.time).toEqual([1, 2, 3, 4]);
    expect(parsed.streams.heartrate).toEqual([128, 130, 132, 134]);
    expect(parsed.streams.cadence).toEqual([85, 85, 85, 85]);
    expect(parsed.streams.watts).toEqual([200, 220, 240, 260]);
    expect(parsed.streams.speed).toEqual([10, 11, 12, 13]);
    expect(parsed.streams.distance).toEqual([10, 20, 30, 40]);
    expect(parsed.streams.latitude[3]).toBeCloseTo(40.5003, 5);
  });
});

describe("parseActivityFile input hardening", () => {
  it("rejects malformed XML with many unclosed tags without slow rescans", async () => {
    const openGpxPoints = '<trkpt lat="40" lon="-105">'.repeat(20_000);
    const badGpx = `<gpx version="1.1"><trk><trkseg>${openGpxPoints}</trkseg></trk></gpx>`;
    expect(badGpx.length).toBeGreaterThan(400_000);
    const gpxStart = performance.now();
    await expectParseError(
      parseActivityFile({ bytes: encoder.encode(badGpx), fileName: "flood.gpx" }),
      "no_time",
    );
    expect(performance.now() - gpxStart).toBeLessThan(1_500);

    const openTcxPoints = "<Trackpoint>".repeat(20_000);
    const badTcx = `<TrainingCenterDatabase><Activities><Activity Sport="Biking"><Lap StartTime="2026-12-21T06:00:00Z">${openTcxPoints}</Lap></Activity></Activities></TrainingCenterDatabase>`;
    const tcxStart = performance.now();
    await expectParseError(
      parseActivityFile({ bytes: encoder.encode(badTcx), fileName: "flood.tcx" }),
      "no_time",
    );
    expect(performance.now() - tcxStart).toBeLessThan(1_500);
  });

  it("keeps decimated samples within the 100000-row database limit", () => {
    const count = 200_000;
    const samples = Array.from({ length: count }, (_, index) => ({
      t: index * 1_000,
      lat: null,
      lon: null,
      distance: null,
      hr: 140,
      power: null,
      speed: null,
      cadence: null,
      altitude: null,
      temp: null,
    }));
    const raw: RawActivity = {
      format: "fit",
      compressed: false,
      sport: "running",
      title: null,
      startMs: null,
      localStart: null,
      samples,
      totals: { ...EMPTY_RAW_TOTALS },
    };
    const parsed = normalizeActivity(raw);
    expect(parsed.sampleCount).toBeLessThanOrEqual(100_000);
    expect(parsed.sampleCount).toBeGreaterThanOrEqual(99_999);
    expect(parsed.streams.time).toHaveLength(parsed.sampleCount);
    expect(parsed.streams.time[0]).toBe(0);
    expect(parsed.streams.time[parsed.sampleCount - 1]).toBe(count - 1);
  });
});

describe("parseActivityFile format checks", () => {
  it("explains unsupported, zipped, empty, and corrupt uploads", async () => {
    await expectParseError(
      parseActivityFile({ bytes: encoder.encode("hello"), fileName: "notes.txt" }),
      "unsupported_format",
    );
    await expectParseError(
      parseActivityFile({
        bytes: encoder.encode("PK\u0003\u0004 zip"),
        fileName: "bundle.zip",
      }),
      "unsupported_format",
    );
    await expectParseError(
      parseActivityFile({ bytes: new Uint8Array(), fileName: "ride.fit" }),
      "empty_file",
    );
    await expectParseError(
      parseActivityFile({
        bytes: new Uint8Array([0x1f, 0x8b, 0x08, 0x00, 0x01, 0x02]),
        fileName: "broken.fit.gz",
      }),
      "invalid_gzip",
    );
    await expectParseError(
      parseActivityFile({
        bytes: encoder.encode("plain text"),
        fileName: "fake.gpx.gz",
      }),
      "invalid_gzip",
    );
  });
});

describe("normalization helpers", () => {
  it("maps device sport names into app activity types", () => {
    expect(normalizeActivitySport("running")).toBe("Run");
    expect(normalizeActivitySport("cycling virtualActivity")).toBe("VirtualRide");
    expect(normalizeActivitySport("cycling")).toBe("Ride");
    expect(normalizeActivitySport("Biking")).toBe("Ride");
    expect(normalizeActivitySport("trail running")).toBe("TrailRun");
    expect(normalizeActivitySport("swimming")).toBe("Swim");
    expect(normalizeActivitySport("hiking")).toBe("Hike");
    expect(normalizeActivitySport("walking")).toBe("Walk");
    expect(normalizeActivitySport("training strengthTraining")).toBe(
      "WeightTraining",
    );
    expect(normalizeActivitySport(null)).toBe("Other");
  });

  it("estimates training load from heart rate or power only", () => {
    expect(
      estimateTrainingLoad({
        durationSeconds: 3_600,
        averageHeartRate: 160,
        averagePowerWatts: null,
      }),
    ).toEqual({ load: 100, source: "heart_rate" });
    expect(
      estimateTrainingLoad({
        durationSeconds: 3_600,
        averageHeartRate: 55,
        averagePowerWatts: 250,
      }),
    ).toEqual({ load: 100, source: "power" });
    expect(
      estimateTrainingLoad({
        durationSeconds: 3_600,
        averageHeartRate: null,
        averagePowerWatts: null,
      }),
    ).toBeNull();
    expect(
      estimateTrainingLoad({
        durationSeconds: 0,
        averageHeartRate: 160,
        averagePowerWatts: 250,
      }),
    ).toBeNull();
  });

  it("builds time-of-day titles", () => {
    expect(defaultActivityTitle("2026-12-20T06:15:00", "Run")).toBe(
      "Morning Run",
    );
    expect(defaultActivityTitle("2026-12-20T13:00:00", "Ride")).toBe(
      "Afternoon Ride",
    );
    expect(defaultActivityTitle("2026-12-20T19:00:00", "WeightTraining")).toBe(
      "Evening Strength",
    );
    expect(defaultActivityTitle("2026-12-20T23:00:00", "Other")).toBe(
      "Night Workout",
    );
  });

  it("excludes stopped time from moving time and speed averages", () => {
    const raw: RawActivity = {
      format: "gpx",
      compressed: false,
      sport: "cycling",
      title: null,
      startMs: null,
      localStart: null,
      samples: [
        { t: 0, lat: null, lon: null, distance: 0, hr: null, power: null, speed: null, cadence: null, altitude: null, temp: null },
        { t: 10_000, lat: null, lon: null, distance: 30, hr: null, power: null, speed: null, cadence: null, altitude: null, temp: null },
        { t: 20_000, lat: null, lon: null, distance: 30, hr: null, power: null, speed: null, cadence: null, altitude: null, temp: null },
        { t: 30_000, lat: null, lon: null, distance: 60, hr: null, power: null, speed: null, cadence: null, altitude: null, temp: null },
      ],
      totals: { ...EMPTY_RAW_TOTALS },
    };
    const parsed = normalizeActivity(raw);
    expect(parsed.durationSeconds).toBe(30);
    expect(parsed.movingTimeSeconds).toBe(20);
    expect(parsed.distanceMeters).toBe(60);
    expect(parsed.averageSpeedMps).toBe(3);
    expect(parsed.streams.speed).toEqual([null, 3, 0, 3]);
    expect(parsed.streams.time).toEqual([0, 10, 20, 30]);
  });

  it("computes great-circle distance", () => {
    // One degree of latitude is about 111.2 km.
    const distance = haversineMeters(40, -105, 41, -105);
    expect(distance).toBeGreaterThan(111_000);
    expect(distance).toBeLessThan(111_400);
  });
});
