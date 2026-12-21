import { describe, expect, it } from "vitest";
import {
  GarminRequestError,
  GARMIN_TOKEN_PATH,
  validateGarminConnection,
} from "@/lib/garmin/server";
import {
  fetchGarminInsights,
  isValidGarminRange,
  normalizeGarminActivity,
  normalizeGarminHrv,
  normalizeGarminSleep,
  normalizeGarminSummary,
} from "@/lib/garmin/insights";
import {
  buildRecoverySignals,
  findLatestValue,
  formatHrv,
  formatSleep,
  formatSteps,
  getGarminRange,
  getGarminSportGroup,
  getGarminSportLabel,
} from "@/lib/garmin/summary";
import { emptyGarminDay } from "@/lib/garmin/insights";
import {
  sessionCredentials,
  sessionProviders,
  createSessionToken,
  readSessionToken,
} from "@/lib/session";
import { providersFromSession, sessionHomePath } from "@/lib/providers";
import { addConnectionSchema, connectRequestSchema } from "@/lib/validation";

const KEY = "garmin-key-1234567890";
const NOW = Date.UTC(2026, 11, 19, 9, 0, 0);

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

describe("Garmin insights client", () => {
  it("exchanges the key for a token and merges daily, sleep, HRV, and activity data", async () => {
    const token = makeJwt(Math.floor(Date.now() / 1_000) + 86_400);
    const requests: string[] = [];
    const fetchImpl = (async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      requests.push(url.pathname + url.search);
      if (url.pathname === GARMIN_TOKEN_PATH) return new Response(token);
      if (url.pathname === "/userprofile-service/userprofile/settings") {
        return json({ displayName: "Nora" });
      }
      if (url.pathname === "/usersummary-service/v2/dailysummaries") {
        return json({
          data: [
            {
              calendarDate: "2026-12-18",
              movement: {
                steps: { value: 8123, goal: 10000 },
                floorsAscended: { value: 12 },
              },
              calories: { burnedActive: 780, burnedResting: 1720 },
              heartRate: { restingValue: 47, minValue: 41, maxValue: 162 },
              stress: { avgLevel: 28 },
              bodyBattery: { endOfDayValue: 64 },
              pulseOx: { avgValue: 96 },
            },
          ],
        });
      }
      if (url.pathname === "/sleep-service/sleep/dailySleepSummariesByDate") {
        return json([
          {
            calendarDate: "2026-12-18",
            sleepTimeSeconds: 27000,
            deepSleepSeconds: 5400,
            lightSleepSeconds: 14400,
            remSleepSeconds: 7200,
            awakeSleepSeconds: 1200,
            sleepScores: { overall: { value: 82 } },
          },
        ]);
      }
      if (url.pathname === "/hrv-service/hrv/daily/2026-12-12/2026-12-18") {
        return json({
          hrvSummaries: [
            {
              calendarDate: "2026-12-18",
              lastNightAvg: 58,
              weeklyAvg: 55,
              status: "BALANCED",
              baseline: { balancedLow: 45, balancedUpper: 65 },
            },
          ],
        });
      }
      if (url.pathname === "/activitylist-service/activities/search/activities") {
        return json([
          {
            activityId: 9001,
            activityName: "Morning Run",
            activityType: { typeKey: "running" },
            startTimeLocal: "2026-12-18T07:12:00.0",
            distance: 10000,
            duration: 2980.4,
            movingDuration: 2960,
            averageHR: 148,
            maxHR: 176,
            elevationGain: 82,
            activityTrainingLoad: 95,
          },
        ]);
      }
      return json({}, 404);
    }) as typeof fetch;

    const result = await fetchGarminInsights(KEY, "2026-12-12", "2026-12-18", {
      fetchImpl,
    });

    expect(result.profile).toEqual({ displayName: "Nora" });
    expect(result.partial).toBe(false);
    expect(result.range).toEqual({ start: "2026-12-12", end: "2026-12-18" });
    expect(result.days).toHaveLength(1);
    expect(result.days[0]).toMatchObject({
      date: "2026-12-18",
      steps: 8123,
      stepGoal: 10000,
      floors: 12,
      calories: 2500,
      restingHeartRate: 47,
      stress: 28,
      bodyBattery: 64,
      sleepSeconds: 27000,
      sleepScore: 82,
      hrv: 58,
      hrvStatus: "BALANCED",
    });
    expect(result.activities).toEqual([
      expect.objectContaining({
        id: "9001",
        name: "Morning Run",
        sport: "running",
        distanceMeters: 10000,
        durationSeconds: 2980,
        averageHeartRate: 148,
      }),
    ]);
    expect(
      requests.some(
        (path) =>
          path.startsWith("/activitylist-service/activities/search/activities?") &&
          path.includes("startDate=2026-12-12") &&
          path.includes("endDate=2026-12-18"),
      ),
    ).toBe(true);
  });

  it("marks a partial result when one endpoint fails", async () => {
    const token = makeJwt(Math.floor(Date.now() / 1_000) + 86_400);
    const fetchImpl = (async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.pathname === GARMIN_TOKEN_PATH) return new Response(token);
      if (url.pathname.includes("dailySleepSummariesByDate")) {
        return json({ message: "nope" }, 500);
      }
      if (url.pathname === "/userprofile-service/userprofile/settings") {
        return json({ displayName: "Nora" });
      }
      if (url.pathname.includes("dailysummaries")) {
        return json({
          data: [
            {
              calendarDate: "2026-12-18",
              movement: { steps: { value: 5000 } },
            },
          ],
        });
      }
      if (url.pathname.includes("/hrv-service/")) {
        return json({ hrvSummaries: [] });
      }
      return json([], 200);
    }) as typeof fetch;

    const result = await fetchGarminInsights(KEY, "2026-12-18", "2026-12-18", {
      fetchImpl,
    });
    expect(result.partial).toBe(true);
    expect(result.days[0]?.steps).toBe(5000);
    expect(result.days[0]?.sleepSeconds).toBeNull();
  });

  it("throws when every data endpoint fails", async () => {
    const token = makeJwt(Math.floor(Date.now() / 1_000) + 86_400);
    const fetchImpl = (async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.pathname === GARMIN_TOKEN_PATH) return new Response(token);
      return json({ message: "down" }, 503);
    }) as typeof fetch;

    await expect(
      fetchGarminInsights(KEY, "2026-12-18", "2026-12-18", { fetchImpl }),
    ).rejects.toMatchObject({ name: "GarminRequestError", kind: "upstream" });
  });

  it("rejects invalid ranges and ranges longer than 31 days", () => {
    expect(isValidGarminRange("2026-12-19", "2026-12-19")).toBe(true);
    expect(isValidGarminRange("2026-11-19", "2026-12-19")).toBe(true);
    expect(isValidGarminRange("2026-11-18", "2026-12-19")).toBe(false);
    expect(isValidGarminRange("2026-12-19", "2026-12-18")).toBe(false);
    expect(isValidGarminRange("bad", "2026-12-18")).toBe(false);
  });

  it("reports an invalid key from the token endpoint and validates profiles", async () => {
    const fetchImpl = (async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.pathname === GARMIN_TOKEN_PATH) return new Response("", { status: 401 });
      return json({ displayName: "Nora" });
    }) as typeof fetch;

    await expect(
      validateGarminConnection("bad-key-123456", { fetchImpl }),
    ).rejects.toBeInstanceOf(GarminRequestError);

    const okFetch = (async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.pathname === GARMIN_TOKEN_PATH) {
        return new Response(makeJwt(Math.floor(Date.now() / 1_000) + 86_400));
      }
      return json({ displayName: "Nora" });
    }) as typeof fetch;
    await expect(
      validateGarminConnection(KEY, { fetchImpl: okFetch }),
    ).resolves.toEqual({ profile: { displayName: "Nora" } });
  });
});

