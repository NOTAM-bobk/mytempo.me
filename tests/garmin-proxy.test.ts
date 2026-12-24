import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  buildGarminProxyPayload,
  clearGarminCurveCache,
  garminTypeToIntervals,
  toGarminActivitySummary,
} from "@/lib/garmin/proxy";
import {
  GARMIN_TOKEN_PATH,
  clearGarminTokenCache,
  resetGarminRequestPacer,
} from "@/lib/garmin/server";
import type { ProxyTarget } from "@/lib/intervals/proxy-policy";
import { GET as intervalsGet } from "@/app/api/intervals/[...path]/route";
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  sessionCredentials,
} from "@/lib/session";

const KEY = "garmin-key-1234567890";

function makeJwt(expSeconds: number): string {
  const header = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString(
    "base64url",
  );
  const payload = Buffer.from(JSON.stringify({ exp: expSeconds })).toString(
    "base64url",
  );
  return `${header}.${payload}.signature`;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function installGarminFetch() {
  const token = makeJwt(Math.floor(Date.now() / 1_000) + 86_400);
  const requests: string[] = [];
  const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url,
    );
    requests.push(url.pathname + url.search);
    if (url.pathname === GARMIN_TOKEN_PATH) return new Response(token);
    if (url.pathname === "/activitylist-service/activities/search/activities") {
      return json([
        {
          activityId: 101,
          activityName: "Morning Run",
          activityType: { typeKey: "running" },
          startTimeLocal: "2026-12-18 07:12:00",
          startTimeGMT: "2026-12-18 06:12:00",
          distance: 10000,
          duration: 2980.4,
          movingDuration: 2960,
          elevationGain: 85,
          averageSpeed: 3.37,
          averageHR: 148,
          avgPower: 265,
          activityTrainingLoad: 92,
        },
      ]);
    }
    if (url.pathname === "/activity-service/activity/101") {
      return json({
        activityId: 101,
        activityName: "Morning Run",
        activityTypeDTO: { typeKey: "running" },
        metadataDTO: {
          deviceMetaDataDTO: { productName: "Forerunner 965" },
        },
        summaryDTO: {
          startTimeLocal: "2026-12-18 07:12:00",
          startTimeGMT: "2026-12-18 06:12:00",
          distance: 10000,
          duration: 2980.4,
          movingDuration: 2960,
          elapsedDuration: 3000,
          elevationGain: 85,
          elevationLoss: 90,
          averageSpeed: 3.37,
          maxSpeed: 4.8,
          averageHR: 148,
          maxHR: 172,
          averagePower: 265,
          normalizedPower: 280,
          maxPower: 420,
          averageRunCadence: 176,
          calories: 640,
          averageTemperature: 12,
          activityTrainingLoad: 92,
        },
      });
    }
    if (url.pathname === "/activity-service/activity/101/details") {
      return json({
        metricDescriptors: [
          { metricsIndex: 0, key: "sumDuration" },
          { metricsIndex: 1, key: "sumDistance" },
          { metricsIndex: 2, key: "directHeartRate" },
          { metricsIndex: 3, key: "directPower" },
          { metricsIndex: 4, key: "directSpeed" },
          { metricsIndex: 5, key: "directRunCadence" },
          { metricsIndex: 6, key: "directElevation" },
          { metricsIndex: 7, key: "directAirTemperature" },
          { metricsIndex: 8, key: "directLatitude" },
          { metricsIndex: 9, key: "directLongitude" },
        ],
        activityDetailMetrics: [
          { metrics: [0, 0, 120, 210, 2.8, 170, 120.5, 11, 52.1, 4.3] },
          { metrics: [1, 3.1, 124, null, 2.9, 172, 121, 12, 52.1005, 4.3005] },
          { metrics: [2.5, 7.5, 130, 260, 3.1, 174, 122, 13, 52.101, 4.301] },
        ],
      });
    }
    if (url.pathname === "/activity-service/activity/101/splits") {
      return json({
        lapDTOs: [
          {
            distance: 1000,
            duration: 300,
            movingDuration: 295,
            elapsedDuration: 300,
            averageSpeed: 3.39,
            averagePower: 250,
            averageHR: 140,
            maxHR: 150,
            averageRunCadence: 174,
          },
          {
            distance: 1000,
            duration: 290,
            movingDuration: 288,
            elapsedDuration: 290,
            averageSpeed: 3.45,
            averagePower: 260,
            averageHR: 146,
            maxHR: 158,
            averageRunCadence: 176,
          },
        ],
      });
    }
    if (url.pathname === "/usersummary-service/v2/dailysummaries") {
      return json({
        data: [
          {
            calendarDate: "2026-12-18",
            movement: { steps: { value: 8123, goal: 10000 } },
            heartRate: { restingValue: 47 },
            stress: { avgLevel: 28 },
            bodyBattery: { endOfDayValue: 64 },
          },
        ],
      });
    }
    if (url.pathname === "/sleep-service/sleep/dailySleepSummariesByDate") {
      return json([
        {
          calendarDate: "2026-12-18",
          sleepTimeSeconds: 27000,
          sleepScores: { overall: { value: 82 } },
        },
      ]);
    }
    if (url.pathname.startsWith("/hrv-service/hrv/daily/")) {
      return json({
        hrvSummaries: [
          {
            calendarDate: "2026-12-18",
            lastNightAvg: 58,
            weeklyAvg: 55,
            status: "BALANCED",
          },
        ],
      });
    }
    return json({ message: "not found" }, 404);
  });
  vi.stubGlobal("fetch", fetchImpl);
  return { requests, fetchImpl };
}

