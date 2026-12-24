import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "@/app/api/intervals/[...path]/route";
import {
  buildActivityFileCurves,
  clearActivityFileCurveCache,
} from "@/lib/activity-files/curves";
import { encodeStreamsBlob } from "@/lib/activity-files/streams";
import {
  ACTIVITY_FILE_STREAMS_VERSION,
  type ActivityFileStreams,
  type ActivityFileStreamsPayload,
} from "@/lib/activity-files/types";
import { clearGarminCurveCache } from "@/lib/garmin/proxy";
import {
  GARMIN_TOKEN_PATH,
  clearGarminTokenCache,
  resetGarminRequestPacer,
} from "@/lib/garmin/server";
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  sessionCredentials,
} from "@/lib/session";

const ACCOUNT_ID = "11111111-1111-4111-8111-111111111111";
const SUPABASE_URL = "https://db.example.test";
const BUCKET = "mytempo-activity-files";
const INTERVALS_BASE = "https://intervals.test/api/v1";
const GARMIN_BASE = "https://garmin.test";
const GARMIN_KEY = "garmin-key-1234567890";
const ORIGIN = "http://localhost:3000";
const ACCOUNT = {
  id: ACCOUNT_ID,
  email: "sam@example.com",
  publicId: "Z2-ME234567",
  displayName: "Sam Lee",
  namePublic: true,
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function makeJwt(expSeconds: number): string {
  const header = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString(
    "base64url",
  );
  const payload = Buffer.from(JSON.stringify({ exp: expSeconds })).toString(
    "base64url",
  );
  return `${header}.${payload}.signature`;
}

function makeStreams(input: {
  time: number[];
  watts?: (number | null)[];
  distance?: (number | null)[];
  speed?: (number | null)[];
}): ActivityFileStreams {
  const fill = (values: (number | null)[] | undefined) =>
    input.time.map((_, index) => values?.[index] ?? null);
  return {
    time: input.time,
    distance: fill(input.distance),
    heartrate: fill(undefined),
    watts: fill(input.watts),
    speed: fill(input.speed),
    cadence: fill(undefined),
    altitude: fill(undefined),
    temp: fill(undefined),
    latitude: fill(undefined),
    longitude: fill(undefined),
  };
}

async function blobFor(streams: ActivityFileStreams): Promise<Uint8Array> {
  const payload: ActivityFileStreamsPayload = {
    version: ACTIVITY_FILE_STREAMS_VERSION,
    originalLength: streams.time.length,
    streams,
  };
  return encodeStreamsBlob(payload);
}

function streamsPath(id: string): string {
  return `${ACCOUNT_ID}/${id}/streams.json.gz`;
}

function makeRow(
  id: string,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id,
    account_id: ACCOUNT_ID,
    status: "ready",
    title: null,
    error_message: null,
    processing_started_at: null,
    sport: "Ride",
    file_format: "fit",
    file_name: `${id}.fit`,
    file_size: 1000,
    gzip: false,
    started_at: "2026-12-10T07:00:00.000Z",
    started_at_local: "2026-12-10T08:00:00",
    duration_seconds: 3600,
    moving_time_seconds: 3600,
    distance_meters: 30000,
    average_heart_rate: null,
    max_heart_rate: null,
    average_power_watts: null,
    max_power_watts: null,
    average_speed_mps: null,
    elevation_gain_meters: null,
    calories: null,
    training_load: null,
    training_load_source: null,
    sample_count: 7,
    stream_bytes: 100,
    raw_object_path: `${ACCOUNT_ID}/${id}/original.fit`,
    streams_object_path: streamsPath(id),
    created_at: "2026-12-10T09:00:00.000Z",
    ...overrides,
  };
}

/* Fixture uploads. Power rides are 60 s steady at 250 W and a 10 s sprint
 * that starts at 600 W for 5 s, then holds 200 W. The run covers 1250 m in
 * 300 s at an even 250 m per minute. */
const RIDE_STEADY = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const RIDE_SPRINT = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const RUN_EVEN = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const SWIM_POWER = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const RIDE_PENDING = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const RIDE_NO_POWER = "ffffffff-ffff-4fff-8fff-ffffffffffff";

