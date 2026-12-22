import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  fetchGarminActivities,
  fetchGarminActivitiesAround,
  fetchGarminActivityDetail,
  fetchGarminActivityIntervals,
  fetchGarminActivityStreams,
  fetchGarminWellnessDay,
  fetchGarminWellnessRange,
  mapGarminSportType,
} from "@/lib/garmin/activity-adapter";
import { GARMIN_TOKEN_PATH } from "@/lib/garmin/server";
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

type Fixture = {
  requests: string[];
  fetchImpl: typeof fetch;
};

function makeFetch(): Fixture {
  const token = makeJwt(Math.floor(Date.now() / 1_000) + 86_400);
  const requests: string[] = [];
  const fetchImpl = (async (input: RequestInfo | URL) => {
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
          elapsedDuration: 3000,
          elevationGain: 85,
          elevationLoss: 90,
          averageSpeed: 3.37,
          maxSpeed: 4.8,
          averageHR: 148,
          maxHR: 172,
          avgPower: 265,
          maxPower: 420,
          avgRunCadence: 176,
          calories: 640,
          activityTrainingLoad: 92,
        },
        {
          activityId: 102,
          activityName: "Evening Ride",
          activityType: { typeKey: "road_biking" },
          startTimeLocal: "2026-12-19 17:00:00",
          startTimeGMT: "2026-12-19 16:00:00",
          distance: 30200,
          duration: 3600,
          averageHR: 132,
          avgPower: 190,
          avgBikeCadence: 88,
        },
        {
          activityId: 103,
          activityName: "Old Swim",
          activityType: { typeKey: "lap_swimming" },
          startTimeLocal: "2026-11-01 06:30:00",
          distance: 1500,
          duration: 1800,
        },
      ]);
    }
    if (url.pathname === "/activity-service/activity/101") {
      return json({
        activityId: 101,
        activityName: "Morning Run",
        description: "Easy aerobic",
        activityType: { typeKey: "running" },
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
        avgPower: 265,
        normPower: 280,
        maxPower: 420,
        avgRunCadence: 176,
        calories: 640,
        averageTemperature: 12,
        activityTrainingLoad: 92,
        deviceName: "Forerunner 965",
      });
    }
    if (url.pathname === "/activity-service/activity/101/details") {
      return json({
        metricDescriptors: [
          { metricsIndex: 0, key: "directTimestamp" },
          { metricsIndex: 1, key: "directDistance" },
          { metricsIndex: 2, key: "directHeartRate" },
          { metricsIndex: 3, key: "directPower" },
          { metricsIndex: 4, key: "directSpeed" },
          { metricsIndex: 5, key: "directRunCadence" },
          { metricsIndex: 6, key: "directAltitude" },
          { metricsIndex: 7, key: "directTemperature" },
          { metricsIndex: 8, key: "directLatitude" },
          { metricsIndex: 9, key: "directLongitude" },
        ],
        activityDetailMetrics: [
          {
            metrics: [
              1_766_000_000_000,
              0,
              120,
              210,
              2.8,
              170,
              120.5,
              11,
              52.1,
              4.3,
            ],
          },
          {
            metrics: [
              1_766_000_001_000,
              3.1,
              124,
              null,
              2.9,
              172,
              121,
              12,
              52.1005,
              4.3005,
            ],
          },
          {
            metrics: [
              1_766_000_002_500,
              7.5,
              130,
              260,
              3.1,
              174,
              122,
              13,
              52.101,
              4.301,
            ],
          },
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
            avgPower: 250,
            averageHR: 140,
            maxHR: 150,
            avgRunCadence: 174,
          },
          {
            distance: 1000,
            duration: 290,
            movingDuration: 288,
            elapsedDuration: 290,
            averageSpeed: 3.45,
            avgPower: 260,
            averageHR: 146,
            maxHR: 158,
            avgRunCadence: 176,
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
  }) as typeof fetch;
  return { requests, fetchImpl };
}

describe("Garmin activity adapter", () => {
  it("maps Garmin sport keys to app sport names", () => {
    expect(mapGarminSportType("running")).toBe("Run");
    expect(mapGarminSportType("road_biking")).toBe("Ride");
    expect(mapGarminSportType("lap_swimming")).toBe("Swim");
    expect(mapGarminSportType("hiking")).toBe("Hike");
    expect(mapGarminSportType("strength_training")).toBe("WeightTraining");
  });

  it("lists activities in a date range with normalized public fields", async () => {
    const { fetchImpl, requests } = makeFetch();
    const activities = await fetchGarminActivities(
      KEY,
      "2026-12-14",
      "2026-12-20",
      { fetchImpl },
    );
    expect(activities).toHaveLength(2);
    expect(activities[0]?.id).toBe("102");
    expect(activities[0]?.name).toBe("Evening Ride");
    expect(activities[0]?.type).toBe("Ride");
    expect(activities[0]?.startDateLocal).toBe("2026-12-19T17:00:00");
    expect(activities[1]).toMatchObject({
      id: "101",
      name: "Morning Run",
      type: "Run",
      distanceMeters: 10000,
      movingTimeSeconds: 2960,
      elevationGainMeters: 85,
      averageHeartRate: 148,
      averageWatts: 265,
      trainingLoad: 92,
    });
    expect(requests.some((url) => url.includes("startDate=2026-12-14"))).toBe(true);
  });

  it("returns neighbouring activities for detail navigation", async () => {
    const { fetchImpl } = makeFetch();
    const around = await fetchGarminActivitiesAround(KEY, "101", { fetchImpl });
    expect(around.map((item) => item.id)).toEqual(["102", "101", "103"]);
  });

  it("fetches activity detail with normalized metrics", async () => {
    const { fetchImpl } = fetchSafe();
    const detail = await fetchGarminActivityDetail(KEY, "101", { fetchImpl });
    expect(detail).toMatchObject({
      id: "101",
      name: "Morning Run",
      description: "Easy aerobic",
      type: "Run",
      subType: "running",
      deviceName: "Forerunner 965",
      distanceMeters: 10000,
      movingTimeSeconds: 2960,
      elapsedTimeSeconds: 3000,
      elevationGainMeters: 85,
      elevationLossMeters: 90,
      averageSpeedMps: 3.37,
      maxSpeedMps: 4.8,
      averageHeartRate: 148,
      maxHeartRate: 172,
      averageCadence: 176,
      calories: 640,
      averageTempC: 12,
      averageWatts: 265,
      weightedAverageWatts: 280,
      maxWatts: 420,
      trainingLoad: 92,
    });
  });

  it("builds aligned streams for charts and maps from Garmin details", async () => {
    const { fetchImpl, requests } = makeFetch();
    const streams = await fetchGarminActivityStreams(KEY, "101", { fetchImpl });
    expect(streams.originalLength).toBe(3);
    expect(streams.time).toEqual([0, 1, 2.5]);
    expect(streams.distance).toEqual([0, 3.1, 7.5]);
    expect(streams.heartrate).toEqual([120, 124, 130]);
    expect(streams.watts).toEqual([210, null, 260]);
    expect(streams.speed).toEqual([2.8, 2.9, 3.1]);
    expect(streams.cadence).toEqual([170, 172, 174]);
    expect(streams.altitude).toEqual([120.5, 121, 122]);
    expect(streams.temp).toEqual([11, 12, 13]);
    expect(streams.latitude).toEqual([52.1, 52.1005, 52.101]);
    expect(streams.longitude).toEqual([4.3, 4.3005, 4.301]);
    expect(requests.some((url) => url.includes("maxPolylineSize=2000"))).toBe(
      true,
    );
  });

  it("maps Garmin splits into cumulative laps for intervals", async () => {
    const { fetchImpl } = makeFetch();
    const intervals = await fetchGarminActivityIntervals(KEY, "101", {
      fetchImpl,
    });
    expect(intervals).toHaveLength(2);
    expect(intervals[0]).toMatchObject({
      label: "Lap 1",
      type: "LAP",
      startTimeSeconds: 0,
      endTimeSeconds: 300,
      movingTimeSeconds: 295,
      distanceMeters: 1000,
      averageHeartRate: 140,
      averageWatts: 250,
      averageCadence: 174,
    });
    expect(intervals[1]).toMatchObject({
      label: "Lap 2",
      startTimeSeconds: 300,
      endTimeSeconds: 590,
      distanceMeters: 1000,
      averageHeartRate: 146,
    });
  });

  it("returns an empty list when Garmin has no splits", async () => {
    const fetchImpl = (async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.pathname === GARMIN_TOKEN_PATH) {
        return new Response(makeJwt(Math.floor(Date.now() / 1_000) + 86_400));
      }
      return json({ message: "not found" }, 404);
    }) as typeof fetch;
    await expect(
      fetchGarminActivityIntervals(KEY, "999", { fetchImpl }),
    ).resolves.toEqual([]);
  });

  it("merges Garmin wellness summaries, sleep, and HRV into wellness days", async () => {
    const { fetchImpl } = makeFetch();
    const days = await fetchGarminWellnessRange(
      KEY,
      "2026-12-14",
      "2026-12-20",
      { fetchImpl },
    );
    expect(days).toHaveLength(1);
    expect(days[0]).toMatchObject({
      date: "2026-12-18",
      restingHeartRate: 47,
      hrv: 58,
      sleepSeconds: 27000,
      sleepScore: 82,
      steps: 8123,
    });

    const day = await fetchGarminWellnessDay(KEY, "2026-12-18", { fetchImpl });
    expect(day?.date).toBe("2026-12-18");
    expect(day?.steps).toBe(8123);
  });
});