describe("Garmin normalizers", () => {
  it("normalizes summary fallbacks and rejects invalid rows", () => {
    expect(normalizeGarminSummary(null)).toBeNull();
    expect(normalizeGarminSummary({ calendarDate: "bad" })).toBeNull();
    const partial = normalizeGarminSummary({
      calendarDate: "2026-12-18",
      bodyBattery: { latestValue: 71 },
    });
    expect(partial).toEqual({
      date: "2026-12-18",
      steps: null,
      stepGoal: null,
      floors: null,
      calories: null,
      restingHeartRate: null,
      minHeartRate: null,
      maxHeartRate: null,
      stress: null,
      bodyBattery: 71,
      spo2: null,
    });
  });

  it("normalizes sleep and HRV edge values", () => {
    expect(normalizeGarminSleep({ calendarDate: "2026-12-18" })).toMatchObject({
      date: "2026-12-18",
      sleepSeconds: null,
      sleepScore: null,
    });
    expect(
      normalizeGarminHrv({
        calendarDate: "2026-12-18",
        weeklyAvg: 52,
        status: "NONE",
      }),
    ).toMatchObject({ hrv: 52, hrvWeeklyAvg: 52, hrvStatus: null });
  });

  it("normalizes activity ids and falls back to a readable sport name", () => {
    const activity = normalizeGarminActivity({
      activityId: 12345,
      activityType: { typeKey: "trail_running" },
      startTimeGMT: "2026-12-18T06:00:00.0",
    });
    expect(activity).toMatchObject({
      id: "12345",
      name: "Trail Running",
      sport: "trail_running",
      startedAt: "2026-12-18T06:00:00.0",
    });
    expect(normalizeGarminActivity({ activityId: 1 })).toBeNull();
    expect(normalizeGarminActivity({ startTimeLocal: "x" })).toBeNull();
  });
});