function seedFixtures(): {
  rows: Record<string, unknown>[];
  objects: Map<string, Uint8Array>;
} {
  const rows = [
    makeRow(RIDE_STEADY, {
      started_at_local: "2026-12-10T08:00:00",
      moving_time_seconds: 3600,
      training_load: 50,
      average_power_watts: 250,
    }),
    makeRow(RIDE_SPRINT, {
      started_at_local: "2026-11-20T08:00:00",
      moving_time_seconds: 1800,
      training_load: 30,
      average_power_watts: 550,
    }),
    makeRow(RUN_EVEN, {
      sport: "Run",
      started_at_local: "2026-12-05T07:00:00",
      moving_time_seconds: 300,
      training_load: 40,
      distance_meters: 1250,
      average_speed_mps: 4.1667,
      file_format: "gpx",
      file_name: `${RUN_EVEN}.gpx`,
      raw_object_path: `${ACCOUNT_ID}/${RUN_EVEN}/original.gpx`,
      sample_count: 6,
    }),
    makeRow(SWIM_POWER, {
      sport: "Swim",
      started_at_local: "2026-12-08T07:00:00",
      moving_time_seconds: 1200,
      training_load: 20,
      average_power_watts: 400,
    }),
    makeRow(RIDE_PENDING, {
      status: "pending",
      sport: null,
      started_at_local: null,
      moving_time_seconds: null,
      training_load: null,
    }),
    makeRow(RIDE_NO_POWER, {
      started_at_local: "2026-12-01T08:00:00",
      moving_time_seconds: 600,
      training_load: 10,
    }),
  ];
  const objects = new Map<string, Uint8Array>();
  return { rows, objects };
}

async function seedBlobs(objects: Map<string, Uint8Array>): Promise<void> {
  const steadyTime = Array.from({ length: 7 }, (_, index) => index * 10);
  objects.set(
    streamsPath(RIDE_STEADY),
    await blobFor(
      makeStreams({
        time: steadyTime,
        watts: steadyTime.map(() => 250),
        distance: steadyTime.map((second) => (second * 250) / 60),
      }),
    ),
  );
  const sprintTime = Array.from({ length: 11 }, (_, index) => index);
  objects.set(
    streamsPath(RIDE_SPRINT),
    await blobFor(
      makeStreams({
        time: sprintTime,
        watts: sprintTime.map((second) => (second < 5 ? 600 : second < 10 ? 200 : null)),
      }),
    ),
  );
  objects.set(
    streamsPath(RUN_EVEN),
    await blobFor(
      makeStreams({
        time: [0, 60, 120, 180, 240, 300],
        distance: [0, 250, 500, 750, 1000, 1250],
      }),
    ),
  );
  objects.set(
    streamsPath(SWIM_POWER),
    await blobFor(
      makeStreams({
        time: [0, 10, 20, 30],
        watts: [400, 400, 400, 400],
      }),
    ),
  );
  objects.set(
    streamsPath(RIDE_NO_POWER),
    await blobFor(
      makeStreams({
        time: [0, 10, 20, 30],
        distance: [0, 50, 100, 150],
      }),
    ),
  );
}

type FakeState = {
  rows: Record<string, unknown>[];
  objects: Map<string, Uint8Array>;
  storageGets: string[];
  intervalsResponse: () => Response;
};

let state: FakeState;

