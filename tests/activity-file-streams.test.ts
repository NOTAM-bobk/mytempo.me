import { describe, expect, it } from "vitest";
import {
  buildDailyFitnessSeries,
  computeDailyFitness,
  extendDailyFitnessRows,
} from "@/lib/activity-files/fitness";
import { ActivityFileParseError } from "@/lib/activity-files/normalize";
import {
  decodeStreamsBlob,
  encodeStreamsBlob,
  sanitizeStreamsPayload,
  toChartStreams,
} from "@/lib/activity-files/streams";
import {
  ACTIVITY_FILE_STREAMS_VERSION,
  type ActivityFileStreamsPayload,
} from "@/lib/activity-files/types";
import {
  cleanActivityFileTitle,
  isValidActivityFileId,
  sanitizeActivityFileName,
  validateActivityFileLibraryFile,
} from "@/lib/activity-files/upload-rules";
import { dateKeyToUtcMs } from "@/lib/date-keys";

function makePayload(count: number): ActivityFileStreamsPayload {
  const streams = {
    time: [] as number[],
    distance: [] as (number | null)[],
    heartrate: [] as (number | null)[],
    watts: [] as (number | null)[],
    speed: [] as (number | null)[],
    cadence: [] as (number | null)[],
    altitude: [] as (number | null)[],
    temp: [] as (number | null)[],
    latitude: [] as (number | null)[],
    longitude: [] as (number | null)[],
  };
  for (let index = 0; index < count; index += 1) {
    streams.time.push(index);
    streams.distance.push(index * 3.2);
    streams.heartrate.push(140 + (index % 20));
    streams.watts.push(200 + (index % 50));
    streams.speed.push(3.2);
    streams.cadence.push(88);
    streams.altitude.push(1600 + Math.sin(index / 50) * 20);
    streams.temp.push(12);
    streams.latitude.push(40.5 + index * 0.00001);
    streams.longitude.push(-105.25 - index * 0.00001);
  }
  return {
    version: ACTIVITY_FILE_STREAMS_VERSION,
    originalLength: count,
    streams,
  };
}

describe("compressed stream blobs", () => {
  it("round-trips arrays through one gzip blob", async () => {
    const payload = makePayload(3_600);
    const blob = await encodeStreamsBlob(payload);

    expect(blob.byteLength).toBeGreaterThan(20);
    expect(blob[0]).toBe(0x1f);
    expect(blob[1]).toBe(0x8b);
    // Compression should beat the raw JSON by a wide margin for 1 Hz data.
    const rawJson = new TextEncoder().encode(JSON.stringify(payload));
    expect(blob.byteLength).toBeLessThan(rawJson.byteLength / 2);

    const decoded = await decodeStreamsBlob(blob);
    expect(decoded).toEqual(payload);
  });

  it("rejects damaged or malformed blobs", async () => {
    await expect(
      decodeStreamsBlob(new Uint8Array([1, 2, 3, 4])),
    ).rejects.toMatchObject({ code: "invalid_streams" });

    const wrongVersion = await encodeStreamsBlob({
      ...makePayload(3),
      version: 99,
    } as unknown as ActivityFileStreamsPayload);
    await expect(decodeStreamsBlob(wrongVersion)).rejects.toBeInstanceOf(
      ActivityFileParseError,
    );
  });

  it("builds fresh index-aligned arrays and drops bad values", () => {
    const payload = makePayload(4);
    const tampered = {
      ...payload,
      streams: {
        ...payload.streams,
        time: [0, 1, "bad", 3],
        watts: [100, 200],
      },
    };
    expect(sanitizeStreamsPayload(tampered)).toBeNull();

    const short = sanitizeStreamsPayload({
      ...payload,
      streams: {
        ...payload.streams,
        watts: [100, Number.NaN, 300, 400, 999],
      },
    });
    expect(short?.streams.watts).toEqual([100, null, 300, 400]);
    expect(short?.streams.watts).toHaveLength(4);
  });

  it("thins long streams for charts and keeps the first and last samples", () => {
    const payload = makePayload(5_000);
    const chart = toChartStreams(payload, 100);

    const length = chart.time.length;
    expect(length).toBeLessThanOrEqual(100);
    expect(length).toBeGreaterThan(50);
    expect(chart.originalLength).toBe(5_000);
    expect(chart.time[0]).toBe(0);
    expect(chart.time[length - 1]).toBe(4_999);
    expect(chart.watts).toHaveLength(length);
    expect(chart.latitude).toHaveLength(length);
    for (let index = 1; index < length; index += 1) {
      expect(chart.time[index]).toBeGreaterThan(chart.time[index - 1]!);
    }

    // The default cap holds exactly even when the stride divides evenly.
    const capped = toChartStreams(makePayload(4_800));
    expect(capped.time.length).toBeLessThanOrEqual(2_400);
    expect(capped.time[0]).toBe(0);
    expect(capped.time[capped.time.length - 1]).toBe(4_799);
    expect(capped.watts).toHaveLength(capped.time.length);

    const small = toChartStreams(makePayload(10), 100);
    expect(small.time).toHaveLength(10);
    expect(small.originalLength).toBe(10);
  });
});