describe("Garmin summary helpers", () => {
  it("builds ranges and formatted values", () => {
    expect(getGarminRange("7d", "2026-12-19")).toEqual({
      start: "2026-12-13",
      end: "2026-12-19",
    });
    expect(getGarminRange("30d", "2026-12-19")).toEqual({
      start: "2026-11-20",
      end: "2026-12-19",
    });
    expect(formatHrv(null)).toBe("—");
    expect(formatHrv(57.6)).toBe("58 ms");
    expect(formatSleep(27000)).toBe("7h 30m");
    expect(formatSteps(12345)).toBe("12,345");
    expect(getGarminSportLabel("road_biking")).toBe("Ride");
    expect(getGarminSportLabel("unknown_sport")).toBe("Unknown Sport");
    expect(getGarminSportGroup("lap_swimming")).toBe("swim");
    expect(getGarminSportGroup("strength_training")).toBe("strength");
  });

  it("finds the latest non-null reading", () => {
    const older = { ...emptyGarminDay("2026-12-17"), hrv: 50 };
    const newer = emptyGarminDay("2026-12-18");
    expect(findLatestValue([older, newer], (day) => day.hrv)).toEqual({
      date: "2026-12-17",
      value: 50,
    });
    expect(findLatestValue([], (day) => day.hrv)).toBeNull();
  });

  it("combines short sleep, low HRV, and negative form into recovery signals", () => {
    const day = {
      ...emptyGarminDay("2026-12-18"),
      sleepSeconds: 5.5 * 3600,
      hrv: 38,
      hrvStatus: "LOW",
    };
    const signals = buildRecoverySignals([day], -18);
    expect(signals.map((signal) => signal.id)).toEqual(["sleep", "hrv", "load"]);
    expect(signals[0]).toMatchObject({ tone: "watch", title: "Short sleep" });
    expect(signals[1]).toMatchObject({ tone: "watch" });
    expect(signals[2]).toMatchObject({
      tone: "watch",
      title: "High load and low recovery",
    });
    expect(buildRecoverySignals([], null)).toEqual([]);
  });
});

describe("Garmin session and validation support", () => {
  it("round-trips Garmin-only and combined sessions", async () => {
    const garminOnly = await createSessionToken({ garminApiKey: KEY }, NOW);
    const garminSession = await readSessionToken(garminOnly, NOW + 1_000);
    expect(garminSession).not.toBeNull();
    if (!garminSession) return;
    expect(sessionProviders(garminSession)).toEqual({
      intervals: false,
      garmin: true,
      strava: false,
      garminMcp: false,
      ai: false,
    });
    expect(sessionCredentials(garminSession)).toEqual({ garminApiKey: KEY });
    expect(sessionHomePath(sessionProviders(garminSession))).toBe("/insights");

    const both = await createSessionToken(
      {
        apiKey: "test-api-key-1234567890",
        athleteId: "i12345",
        garminApiKey: KEY,
      },
      NOW,
    );
    const bothSession = await readSessionToken(both, NOW + 1_000);
    expect(bothSession).not.toBeNull();
    if (!bothSession) return;
    expect(sessionProviders(bothSession)).toEqual({
      intervals: true,
      garmin: true,
      strava: false,
      garminMcp: false,
      ai: false,
    });
    expect(sessionCredentials(bothSession)).toEqual({
      apiKey: "test-api-key-1234567890",
      athleteId: "i12345",
      garminApiKey: KEY,
    });
    expect(sessionHomePath(sessionProviders(bothSession))).toBe("/calendar");
    expect(providersFromSession(null)).toEqual({
      intervals: false,
      garmin: false,
      strava: false,
      garminMcp: false,
      ai: false,
    });
    expect(sessionHomePath(providersFromSession(null))).toBe("/");
  });

  it("rejects empty or invalid Garmin session input", async () => {
    await expect(createSessionToken({}, NOW)).rejects.toThrow();
    await expect(
      createSessionToken({ garminApiKey: "short" }, NOW),
    ).rejects.toThrow();
    await expect(
      createSessionToken(
        { apiKey: "test-api-key-1234567890" },
        NOW,
      ),
    ).rejects.toThrow();
  });

  it("accepts Garmin-only and combined connect requests, but not empty ones", () => {
    expect(connectRequestSchema.parse({ garminApiKey: `  ${KEY}  ` })).toEqual({
      garminApiKey: KEY,
    });
    expect(
      connectRequestSchema.parse({
        apiKey: "test-key-123456",
        athleteId: "12345",
        garminApiKey: KEY,
      }),
    ).toEqual({
      apiKey: "test-key-123456",
      athleteId: "i12345",
      garminApiKey: KEY,
    });
    expect(connectRequestSchema.safeParse({}).success).toBe(false);
    expect(
      connectRequestSchema.safeParse({ apiKey: "test-key-123456" }).success,
    ).toBe(false);
    expect(
      connectRequestSchema.safeParse({ athleteId: "i12345" }).success,
    ).toBe(false);
  });

  it("validates add and remove connection payloads", () => {
    expect(
      addConnectionSchema.safeParse({ provider: "garmin", garminApiKey: KEY })
        .success,
    ).toBe(true);
    expect(
      addConnectionSchema.safeParse({
        provider: "intervals",
        apiKey: "test-key-123456",
        athleteId: "i12345",
      }).success,
    ).toBe(true);
    expect(
      addConnectionSchema.safeParse({ provider: "garmin" }).success,
    ).toBe(false);
    expect(
      addConnectionSchema.safeParse({
        provider: "intervals",
        garminApiKey: KEY,
      }).success,
    ).toBe(false);
  });
});