function target(
  resource: ProxyTarget["resource"],
  extra: Partial<ProxyTarget> = {},
): ProxyTarget {
  return {
    resource,
    upstreamPath: `/athlete/garmin/${resource}`,
    ...extra,
  };
}

/**
 * Twelve power rides over three months. The oldest ride has the highest
 * average power, the sixth ride is the longest, and the newest rides are easy.
 */
function installCurveRidesFetch(
  options: {
    streamPower?: (index: number) => number;
    omitAvgPower?: boolean;
    intervalsCurves?: unknown[];
  } = {},
) {
  const token = makeJwt(Math.floor(Date.now() / 1_000) + 86_400);
  const detailRequests: string[] = [];
  const durations = [
    3600, 1800, 1800, 1800, 1800, 14400, 1800, 1800, 1800, 1800, 1800, 1800,
  ];
  const rides = durations.map((duration, index) => {
    const date = new Date(Date.UTC(2025, 0, 1 + index * 7))
      .toISOString()
      .slice(0, 10);
    return {
      activityId: 701 + index,
      activityName: `Ride ${index + 1}`,
      activityType: { typeKey: "road_biking" },
      startTimeLocal: `${date} 08:00:00`,
      startTimeGMT: `${date} 07:00:00`,
      distance: 30000,
      movingDuration: duration,
      ...(options.omitAvgPower ? {} : { avgPower: 360 - index * 10 }),
      activityTrainingLoad: 50,
    };
  });
  const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url,
    );
    if (url.pathname === GARMIN_TOKEN_PATH) return new Response(token);
    if (url.pathname.endsWith("/power-curves.json")) {
      return json({ list: options.intervalsCurves ?? [] });
    }
    if (url.pathname === "/activitylist-service/activities/search/activities") {
      return json(rides);
    }
    const detail = /^\/activity-service\/activity\/(\d+)\/details$/.exec(
      url.pathname,
    );
    if (detail) {
      const id = detail[1]!;
      detailRequests.push(`g${id}`);
      const index = Number(id) - 701;
      const duration = durations[index] ?? 1800;
      const watts = options.streamPower
        ? options.streamPower(index)
        : index === 0
          ? 420
          : 300;
      const activityDetailMetrics: { metrics: number[] }[] = [];
      for (let second = 0; second <= duration; second += 30) {
        activityDetailMetrics.push({ metrics: [second, watts] });
      }
      return json({
        metricDescriptors: [
          { metricsIndex: 0, key: "sumDuration" },
          { metricsIndex: 1, key: "directPower" },
        ],
        activityDetailMetrics,
      });
    }
    return json({ message: "not found" }, 404);
  });
  vi.stubGlobal("fetch", fetchImpl);
  return { detailRequests, fetchImpl };
}