describe("daily fitness scores", () => {
  it("follows 42-day fitness and 7-day fatigue averages", () => {
    const rows = computeDailyFitness(
      [
        { day: "2026-12-01", load: 100 },
        { day: "2026-12-01", load: 50 },
      ],
      "2026-12-03",
    );
    expect(rows.map((row) => row.day)).toEqual([
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
    ]);
    expect(rows[0]!.trainingLoad).toBe(150);
    expect(rows[0]!.fitness).toBeCloseTo(3.5, 1);
    expect(rows[0]!.fatigue).toBeCloseTo(20, 0);
    // Form is rounded from the unrounded fitness minus fatigue (3.53 - 19.97).
    expect(rows[0]!.form).toBeCloseTo(-16.4, 1);
    expect(rows[0]!.form).toBeLessThan(0);
    // Rest days decay toward zero without going negative.
    expect(rows[1]!.fitness).toBeLessThan(rows[0]!.fitness);
    expect(rows[1]!.fatigue).toBeLessThan(rows[0]!.fatigue);
    expect(rows[2]!.trainingLoad).toBe(0);
    expect(rows[2]!.fitness).toBeGreaterThan(0);
  });

  it("returns no rows without any load and ignores bad input", () => {
    expect(computeDailyFitness([], "2026-12-03")).toEqual([]);
    expect(
      computeDailyFitness(
        [
          { day: "bad", load: 50 },
          { day: "2026-12-01", load: 0 },
          { day: "2026-12-01", load: Number.NaN },
        ],
        "2026-12-03",
      ),
    ).toEqual([]);
  });

  it("extends stored rows to today with decaying scores", () => {
    const rows = computeDailyFitness(
      [{ day: "2026-12-01", load: 100 }],
      "2026-12-03",
    );
    const extended = extendDailyFitnessRows(rows, "2026-12-05");
    expect(extended).toHaveLength(5);
    expect(extended.slice(0, 3)).toEqual(rows);
    const restDay = extended[4]!;
    expect(restDay).toMatchObject({ day: "2026-12-05", trainingLoad: 0 });
    expect(restDay.fitness).toBeLessThan(extended[2]!.fitness);
    expect(restDay.fatigue).toBeLessThan(extended[2]!.fatigue);
    expect(restDay.form).toBeCloseTo(restDay.fitness - restDay.fatigue, 0);
    // Earlier or equal today keys leave rows unchanged.
    expect(extendDailyFitnessRows(rows, "2026-12-03")).toEqual(rows);
    expect(extendDailyFitnessRows(rows, "2026-12-01")).toEqual(rows);
    expect(extendDailyFitnessRows([], "2026-12-05")).toEqual([]);
  });

  it("builds chart points with date keys and a latest summary", () => {
    const rows = computeDailyFitness(
      [{ day: "2026-12-01", load: 80 }],
      "2026-12-02",
    );
    const series = buildDailyFitnessSeries(rows);
    expect(series.points).toHaveLength(2);
    expect(series.points[0]).toEqual({
      date: "2026-12-01",
      timeMs: dateKeyToUtcMs("2026-12-01"),
      ctl: rows[0]!.fitness,
      atl: rows[0]!.fatigue,
      form: rows[0]!.form,
    });
    expect(series.latest).toEqual(rows[1]);
    expect(series.rangeStartMs).toBe(dateKeyToUtcMs("2026-12-01"));
    expect(series.latestMs).toBe(dateKeyToUtcMs("2026-12-02"));
  });
});

describe("upload rules", () => {
  it("accepts FIT, GPX, and TCX files up to 15 MB, plain or gzipped", () => {
    expect(validateActivityFileLibraryFile({ name: "ride.fit", size: 100 })).toBeNull();
    expect(validateActivityFileLibraryFile({ name: "run.GPX.GZ", size: 100 })).toBeNull();
    expect(validateActivityFileLibraryFile({ name: "walk.tcx", size: 100 })).toBeNull();
    expect(
      validateActivityFileLibraryFile({ name: "ride.fit.gz", size: 15 * 1024 * 1024 }),
    ).toBeNull();
  });

  it("explains rejected files", () => {
    expect(validateActivityFileLibraryFile(null)).toBe(
      "Choose a FIT, GPX, or TCX file to upload.",
    );
    expect(validateActivityFileLibraryFile({ name: "bundle.zip", size: 10 })).toContain(
      "Unzip the ZIP file first",
    );
    expect(validateActivityFileLibraryFile({ name: "notes.txt", size: 10 })).toBe(
      "Use a FIT, GPX, or TCX file, optionally compressed with .gz.",
    );
    expect(validateActivityFileLibraryFile({ name: "ride.fit", size: 0 })).toBe(
      "The file is empty.",
    );
    expect(
      validateActivityFileLibraryFile({ name: "ride.fit", size: 15 * 1024 * 1024 + 1 }),
    ).toBe("The file is too large. Use a file up to 15 MB.");
  });

  it("cleans titles and original file names", () => {
    expect(cleanActivityFileTitle("  Morning   ride ")).toEqual({
      ok: true,
      value: "Morning ride",
    });
    expect(cleanActivityFileTitle("   ")).toEqual({ ok: true, value: null });
    expect(cleanActivityFileTitle(null)).toEqual({ ok: true, value: null });
    const tooLong = cleanActivityFileTitle("a".repeat(161));
    expect(tooLong.ok).toBe(false);

    expect(sanitizeActivityFileName("C:\\Users\\sam\\ride.fit")).toBe("ride.fit");
    expect(sanitizeActivityFileName("../../etc/passwd")).toBe("passwd");
    expect(sanitizeActivityFileName("bad\u0000name.gpx")).toBe("badname.gpx");
    const long = sanitizeActivityFileName(`${"x".repeat(200)}.fit.gz`);
    expect(long.length).toBeLessThanOrEqual(120);
    expect(long.endsWith(".fit.gz")).toBe(true);
  });

  it("accepts only UUID file ids", () => {
    expect(isValidActivityFileId("11111111-1111-4111-8111-111111111111")).toBe(true);
    expect(isValidActivityFileId("not-a-uuid")).toBe(false);
    expect(isValidActivityFileId("../../etc/passwd")).toBe(false);
    expect(isValidActivityFileId("11111111-1111-4111-8111-111111111111/extra")).toBe(false);
  });
});