function installFetch(): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url,
    );
    if (url.origin === SUPABASE_URL) {
      if (url.pathname === "/rest/v1/mytempo_activity_files") {
        const accountFilter = url.searchParams.get("account_id");
        if (accountFilter?.startsWith("eq.")) {
          const wanted = accountFilter.slice(3);
          return json(state.rows.filter((row) => row.account_id === wanted));
        }
        return json(state.rows);
      }
      const objectPrefix = `/storage/v1/object/${BUCKET}/`;
      if (url.pathname.startsWith(objectPrefix)) {
        const path = decodeURIComponent(url.pathname.slice(objectPrefix.length));
        state.storageGets.push(path);
        const bytes = state.objects.get(path);
        return bytes
          ? new Response(new Uint8Array(bytes), { status: 200 })
          : json({ message: "Object not found" }, 404);
      }
    }
    if (url.origin === "https://intervals.test") {
      return state.intervalsResponse();
    }
    if (url.origin === GARMIN_BASE) {
      if (url.pathname === GARMIN_TOKEN_PATH) {
        return new Response(makeJwt(Math.floor(Date.now() / 1_000) + 86_400));
      }
      if (url.pathname === "/activitylist-service/activities/search/activities") {
        return json([]);
      }
      return json({ message: "not found" }, 404);
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function ctx(path: string[]) {
  return { params: Promise.resolve({ path }) };
}

function makeRequest(path: string, cookie: string) {
  return new NextRequest(`${ORIGIN}/api/intervals/${path}`, {
    method: "GET",
    headers: { host: "localhost:3000", cookie },
  });
}

async function cookieFor(input: {
  sid: string;
  account?: boolean;
  apiKey?: string;
  athleteId?: string;
  garminApiKey?: string;
}): Promise<string> {
  const token = await createSessionToken(
    sessionCredentials({
      v: 1,
      sid: input.sid,
      iat: 1_700_000_000,
      exp: 1_900_000_000,
      ...(input.account ? { account: ACCOUNT } : {}),
      ...(input.apiKey ? { apiKey: input.apiKey } : {}),
      ...(input.athleteId ? { athleteId: input.athleteId } : {}),
      ...(input.garminApiKey ? { garminApiKey: input.garminApiKey } : {}),
    }),
  );
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`;
}

beforeEach(async () => {
  vi.stubEnv("SUPABASE_URL", SUPABASE_URL);
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test-key-1234567890");
  vi.stubEnv("INTERVALS_API_BASE_URL", INTERVALS_BASE);
  vi.stubEnv("GARMIN_API_BASE_URL", GARMIN_BASE);
  vi.stubEnv("GARMIN_REQUEST_INTERVAL_MS", "0");
  clearActivityFileCurveCache();
  clearGarminCurveCache();
  clearGarminTokenCache();
  resetGarminRequestPacer();
  state = {
    rows: [],
    objects: new Map(),
    storageGets: [],
    intervalsResponse: () => json({ list: [] }),
  };
  const seeded = seedFixtures();
  state.rows = seeded.rows;
  state.objects = seeded.objects;
  await seedBlobs(state.objects);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  clearActivityFileCurveCache();
  clearGarminCurveCache();
  clearGarminTokenCache();
  resetGarminRequestPacer();
});

describe("curves from uploaded activity files", () => {
  it("builds power and pace curves from ready uploads only", async () => {
    installFetch();

    const power = await buildActivityFileCurves({
      accountId: ACCOUNT_ID,
      kind: "power",
      specs: ["all"],
    });
    expect(power).toHaveLength(1);
    const curve = power[0]!;
    expect(curve).toMatchObject({
      id: "all",
      label: "All time",
      startDateLocal: "2026-11-20",
      endDateLocal: "2026-12-10",
      days: 21,
      movingTimeSeconds: 3600 + 1800,
      trainingLoad: 80,
    });
    const powerByX = new Map(curve.points.map((point) => [point.x, point]));
    expect(powerByX.get(1)).toEqual({ x: 1, y: 600, activityId: RIDE_SPRINT });
    expect(powerByX.get(5)).toEqual({ x: 5, y: 600, activityId: RIDE_SPRINT });
    expect(powerByX.get(6)?.y).toBe(533);
    expect(powerByX.get(8)?.y).toBe(450);
    expect(powerByX.get(10)?.y).toBe(400);
    expect(powerByX.get(20)?.y).toBe(250);
    expect(powerByX.get(60)).toEqual({ x: 60, y: 250, activityId: RIDE_STEADY });
    expect(powerByX.has(90)).toBe(false);
    // Other sports, pending uploads, and runs are not read for power.
    expect(state.storageGets).not.toContain(streamsPath(SWIM_POWER));
    expect(state.storageGets).not.toContain(streamsPath(RIDE_PENDING));
    expect(state.storageGets).not.toContain(streamsPath(RUN_EVEN));
    // The ride without power data counts toward neither points nor totals.
    expect(curve.movingTimeSeconds).toBe(5400);

    // A second request reuses cached file points without reading blobs again.
    const readsAfterFirst = state.storageGets.length;
    const again = await buildActivityFileCurves({
      accountId: ACCOUNT_ID,
      kind: "power",
      specs: ["all"],
    });
    expect(again).toEqual(power);
    expect(state.storageGets.length).toBe(readsAfterFirst);

    const pace = await buildActivityFileCurves({
      accountId: ACCOUNT_ID,
      kind: "pace",
      specs: ["all"],
    });
    expect(pace).toHaveLength(1);
    expect(pace[0]).toMatchObject({
      id: "all",
      label: "All time",
      startDateLocal: "2026-12-05",
      endDateLocal: "2026-12-05",
      days: 1,
      movingTimeSeconds: 300,
      trainingLoad: 40,
    });
    expect(pace[0]!.points).toEqual([
      { x: 100, y: 24, activityId: RUN_EVEN },
      { x: 200, y: 48, activityId: RUN_EVEN },
      { x: 400, y: 96, activityId: RUN_EVEN },
      { x: 800, y: 192, activityId: RUN_EVEN },
      { x: 1000, y: 240, activityId: RUN_EVEN },
    ]);
  });

  it("limits each curve to the requested date range", async () => {
    installFetch();

    const ranged = await buildActivityFileCurves({
      accountId: ACCOUNT_ID,
      kind: "power",
      specs: ["r.2026-12-01.2026-12-31"],
    });
    expect(ranged).toHaveLength(1);
    expect(ranged[0]).toMatchObject({
      id: "r.2026-12-01.2026-12-31",
      label: "2026-12-01 to 2026-12-31",
      startDateLocal: "2026-12-01",
      endDateLocal: "2026-12-31",
      days: 31,
      movingTimeSeconds: 3600,
      trainingLoad: 50,
    });
    // The November sprint upload is out of range, so every point is 250 W.
    expect(ranged[0]!.points.find((point) => point.x === 5)).toEqual({
      x: 5,
      y: 250,
      activityId: RIDE_STEADY,
    });
    expect(ranged[0]!.points.some((point) => point.x > 60)).toBe(false);

    const empty = await buildActivityFileCurves({
      accountId: ACCOUNT_ID,
      kind: "pace",
      specs: ["r.2026-11-01.2026-11-30"],
    });
    expect(empty).toEqual([]);
  });

  it("serves curves from uploaded files with no connection at all", async () => {
    const fetchMock = installFetch();
    const cookie = await cookieFor({
      sid: "files-only-session-1234567890",
      account: true,
    });

    const power = await GET(
      makeRequest("athlete/0/curves/power?curves=all", cookie),
      ctx(["athlete", "0", "curves", "power"]),
    );
    expect(power.status).toBe(200);
    expect(power.headers.get("cache-control")).toContain("private");
    const body = (await power.json()) as {
      curves: { id: string; points: { x: number; y: number; activityId: string | null }[] }[];
    };
    expect(body.curves).toHaveLength(1);
    expect(body.curves[0]?.points.find((point) => point.x === 60)).toEqual({
      x: 60,
      y: 250,
      activityId: RIDE_STEADY,
    });

    const pace = await GET(
      makeRequest("athlete/0/curves/pace?curves=r.2026-12-01.2026-12-31", cookie),
      ctx(["athlete", "0", "curves", "pace"]),
    );
    expect(pace.status).toBe(200);
    const paceBody = (await pace.json()) as {
      curves: { points: { x: number; y: number }[] }[];
    };
    expect(paceBody.curves[0]?.points.find((point) => point.x === 1000)?.y).toBe(240);

    // Other proxy resources still ask for a connection.
    const settings = await GET(
      makeRequest("athlete/0/sport-settings", cookie),
      ctx(["athlete", "0", "sport-settings"]),
    );
    expect(settings.status).toBe(409);
    expect(await settings.json()).toMatchObject({
      error: { code: "intervals_not_connected" },
    });

    // No intervals.icu or Garmin request was made.
    for (const call of fetchMock.mock.calls as unknown as [string][]) {
      expect(String(call[0]).startsWith(SUPABASE_URL)).toBe(true);
    }
  });

  it("merges uploaded file efforts into intervals.icu curves", async () => {
    installFetch();
    state.intervalsResponse = () =>
      json({
        list: [
          {
            id: "r.2026-12-01.2026-12-31",
            label: "December",
            days: 31,
            start_date_local: "2026-12-01",
            end_date_local: "2026-12-31",
            secs: [5, 60, 90],
            values: [300, 240, 230],
            activity_id: ["i1", "i2", "i3"],
          },
        ],
      });
    const cookie = await cookieFor({
      sid: "both-session-1234567890",
      account: true,
      apiKey: "test-api-key-123456",
      athleteId: "i12345",
    });

    const response = await GET(
      makeRequest(
        "athlete/0/curves/power?curves=r.2026-12-01.2026-12-31",
        cookie,
      ),
      ctx(["athlete", "0", "curves", "power"]),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      curves: {
        id: string;
        label: string;
        startDateLocal: string | null;
        endDateLocal: string | null;
        movingTimeSeconds: number | null;
        trainingLoad: number | null;
        points: { x: number; y: number; activityId: string | null }[];
      }[];
    };
    expect(body.curves).toHaveLength(1);
    const curve = body.curves[0]!;
    expect(curve).toMatchObject({
      id: "r.2026-12-01.2026-12-31",
      label: "December",
      movingTimeSeconds: 3600,
      trainingLoad: 50,
    });
    const byX = new Map(curve.points.map((point) => [point.x, point]));
    expect(byX.get(5)).toEqual({ x: 5, y: 300, activityId: "i1" });
    // The uploaded ride beats intervals.icu's 60 s effort.
    expect(byX.get(60)).toEqual({ x: 60, y: 250, activityId: RIDE_STEADY });
    expect(byX.get(90)).toEqual({ x: 90, y: 230, activityId: "i3" });
    expect(byX.get(10)).toEqual({ x: 10, y: 250, activityId: RIDE_STEADY });
  });

  it("falls back to uploaded files when intervals.icu fails", async () => {
    installFetch();
    state.intervalsResponse = () => json({ message: "boom" }, 500);
    const cookie = await cookieFor({
      sid: "failing-intervals-session",
      account: true,
      apiKey: "test-api-key-123456",
      athleteId: "i12345",
    });

    const response = await GET(
      makeRequest("athlete/0/curves/power?curves=all", cookie),
      ctx(["athlete", "0", "curves", "power"]),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      curves: { id: string; points: { x: number; y: number }[] }[];
    };
    expect(body.curves).toHaveLength(1);
    expect(body.curves[0]?.points.find((point) => point.x === 60)?.y).toBe(250);
  });

  it("adds uploaded file efforts to Garmin-only curves", async () => {
    installFetch();
    const cookie = await cookieFor({
      sid: "garmin-files-session-123456",
      account: true,
      garminApiKey: GARMIN_KEY,
    });

    const response = await GET(
      makeRequest(
        "athlete/0/curves/power?curves=r.2026-12-01.2026-12-31",
        cookie,
      ),
      ctx(["athlete", "0", "curves", "power"]),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      curves: {
        id: string;
        movingTimeSeconds: number | null;
        points: { x: number; y: number; activityId: string | null }[];
      }[];
    };
    expect(body.curves).toHaveLength(1);
    expect(body.curves[0]).toMatchObject({
      id: "r.2026-12-01.2026-12-31",
      movingTimeSeconds: 3600,
    });
    expect(body.curves[0]?.points.find((point) => point.x === 60)).toEqual({
      x: 60,
      y: 250,
      activityId: RIDE_STEADY,
    });
  });
});