describe("Garmin proxy payloads", () => {
  beforeEach(() => {
    vi.stubEnv("GARMIN_REQUEST_INTERVAL_MS", "0");
    clearGarminTokenCache();
    clearGarminCurveCache();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    clearGarminTokenCache();
    clearGarminCurveCache();
  });

  it("maps Garmin activity types and summaries", () => {
    expect(garminTypeToIntervals("road_biking")).toBe("Ride");
    expect(garminTypeToIntervals("trail_running")).toBe("TrailRun");
    expect(garminTypeToIntervals("lap_swimming")).toBe("Swim");
    const summary = toGarminActivitySummary({
      activityId: 101,
      activityName: "Morning Run",
      activityType: { typeKey: "running" },
      startTimeLocal: "2026-12-18 07:12:00",
      startTimeGMT: "2026-12-18 06:12:00",
      distance: 10000,
      movingDuration: 2960,
      averageHR: 148,
      avgPower: 265,
      activityTrainingLoad: 92,
    });
    expect(summary).toMatchObject({
      id: "g101",
      name: "Morning Run",
      type: "Run",
      startDateLocal: "2026-12-18T07:12:00",
      startDate: "2026-12-18T06:12:00Z",
      distanceMeters: 10000,
      movingTimeSeconds: 2960,
      averageHeartRate: 148,
    });
  });

  it("builds activity streams for charts and maps from Garmin details", async () => {
    installGarminFetch();
    const payload = await buildGarminProxyPayload(
      target("activityStreams"),
      ["activity", "g101", "streams"],
      { apiKey: KEY },
    );
    const streams = payload?.streams as Record<string, unknown>;
    expect(streams.originalLength).toBe(3);
    expect(streams.time).toEqual([0, 1, 3]);
    expect(streams.distance).toEqual([0, 3.1, 7.5]);
    expect(streams.heartrate).toEqual([120, 124, 130]);
    expect(streams.watts).toEqual([210, null, 260]);
    expect(streams.speed).toEqual([2.8, 2.9, 3.1]);
    expect(streams.cadence).toEqual([170, 172, 174]);
    expect(streams.altitude).toEqual([120.5, 121, 122]);
    expect(streams.temp).toEqual([11, 12, 13]);
    expect(streams.latitude).toEqual([52.1, 52.1005, 52.101]);
    expect(streams.longitude).toEqual([4.3, 4.3005, 4.301]);
  });

  it("builds activity detail, splits, and wellness payloads from Garmin", async () => {
    installGarminFetch();
    const detail = await buildGarminProxyPayload(
      target("activityDetail"),
      ["activity", "g101"],
      { apiKey: KEY },
    );
    expect(detail?.activity).toMatchObject({
      id: "g101",
      name: "Morning Run",
      type: "Run",
      deviceName: "Forerunner 965",
      distanceMeters: 10000,
      movingTimeSeconds: 2960,
      averageHeartRate: 148,
      averageWatts: 265,
      weightedAverageWatts: 280,
      trainingLoad: 92,
    });

    const intervals = await buildGarminProxyPayload(
      target("activityIntervals"),
      ["activity", "g101", "intervals"],
      { apiKey: KEY },
    );
    expect(intervals?.intervals).toHaveLength(2);
    expect((intervals?.intervals as Record<string, unknown>[])[1]).toMatchObject(
      {
        label: "Interval 2",
        startTimeSeconds: 300,
        endTimeSeconds: 590,
        distanceMeters: 1000,
        averageHeartRate: 146,
      },
    );

    const wellness = await buildGarminProxyPayload(
      target("wellnessRange", {
        query: { oldest: "2026-12-14", newest: "2026-12-20" },
      }),
      ["athlete", "garmin", "wellness"],
      { apiKey: KEY },
    );
    const days = wellness?.wellness as Record<string, unknown>[];
    const day = days.find((item) => item.date === "2026-12-18");
    expect(day).toMatchObject({
      date: "2026-12-18",
      restingHeartRate: 47,
      hrv: 58,
      sleepSeconds: 27000,
      steps: 8123,
    });
  });

  it("asks Garmin for activities without a future endDate on calendar ranges", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-22T12:00:00Z"));
    resetGarminRequestPacer();
    try {
      const { requests } = installGarminFetch();
      const payload = await buildGarminProxyPayload(
        target("activities", {
          query: { oldest: "2026-11-23", newest: "2027-01-10" },
        }),
        ["athlete", "garmin", "activities"],
        { apiKey: KEY },
      );
      const activities = payload?.activities as { id: string }[];
      expect(activities.map((item) => item.id)).toEqual(["g101"]);
      const search = requests.find((url) =>
        url.startsWith("/activitylist-service/activities/search/activities"),
      );
      expect(search).toBeDefined();
      const query = new URL(search!, "https://example.test").searchParams;
      expect(query.get("startDate")).toBe("2026-11-23");
      expect(query.get("endDate")).toBeNull();

      // A range that ends today keeps endDate, and results outside the asked
      // range are trimmed.
      requests.length = 0;
      const past = await buildGarminProxyPayload(
        target("activities", {
          query: { oldest: "2026-12-01", newest: "2026-12-22" },
        }),
        ["athlete", "garmin", "activities"],
        { apiKey: KEY },
      );
      expect((past?.activities as { id: string }[]).map((item) => item.id)).toEqual([
        "g101",
      ]);
      const pastSearch = requests.find((url) =>
        url.startsWith("/activitylist-service/activities/search/activities"),
      );
      const pastQuery = new URL(pastSearch!, "https://example.test").searchParams;
      expect(pastQuery.get("endDate")).toBe("2026-12-22");

      const empty = await buildGarminProxyPayload(
        target("activities", {
          query: { oldest: "2026-12-19", newest: "2026-12-22" },
        }),
        ["athlete", "garmin", "activities"],
        { apiKey: KEY },
      );
      expect(empty?.activities).toEqual([]);

      // The Calendar request path returns activities for a range into next week.
      const token = await createSessionToken(
        sessionCredentials({
          v: 1,
          sid: "garmin-calendar-1234567890",
          iat: 1_700_000_000,
          exp: 1_900_000_000,
          garminApiKey: KEY,
        }),
      );
      const response = await intervalsGet(
        new NextRequest(
          "http://localhost:3000/api/intervals/athlete/0/activities?oldest=2026-11-23&newest=2027-01-10",
          {
            headers: {
              host: "localhost:3000",
              cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
            },
          },
        ),
        { params: Promise.resolve({ path: ["athlete", "0", "activities"] }) },
      );
      expect(response.status).toBe(200);
      const body = (await response.json()) as { activities: { id: string }[] };
      expect(body.activities.map((item) => item.id)).toEqual(["g101"]);
    } finally {
      vi.useRealTimers();
      resetGarminRequestPacer();
    }
  });

  it("computes power and pace curves from Garmin streams", async () => {
    const token = makeJwt(Math.floor(Date.now() / 1_000) + 86_400);
    const detailsRequests: string[] = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url,
      );
      if (url.pathname === GARMIN_TOKEN_PATH) return new Response(token);
      if (url.pathname === "/activitylist-service/activities/search/activities") {
        return json([
          {
            activityId: 201,
            activityName: "Tempo Ride",
            activityType: { typeKey: "road_biking" },
            startTimeLocal: "2026-12-10 08:00:00",
            startTimeGMT: "2026-12-10 07:00:00",
            distance: 30000,
            movingDuration: 3600,
            avgPower: 250,
            activityTrainingLoad: 60,
          },
          {
            activityId: 301,
            activityName: "Steady Run",
            activityType: { typeKey: "running" },
            startTimeLocal: "2026-12-12 07:00:00",
            startTimeGMT: "2026-12-12 06:00:00",
            distance: 1250,
            movingDuration: 300,
            activityTrainingLoad: 35,
          },
          {
            activityId: 401,
            activityName: "Strength",
            activityType: { typeKey: "strength_training" },
            startTimeLocal: "2026-12-13 18:00:00",
            startTimeGMT: "2026-12-13 17:00:00",
            movingDuration: 1800,
          },
        ]);
      }
      if (url.pathname === "/activity-service/activity/201/details") {
        detailsRequests.push("g201");
        return json({
          metricDescriptors: [
            { metricsIndex: 0, key: "sumDuration" },
            { metricsIndex: 1, key: "directPower" },
          ],
          activityDetailMetrics: [0, 10, 20, 30, 40, 50, 60].map((second) => ({
            metrics: [second, 250],
          })),
        });
      }
      if (url.pathname === "/activity-service/activity/301/details") {
        detailsRequests.push("g301");
        const minutes = [0, 1, 2, 3, 4, 5];
        return json({
          metricDescriptors: [
            { metricsIndex: 0, key: "sumDuration" },
            { metricsIndex: 1, key: "sumDistance" },
            { metricsIndex: 2, key: "directSpeed" },
          ],
          activityDetailMetrics: minutes.map((minute) => ({
            metrics: [minute * 60, minute * 250, 4.16],
          })),
        });
      }
      return json({ message: "not found" }, 404);
    });
    vi.stubGlobal("fetch", fetchImpl);

    const power = await buildGarminProxyPayload(
      target("athleteCurves", {
        curveKind: "power",
        query: {
          type: "Ride",
          curves: "r.2026-12-01.2026-12-20",
        },
      }),
      ["athlete", "0", "curves", "power"],
      { apiKey: KEY },
    );
    const powerCurves = power?.curves as {
      id: string;
      label: string;
      startDateLocal: string | null;
      days: number | null;
      movingTimeSeconds: number | null;
      trainingLoad: number | null;
      points: { x: number; y: number; activityId: string | null }[];
    }[];
    expect(powerCurves).toHaveLength(1);
    expect(powerCurves[0]).toMatchObject({
      id: "r.2026-12-01.2026-12-20",
      label: "2026-12-01 to 2026-12-20",
      startDateLocal: "2026-12-01",
      days: 20,
      movingTimeSeconds: 3600,
      trainingLoad: 60,
    });
    expect(powerCurves[0]?.points.find((point) => point.x === 5)).toEqual({
      x: 5,
      y: 250,
      activityId: "g201",
    });
    expect(powerCurves[0]?.points.find((point) => point.x === 60)).toEqual({
      x: 60,
      y: 250,
      activityId: "g201",
    });

    const pace = await buildGarminProxyPayload(
      target("athleteCurves", {
        curveKind: "pace",
        query: {
          type: "Run",
          curves: "r.2026-12-01.2026-12-20,all",
        },
      }),
      ["athlete", "0", "curves", "pace"],
      { apiKey: KEY },
    );
    const paceCurves = pace?.curves as {
      id: string;
      label: string;
      points: { x: number; y: number; activityId: string | null }[];
    }[];
    expect(paceCurves.map((curve) => curve.id)).toEqual([
      "r.2026-12-01.2026-12-20",
      "all",
    ]);
    const rangeCurve = paceCurves[0]!;
    expect(rangeCurve.label).toBe("2026-12-01 to 2026-12-20");
    expect(rangeCurve.points.find((point) => point.x === 1000)).toEqual({
      x: 1000,
      y: 240,
      activityId: "g301",
    });
    expect(rangeCurve.points.find((point) => point.x === 400)).toEqual({
      x: 400,
      y: 96,
      activityId: "g301",
    });
    expect(paceCurves[1]?.label).toBe("All time");
    // Strength sessions and unrelated streams are never read for curves.
    expect(detailsRequests).not.toContain("g401");
    expect(
      fetchImpl.mock.calls.some(([input]) =>
        String(input).includes("/activity/301/details?maxChartSize=5000"),
      ),
    ).toBe(true);
  });

  it("computes Garmin power curves when the activity list omits average power", async () => {
    const { detailRequests } = installCurveRidesFetch({ omitAvgPower: true });
    const payload = await buildGarminProxyPayload(
      target("athleteCurves", {
        curveKind: "power",
        query: { type: "Ride", curves: "r.2025-01-01.2025-01-31" },
      }),
      ["athlete", "0", "curves", "power"],
      { apiKey: KEY },
    );
    const curves = payload?.curves as {
      id: string;
      points: { x: number; y: number; activityId: string | null }[];
    }[];
    expect(curves).toHaveLength(1);
    expect(curves[0]?.id).toBe("r.2025-01-01.2025-01-31");
    expect(curves[0]?.points.find((point) => point.x === 5)).toEqual({
      x: 5,
      y: 420,
      activityId: "g701",
    });
    expect(detailRequests).toContain("g701");
  });

  it("reads likely best efforts across the whole period for Garmin curves", async () => {
    const { detailRequests } = installCurveRidesFetch();
    const request = (curves: string) =>
      buildGarminProxyPayload(
        target("athleteCurves", {
          curveKind: "power",
          query: { type: "Ride", curves },
        }),
        ["athlete", "0", "curves", "power"],
        { apiKey: KEY },
      );

    const payload = await request("r.2025-01-01.2025-03-31");
    const curves = payload?.curves as {
      points: { x: number; y: number; activityId: string | null }[];
    }[];
    expect(detailRequests).toHaveLength(8);
    // The oldest ride has the best average power and the middle ride is the
    // longest. Both are read even though newer rides exist.
    expect(detailRequests).toContain("g701");
    expect(detailRequests).toContain("g706");
    expect(detailRequests).not.toContain("g710");
    expect(curves[0]?.points.find((point) => point.x === 5)).toEqual({
      x: 5,
      y: 420,
      activityId: "g701",
    });

    // With two periods, the paced stream budget is split between them.
    clearGarminCurveCache();
    detailRequests.length = 0;
    await request("r.2025-01-01.2025-01-31,r.2025-02-01.2025-03-31");
    expect(detailRequests).toHaveLength(8);
    expect(
      detailRequests.filter((id) => Number(id.slice(1)) <= 705),
    ).toHaveLength(4);
    expect(
      detailRequests.filter((id) => Number(id.slice(1)) > 705),
    ).toHaveLength(4);
  });

  it("widens Garmin curve coverage across requests and reuses cached points", async () => {
    const { detailRequests } = installCurveRidesFetch({
      streamPower: (index) => (index === 9 ? 500 : index === 0 ? 420 : 300),
    });
    const request = () =>
      buildGarminProxyPayload(
        target("athleteCurves", {
          curveKind: "power",
          query: { type: "Ride", curves: "r.2025-01-01.2025-03-31" },
        }),
        ["athlete", "0", "curves", "power"],
        { apiKey: KEY },
      );
    type CurvePayload = {
      curves: {
        movingTimeSeconds: number | null;
        points: { x: number; y: number; activityId: string | null }[];
      }[];
    };

    const first = (await request()) as CurvePayload;
    const firstBatch = [...detailRequests];
    expect(firstBatch).toHaveLength(8);
    expect(firstBatch).not.toContain("g710");
    expect(first.curves[0]?.points.find((point) => point.x === 5)).toEqual({
      x: 5,
      y: 420,
      activityId: "g701",
    });

    detailRequests.length = 0;
    const second = (await request()) as CurvePayload;
    expect(detailRequests).toHaveLength(4);
    expect(detailRequests).toContain("g710");
    for (const id of detailRequests) {
      expect(firstBatch).not.toContain(id);
    }
    expect(second.curves[0]?.points.find((point) => point.x === 5)).toEqual({
      x: 5,
      y: 500,
      activityId: "g710",
    });
    expect(second.curves[0]?.movingTimeSeconds).toBe(36_000);

    detailRequests.length = 0;
    const third = (await request()) as CurvePayload;
    expect(detailRequests).toHaveLength(0);
    expect(third.curves[0]?.points.find((point) => point.x === 5)).toEqual({
      x: 5,
      y: 500,
      activityId: "g710",
    });
  });

  it("caches sessions with no usable curve points", async () => {
    const token = makeJwt(Math.floor(Date.now() / 1_000) + 86_400);
    const detailRequests: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = new URL(
          typeof input === "string"
            ? input
            : input instanceof URL
              ? input.toString()
              : input.url,
        );
        if (url.pathname === GARMIN_TOKEN_PATH) return new Response(token);
        if (url.pathname === "/activitylist-service/activities/search/activities") {
          return json([
            {
              activityId: 801,
              activityName: "No Power Ride",
              activityType: { typeKey: "road_biking" },
              startTimeLocal: "2025-02-10 08:00:00",
              startTimeGMT: "2025-02-10 07:00:00",
              distance: 30000,
              movingDuration: 3600,
              avgPower: 250,
            },
          ]);
        }
        if (url.pathname === "/activity-service/activity/801/details") {
          detailRequests.push("g801");
          return json({
            metricDescriptors: [
              { metricsIndex: 0, key: "sumDuration" },
              { metricsIndex: 1, key: "directHeartRate" },
            ],
            activityDetailMetrics: [0, 60, 120].map((second) => ({
              metrics: [second, 140],
            })),
          });
        }
        return json({ message: "not found" }, 404);
      }),
    );
    const request = () =>
      buildGarminProxyPayload(
        target("athleteCurves", {
          curveKind: "power",
          query: { type: "Ride", curves: "r.2025-02-01.2025-02-28" },
        }),
        ["athlete", "0", "curves", "power"],
        { apiKey: KEY },
      );

    expect((await request())?.curves).toEqual([]);
    expect(detailRequests).toEqual(["g801"]);
    expect((await request())?.curves).toEqual([]);
    expect(detailRequests).toEqual(["g801"]);
  });

  it("returns no Garmin curves when the period has no qualifying sessions", async () => {
    installGarminFetch();
    const payload = await buildGarminProxyPayload(
      target("athleteCurves", {
        curveKind: "power",
        query: { type: "Ride", curves: "r.2026-12-01.2026-12-20" },
      }),
      ["athlete", "0", "curves", "power"],
      { apiKey: KEY },
    );
    expect(payload?.curves).toEqual([]);
  });

  it("falls back to Garmin curves when intervals.icu has none for the period", async () => {
    installCurveRidesFetch({ intervalsCurves: [] });
    vi.stubEnv("INTERVALS_API_BASE_URL", "https://intervals.test/api/v1");
    const token = await createSessionToken(
      sessionCredentials({
        v: 1,
        sid: "both-session-1234567890",
        iat: 1_700_000_000,
        exp: 1_900_000_000,
        apiKey: "test-api-key-123456",
        athleteId: "i12345",
        garminApiKey: KEY,
      }),
    );
    const request = new NextRequest(
      "http://localhost:3000/api/intervals/athlete/0/curves/power?curves=r.2025-01-01.2025-01-31",
      {
        headers: {
          host: "localhost:3000",
          cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
        },
      },
    );
    const response = await intervalsGet(request, {
      params: Promise.resolve({ path: ["athlete", "0", "curves", "power"] }),
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      curves: {
        id: string;
        points: { x: number; y: number; activityId: string | null }[];
      }[];
    };
    expect(body.curves).toHaveLength(1);
    expect(body.curves[0]?.id).toBe("r.2025-01-01.2025-01-31");
    expect(body.curves[0]?.points.find((point) => point.x === 5)).toEqual({
      x: 5,
      y: 420,
      activityId: "g701",
    });
  });

  it("serves streams to a Garmin-only session through the proxy route", async () => {
    installGarminFetch();
    const token = await createSessionToken(
      sessionCredentials({
        v: 1,
        sid: "garmin-session-1234567890",
        iat: 1_700_000_000,
        exp: 1_900_000_000,
        garminApiKey: KEY,
      }),
    );
    const request = new NextRequest(
      "http://localhost:3000/api/intervals/activity/g101/streams",
      {
        headers: {
          host: "localhost:3000",
          cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
        },
      },
    );
    const response = await intervalsGet(request, {
      params: Promise.resolve({ path: ["activity", "g101", "streams"] }),
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      streams: { latitude: number[]; longitude: number[] };
    };
    expect(body.streams.latitude).toEqual([52.1, 52.1005, 52.101]);
    expect(body.streams.longitude).toEqual([4.3, 4.3005, 4.301]);
  });
});