function fetchSafe(): Fixture {
  return makeFetch();
}

describe("intervals proxy with only a Garmin key", () => {
  beforeEach(() => {
    vi.stubEnv("GARMIN_API_BASE_URL", "");
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  async function garminOnlyCookie() {
    return `${SESSION_COOKIE_NAME}=${encodeURIComponent(
      await createSessionToken(
        sessionCredentials({
          v: 1,
          sid: "garmin-session-1234567890",
          iat: 1_700_000_000,
          exp: 1_900_000_000,
          garminApiKey: KEY,
        }),
      ),
    )}`;
  }

  function makeRequest(path: string, cookie: string) {
    return new NextRequest(`http://localhost:3000${path}`, {
      headers: { host: "localhost:3000", cookie },
    });
  }

  function context(path: string[]) {
    return { params: Promise.resolve({ path }) };
  }

  it("serves activity list and streams from Garmin when intervals.icu is not connected", async () => {
    const { fetchImpl } = makeFetch();
    vi.stubGlobal("fetch", fetchImpl);
    const cookie = await garminOnlyCookie();

    const list = await intervalsGet(
      makeRequest(
        "/api/intervals/athlete/0/activities?oldest=2026-12-14&newest=2026-12-20",
        cookie,
      ),
      context(["athlete", "0", "activities"]),
    );
    expect(list.status).toBe(200);
    const listBody = (await list.json()) as {
      activities: { id: string; name: string; type: string }[];
    };
    expect(listBody.activities.map((item) => item.id)).toEqual(["102", "101"]);

    const streams = await intervalsGet(
      makeRequest("/api/intervals/activity/101/streams", cookie),
      context(["activity", "101", "streams"]),
    );
    expect(streams.status).toBe(200);

    const detail = await intervalsGet(
      makeRequest("/api/intervals/activity/101", cookie),
      context(["activity", "101"]),
    );
    expect(detail.status).toBe(200);
    expect(((await detail.json()) as { activity: { name: string } }).activity.name).toBe(
      "Morning Run",
    );

    const intervals = await intervalsGet(
      makeRequest("/api/intervals/activity/101/intervals", cookie),
      context(["activity", "101", "intervals"]),
    );
    expect(intervals.status).toBe(200);
    expect(
      ((await intervals.json()) as { intervals: unknown[] }).intervals,
    ).toHaveLength(2);

    const zones = await intervalsGet(
      makeRequest(
        "/api/intervals/athlete/0/activity-zones?oldest=2026-12-14&newest=2026-12-20",
        cookie,
      ),
      context(["athlete", "0", "activity-zones"]),
    );
    expect(zones.status).toBe(200);
    expect(await zones.json()).toEqual({ activities: [] });
  });

  it("still refuses intervals-only resources for Garmin-only sessions", async () => {
    vi.stubGlobal("fetch", makeFetch().fetchImpl);
    const cookie = await garminOnlyCookie();
    const response = await intervalsGet(
      makeRequest(
        "/api/intervals/athlete/0/events?oldest=2026-12-14&newest=2026-12-20",
        cookie,
      ),
      context(["athlete", "0", "events"]),
    );
    expect(response.status).toBe(409);
    const body = (await response.json()) as { code?: string; error?: { code?: string } };
    expect(body.code ?? body.error?.code).toBe("intervals_not_connected");
  });
});
