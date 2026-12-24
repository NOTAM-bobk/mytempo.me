import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, type NextResponse } from "next/server";
import {
  GET as stravaActivities,
} from "@/app/api/strava/activities/route";
import {
  POST as runStravaAutomations,
} from "@/app/api/strava/automations/run/route";
import { GET as stravaGear } from "@/app/api/strava/gear/route";
import { GET as stravaCallback } from "@/app/api/strava/oauth/callback/route";
import { GET as stravaStart } from "@/app/api/strava/oauth/start/route";
import { AUTOMATION_TEMPLATES, createRuleFromTemplate, type AutomationActions, type AutomationRule } from "@/lib/automation";
import {
  createSessionToken,
  readSessionToken,
  SESSION_COOKIE_NAME,
  type SessionInput,
  type SessionPayload,
} from "@/lib/session";
import {
  createStravaOAuthStateToken,
  readStravaOAuthStateToken,
  STRAVA_OAUTH_COOKIE,
} from "@/lib/strava/oauth-state";

const aiMock = vi.hoisted(() => ({ runAiAutomation: vi.fn() }));

vi.mock("@/lib/ai/automation", () => ({
  runAiAutomation: (input: unknown) => aiMock.runAiAutomation(input),
}));

let mockSession: SessionPayload | null = null;

vi.mock("@/lib/session-server", () => ({
  readSessionFromCookies: vi.fn(async () => mockSession),
}));

const ORIGIN = "http://localhost:3000";
const CLIENT_ID = "123456";
const CLIENT_SECRET = "strava-client-secret-1234567890";
const SCOPES = "read,profile:read_all,activity:read_all,activity:write";
const ACCESS_TOKEN = "strava-access-token-1234567890";
const REFRESH_TOKEN = "strava-refresh-token-1234567890";
const NOW = Math.floor(Date.now() / 1_000);
const TEST_ACCOUNT = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "sam@example.com",
  publicId: "Z2-ME234567",
  displayName: "Sam Lee",
  namePublic: true,
};

const AI_ENV_KEYS = [
  "AI_PROVIDER",
  "AI_API_KEY",
  "AI_BASE_URL",
  "AI_MODEL",
  "OPENAI_API_KEY",
  "GEMINI_API_KEY",
  "GOOGLE_AI_API_KEY",
  "GOOGLE_API_KEY",
  "GROQ_API_KEY",
  "OPENROUTER_API_KEY",
  "XAI_API_KEY",
  "MISTRAL_API_KEY",
  "DEEPSEEK_API_KEY",
  "TOGETHER_API_KEY",
  "CEREBRAS_API_KEY",
];

beforeEach(() => {
  mockSession = null;
  aiMock.runAiAutomation.mockReset();
  vi.stubEnv("STRAVA_CLIENT_ID", CLIENT_ID);
  vi.stubEnv("STRAVA_CLIENT_SECRET", CLIENT_SECRET);
  vi.stubEnv("STRAVA_REDIRECT_URI", "");
  for (const key of AI_ENV_KEYS) vi.stubEnv(key, "");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const ALL_OFF: AutomationActions = {
  autoName: false,
  autoDescription: false,
  addTag: false,
  tag: "",
  recap: false,
  autoShoe: false,
  shoeId: "",
  shoeName: "",
  markCommute: false,
  markTrainer: false,
  changeType: false,
  sportType: "",
  addPlanned: false,
  planName: "",
  planSport: "Run",
  planDescription: "",
  planDurationMinutes: 45,
  planDistanceKm: 0,
  planLoad: 0,
  planTime: "07:00",
  planDayOffset: 0,
};

function activityRule(overrides: Partial<AutomationRule> = {}): AutomationRule {
  return {
    ...createRuleFromTemplate(AUTOMATION_TEMPLATES[0]!, "rule-1"),
    trigger: { type: "activity" },
    sports: ["run"],
    enabled: true,
    ...overrides,
  };
}

async function stravaSessionInput(
  overrides: Partial<SessionInput> = {},
): Promise<SessionInput> {
  return {
    stravaAccessToken: ACCESS_TOKEN,
    stravaRefreshToken: REFRESH_TOKEN,
    stravaExpiresAt: NOW + 3_600,
    stravaAthleteId: "12345678",
    stravaAthleteName: "Sam Lee",
    stravaConnectedAt: NOW - 86_400,
    stravaScope: SCOPES,
    ...overrides,
  };
}

async function makeSession(
  overrides: Partial<SessionInput> = {},
): Promise<SessionPayload> {
  const token = await createSessionToken(await stravaSessionInput(overrides));
  const session = await readSessionToken(token);
  if (!session) throw new Error("Could not build test session");
  return session;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

type FetchCall = {
  url: string;
  method: string;
  body: string | null;
  headers: Record<string, string>;
};

function installFetch(
  handler: (call: FetchCall) => Response | Promise<Response>,
) {
  const mock = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      const method = (init?.method ?? "GET").toUpperCase();
      const body = typeof init?.body === "string" ? init.body : null;
      const headers: Record<string, string> = {};
      if (init?.headers instanceof Headers) {
        init.headers.forEach((value, key) => {
          headers[key.toLowerCase()] = value;
        });
      } else if (Array.isArray(init?.headers)) {
        for (const [key, value] of init.headers) {
          headers[key.toLowerCase()] = value;
        }
      } else if (init?.headers) {
        for (const [key, value] of Object.entries(init.headers)) {
          headers[key.toLowerCase()] = String(value);
        }
      }
      return handler({ url, method, body, headers });
    },
  );
  vi.stubGlobal("fetch", mock);
  return mock;
}

function setCookie(response: Response, name: string): string | null {
  return (response as NextResponse).cookies.get(name)?.value ?? null;
}

function rawActivity(
  minutesAgo: number,
  overrides: Record<string, unknown> = {},
) {
  const start = new Date(Date.now() - minutesAgo * 60_000);
  return {
    id: 9001,
    name: "Evening Run",
    distance: 6000,
    moving_time: 1800,
    elapsed_time: 1900,
    type: "Run",
    sport_type: "Run",
    start_date: start.toISOString(),
    start_date_local: start.toISOString().slice(0, 19),
    average_speed: 3.33,
    average_heartrate: 148,
    suffer_score: 44,
    private: false,
    trainer: false,
    commute: false,
    manual: false,
    athlete: { id: 12345678, email: "hidden@example.com" },
    map: { summary_polyline: "hidden-polyline" },
    ...overrides,
  };
}

function runRequest(body: unknown, headers: Record<string, string> = {}) {
  return new NextRequest(`${ORIGIN}/api/strava/automations/run`, {
    method: "POST",
    headers: {
      host: "localhost:3000",
      origin: ORIGIN,
      "content-type": "application/json",
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

describe("Strava OAuth routes", () => {
  it("redirects to Strava with the right parameters and sets the state cookie", async () => {
    mockSession = await makeSession({ account: TEST_ACCOUNT });
    const response = await stravaStart(
      new NextRequest(`${ORIGIN}/api/strava/oauth/start?returnTo=/settings`, {
        headers: { host: "localhost:3000" },
      }),
    );
    expect(response.status).toBe(302);
    const location = new URL(response.headers.get("location")!);
    expect(location.origin + location.pathname).toBe(
      "https://www.strava.com/oauth/authorize",
    );
    expect(location.searchParams.get("client_id")).toBe(CLIENT_ID);
    expect(location.searchParams.get("redirect_uri")).toBe(
      "http://localhost:3000/api/strava/oauth/callback",
    );
    expect(location.searchParams.get("response_type")).toBe("code");
    expect(location.searchParams.get("scope")).toBe(SCOPES);
    const state = location.searchParams.get("state");
    const pending = await readStravaOAuthStateToken(
      setCookie(response, STRAVA_OAUTH_COOKIE),
    );
    expect(pending?.returnTo).toBe("/settings");
    expect(pending?.state).toBe(state);
  });

  it("handles missing config, demo sessions, and unknown return paths", async () => {
    mockSession = await makeSession({ account: TEST_ACCOUNT });
    vi.stubEnv("STRAVA_CLIENT_SECRET", "");
    const noConfig = await stravaStart(
      new NextRequest(`${ORIGIN}/api/strava/oauth/start`, {
        headers: { host: "localhost:3000" },
      }),
    );
    expect(noConfig.status).toBe(303);
    expect(noConfig.headers.get("location")).toBe(
      `${ORIGIN}/automation?strava=error&reason=config`,
    );

    vi.stubEnv("STRAVA_CLIENT_SECRET", CLIENT_SECRET);
    mockSession = await readSessionToken(await createSessionToken({ demo: true }));
    const demo = await stravaStart(
      new NextRequest(`${ORIGIN}/api/strava/oauth/start?returnTo=/settings`, {
        headers: { host: "localhost:3000" },
      }),
    );
    expect(demo.headers.get("location")).toBe(
      `${ORIGIN}/settings?strava=error&reason=demo`,
    );

    mockSession = await makeSession();
    const noAccount = await stravaStart(
      new NextRequest(`${ORIGIN}/api/strava/oauth/start?returnTo=/settings`, {
        headers: { host: "localhost:3000" },
      }),
    );
    expect(noAccount.status).toBe(303);
    expect(noAccount.headers.get("location")).toBe(
      `${ORIGIN}/settings?strava=error&reason=account`,
    );

    mockSession = await makeSession({ account: TEST_ACCOUNT });
    const unknown = await stravaStart(
      new NextRequest(
        `${ORIGIN}/api/strava/oauth/start?returnTo=https://evil.example`,
        { headers: { host: "localhost:3000" } },
      ),
    );
    expect(unknown.status).toBe(302);
    expect(unknown.headers.get("location")).toContain(
      "https://www.strava.com/oauth/authorize",
    );

    mockSession = null;
    const anonymous = await stravaStart(
      new NextRequest(`${ORIGIN}/api/strava/oauth/start`, {
        headers: { host: "localhost:3000" },
      }),
    );
    expect(anonymous.status).toBe(303);
    expect(anonymous.headers.get("location")).toBe(`${ORIGIN}/`);
  });

  it("stores the Strava connection from the callback and clears the state cookie", async () => {
    mockSession = await makeSession();
    const fetchMock = installFetch(({ url }) => {
      if (url === "https://www.strava.com/oauth/token") {
        return jsonResponse({
          access_token: "fresh-strava-access-123456",
          refresh_token: "fresh-strava-refresh-123456",
          expires_at: NOW + 21_600,
          scope: SCOPES,
          athlete: { id: 777001, firstname: "Sam", lastname: "Lee" },
        });
      }
      return jsonResponse({ message: "unexpected" }, 500);
    });

    const state = "callback-state-1234567890";
    const stateToken = await createStravaOAuthStateToken({
      state,
      returnTo: "/automation",
    });
    const response = await stravaCallback(
      new NextRequest(
        `${ORIGIN}/api/strava/oauth/callback?code=auth-code-123&state=${state}&scope=${encodeURIComponent(SCOPES)}`,
        {
          headers: {
            host: "localhost:3000",
            cookie: `${STRAVA_OAUTH_COOKIE}=${stateToken}`,
          },
        },
      ),
    );

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(
      `${ORIGIN}/automation?strava=connected`,
    );
    expect(setCookie(response, STRAVA_OAUTH_COOKIE)).toBe("");

    const sessionToken = setCookie(response, SESSION_COOKIE_NAME);
    expect(sessionToken).toBeTruthy();
    const session = await readSessionToken(sessionToken);
    expect(session).toMatchObject({
      stravaAccessToken: "fresh-strava-access-123456",
      stravaRefreshToken: "fresh-strava-refresh-123456",
      stravaExpiresAt: NOW + 21_600,
      stravaAthleteId: "777001",
      stravaAthleteName: "Sam Lee",
      stravaScope: SCOPES,
    });
    expect(session?.stravaConnectedAt).toBeGreaterThanOrEqual(NOW - 1);

    const tokenCall = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(tokenCall[0]).toBe("https://www.strava.com/oauth/token");
    const form = new URLSearchParams(String(tokenCall[1].body));
    expect(form.get("grant_type")).toBe("authorization_code");
    expect(form.get("code")).toBe("auth-code-123");
    expect(form.get("client_id")).toBe(CLIENT_ID);
    expect(form.get("client_secret")).toBe(CLIENT_SECRET);
  });

  it("reports denied, mismatched state, and missing scope without saving tokens", async () => {
    mockSession = await makeSession();
    const denied = await stravaCallback(
      new NextRequest(
        `${ORIGIN}/api/strava/oauth/callback?error=access_denied`,
        { headers: { host: "localhost:3000" } },
      ),
    );
    expect(denied.headers.get("location")).toBe(
      `${ORIGIN}/automation?strava=error&reason=denied`,
    );
    expect(setCookie(denied, SESSION_COOKIE_NAME)).toBeNull();

    const stateToken = await createStravaOAuthStateToken({
      state: "expected-state-1234567890",
      returnTo: "/settings",
    });
    const mismatch = await stravaCallback(
      new NextRequest(
        `${ORIGIN}/api/strava/oauth/callback?code=abc&state=wrong-state`,
        {
          headers: {
            host: "localhost:3000",
            cookie: `${STRAVA_OAUTH_COOKIE}=${stateToken}`,
          },
        },
      ),
    );
    expect(mismatch.headers.get("location")).toBe(
      `${ORIGIN}/settings?strava=error&reason=state`,
    );
    expect(setCookie(mismatch, SESSION_COOKIE_NAME)).toBeNull();

    const state = "scope-state-1234567890";
    const scopeCookie = await createStravaOAuthStateToken({
      state,
      returnTo: "/automation",
    });
    installFetch(() =>
      jsonResponse({
        access_token: "fresh-strava-access-123456",
        refresh_token: "fresh-strava-refresh-123456",
        expires_at: NOW + 21_600,
        scope: "read,activity:read",
        athlete: { id: 777001, firstname: "Sam", lastname: "Lee" },
      }),
    );
    const noWrite = await stravaCallback(
      new NextRequest(
        `${ORIGIN}/api/strava/oauth/callback?code=abc&state=${state}`,
        {
          headers: {
            host: "localhost:3000",
            cookie: `${STRAVA_OAUTH_COOKIE}=${scopeCookie}`,
          },
        },
      ),
    );
    expect(noWrite.headers.get("location")).toBe(
      `${ORIGIN}/automation?strava=error&reason=scope`,
    );
    expect(setCookie(noWrite, SESSION_COOKIE_NAME)).toBeNull();
  });

  it("maps a rejected authorization code to an auth error", async () => {
    mockSession = await makeSession();
    installFetch(() => jsonResponse({ message: "Bad Request" }, 400));
    const state = "rejected-state-1234567890";
    const stateToken = await createStravaOAuthStateToken({
      state,
      returnTo: "/automation",
    });
    const response = await stravaCallback(
      new NextRequest(
        `${ORIGIN}/api/strava/oauth/callback?code=expired&state=${state}`,
        {
          headers: {
            host: "localhost:3000",
            cookie: `${STRAVA_OAUTH_COOKIE}=${stateToken}`,
          },
        },
      ),
    );
    expect(response.headers.get("location")).toBe(
      `${ORIGIN}/automation?strava=error&reason=auth`,
    );
    expect(setCookie(response, STRAVA_OAUTH_COOKIE)).toBe("");
  });
});

describe("Strava data routes", () => {
  it("returns allowlisted shoes and bikes for the rule editor", async () => {
    mockSession = await makeSession();
    const fetchMock = installFetch(({ url, headers }) => {
      expect(url).toBe("https://www.strava.com/api/v3/athlete");
      expect(headers.authorization).toBe(`Bearer ${ACCESS_TOKEN}`);
      return jsonResponse({
        id: 12345678,
        firstname: "Sam",
        lastname: "Lee",
        email: "sam@example.com",
        shoes: [
          { id: "g2", name: "Daily Trainer", primary: false, distance: 1000 },
          { id: "g1", name: "Race Shoe", primary: true, distance: 500 },
        ],
        bikes: [{ id: "b1", name: "Road Bike", primary: false }],
      });
    });

    const response = await stravaGear();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = (await response.json()) as Record<string, unknown>;
    expect(body).toEqual({
      athlete: { id: "12345678", name: "Sam Lee" },
      shoes: [
        { id: "g1", name: "Race Shoe", primary: true, distanceMeters: 500 },
        { id: "g2", name: "Daily Trainer", primary: false, distanceMeters: 1000 },
      ],
      bikes: [{ id: "b1", name: "Road Bike", primary: false, distanceMeters: null }],
    });
    expect(JSON.stringify(body)).not.toContain("sam@example.com");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rejects gear and activity reads when Strava is not connected", async () => {
    mockSession = await readSessionToken(
      await createSessionToken({
        apiKey: "test-api-key-123456",
        athleteId: "i12345",
      }),
    );
    const gear = await stravaGear();
    expect(gear.status).toBe(409);
    expect((await gear.json()).error.code).toBe("strava_not_connected");

    const activities = await stravaActivities(
      new NextRequest(`${ORIGIN}/api/strava/activities`),
    );
    expect(activities.status).toBe(409);
  });

  it("lists recent Strava activities newest first with an allowlisted shape", async () => {
    mockSession = await makeSession();
    let requestedAfter = 0;
    const fetchMock = installFetch(({ url }) => {
      const parsed = new URL(url);
      expect(parsed.origin + parsed.pathname).toBe(
        "https://www.strava.com/api/v3/athlete/activities",
      );
      expect(parsed.searchParams.get("per_page")).toBe("100");
      requestedAfter = Number(parsed.searchParams.get("after"));
      return jsonResponse([
        rawActivity(30, { id: 9001, name: "Newer Run" }),
        rawActivity(90, { id: 9002, name: "Older Ride", sport_type: "Ride", type: "Ride" }),
      ]);
    });

    const response = await stravaActivities(
      new NextRequest(`${ORIGIN}/api/strava/activities?days=7`),
    );
    expect(response.status).toBe(200);
    expect(requestedAfter).toBeGreaterThanOrEqual(NOW - 7 * 86_400 - 5);
    expect(requestedAfter).toBeLessThanOrEqual(NOW - 7 * 86_400 + 5);
    const body = (await response.json()) as {
      activities: Array<Record<string, unknown>>;
    };
    expect(body.activities.map((item) => item.id)).toEqual(["9001", "9002"]);
    expect(body.activities[0]).toMatchObject({
      name: "Newer Run",
      sportType: "Run",
      distanceMeters: 6000,
      averageHeartRate: 148,
    });
    expect(JSON.stringify(body)).not.toContain("hidden@example.com");
    expect(JSON.stringify(body)).not.toContain("hidden-polyline");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("refreshes an expiring token and reissues the session cookie", async () => {
    mockSession = await makeSession({
      apiKey: "test-api-key-123456",
      athleteId: "i12345",
      stravaExpiresAt: NOW + 60,
    });
    const calls: FetchCall[] = [];
    installFetch((call) => {
      calls.push(call);
      if (call.url === "https://www.strava.com/oauth/token") {
        return jsonResponse({
          access_token: "rotated-access-token-123456",
          refresh_token: "rotated-refresh-token-123456",
          expires_at: NOW + 21_600,
          scope: SCOPES,
        });
      }
      return jsonResponse([rawActivity(30)]);
    });

    const response = await stravaActivities(
      new NextRequest(`${ORIGIN}/api/strava/activities`),
    );
    expect(response.status).toBe(200);
    const tokenCall = calls.find((call) => call.url.includes("/oauth/token"));
    expect(tokenCall?.method).toBe("POST");
    const form = new URLSearchParams(tokenCall?.body ?? "");
    expect(form.get("grant_type")).toBe("refresh_token");
    expect(form.get("refresh_token")).toBe(REFRESH_TOKEN);
    const apiCall = calls.find((call) => call.url.includes("/athlete/activities"));
    expect(apiCall?.headers.authorization).toBe(
      "Bearer rotated-access-token-123456",
    );

    const session = await readSessionToken(setCookie(response, SESSION_COOKIE_NAME));
    expect(session).toMatchObject({
      apiKey: "test-api-key-123456",
      athleteId: "i12345",
      stravaAccessToken: "rotated-access-token-123456",
      stravaRefreshToken: "rotated-refresh-token-123456",
      stravaExpiresAt: NOW + 21_600,
      stravaAthleteId: "12345678",
      stravaAthleteName: "Sam Lee",
    });
  });

  it("clears the Strava connection on a 401 and keeps other accounts", async () => {
    mockSession = await makeSession({
      apiKey: "test-api-key-123456",
      athleteId: "i12345",
    });
    installFetch(() =>
      jsonResponse({ message: "Authorization Error", errors: [] }, 401),
    );

    const response = await stravaActivities(
      new NextRequest(`${ORIGIN}/api/strava/activities`),
    );
    expect(response.status).toBe(401);
    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe("strava_reauth_required");
    const session = await readSessionToken(setCookie(response, SESSION_COOKIE_NAME));
    expect(session).toMatchObject({
      apiKey: "test-api-key-123456",
      athleteId: "i12345",
    });
    expect(session?.stravaAccessToken).toBeUndefined();
    expect(session?.stravaRefreshToken).toBeUndefined();
  });

  it("clears the session cookie when a Strava-only session gets a 401", async () => {
    mockSession = await makeSession();
    installFetch(() => jsonResponse({ message: "Unauthorized" }, 401));
    const response = await stravaActivities(
      new NextRequest(`${ORIGIN}/api/strava/activities`),
    );
    expect(response.status).toBe(401);
    const cleared = setCookie(response, SESSION_COOKIE_NAME);
    expect(cleared).toBe("");
  });

  it("falls back to a still-valid access token when a refresh fails", async () => {
    mockSession = await makeSession({ stravaExpiresAt: NOW + 60 });
    installFetch((call) => {
      if (call.url === "https://www.strava.com/oauth/token") {
        return jsonResponse({ message: "Server Error" }, 500);
      }
      return jsonResponse([rawActivity(30)]);
    });

    const response = await stravaActivities(
      new NextRequest(`${ORIGIN}/api/strava/activities`),
    );
    expect(response.status).toBe(200);
    expect(setCookie(response, SESSION_COOKIE_NAME)).toBeNull();
  });

  it("keeps the Strava connection when a token refresh fails with a server error", async () => {
    mockSession = await makeSession({
      apiKey: "test-api-key-123456",
      athleteId: "i12345",
      stravaExpiresAt: NOW - 10,
    });
    const calls: FetchCall[] = [];
    installFetch((call) => {
      calls.push(call);
      if (call.url === "https://www.strava.com/oauth/token") {
        return jsonResponse({ message: "Server Error" }, 500);
      }
      return jsonResponse([]);
    });

    const response = await stravaActivities(
      new NextRequest(`${ORIGIN}/api/strava/activities`),
    );
    expect(response.status).toBe(502);
    expect((await response.json()).error.code).toBe("upstream_error");
    expect(setCookie(response, SESSION_COOKIE_NAME)).toBeNull();
    expect(
      calls.some((call) => call.url.includes("/athlete/activities")),
    ).toBe(false);
  });

  it("clears the connection only when the token endpoint rejects the refresh token", async () => {
    mockSession = await makeSession({ stravaExpiresAt: NOW + 60 });
    installFetch((call) => {
      if (call.url === "https://www.strava.com/oauth/token") {
        return jsonResponse({ message: "Bad Request" }, 400);
      }
      return jsonResponse([]);
    });

    const response = await stravaActivities(
      new NextRequest(`${ORIGIN}/api/strava/activities`),
    );
    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe("strava_reauth_required");
    expect(setCookie(response, SESSION_COOKIE_NAME)).toBe("");
  });

  it("passes through Strava rate limits with Retry-After", async () => {
    mockSession = await makeSession();
    installFetch(() => jsonResponse({ message: "Rate Limit Exceeded" }, 429));
    const response = await stravaActivities(
      new NextRequest(`${ORIGIN}/api/strava/activities`),
    );
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("60");
    expect((await response.json()).error.code).toBe("rate_limited");
  });
});

describe("POST /api/strava/automations/run", () => {
  it("rejects cross-origin, demo, and non-Strava sessions before calling Strava", async () => {
    const fetchMock = installFetch(() => jsonResponse({ message: "no" }, 500));
    mockSession = await makeSession();
    const body = {
      rules: [activityRule()],
      since: NOW - 3_600,
      units: "metric",
    };

    const crossOrigin = await runStravaAutomations(
      runRequest(body, { origin: "https://evil.example" }),
    );
    expect(crossOrigin.status).toBe(403);
    expect((await crossOrigin.json()).error.code).toBe("forbidden");

    mockSession = await readSessionToken(await createSessionToken({ demo: true }));
    const demo = await runStravaAutomations(runRequest(body));
    expect(demo.status).toBe(403);
    expect((await demo.json()).error.code).toBe("demo_read_only");

    mockSession = await readSessionToken(
      await createSessionToken({
        apiKey: "test-api-key-123456",
        athleteId: "i12345",
      }),
    );
    const noStrava = await runStravaAutomations(runRequest(body));
    expect(noStrava.status).toBe(409);
    expect((await noStrava.json()).error.code).toBe("strava_not_connected");

    mockSession = await makeSession();
    const invalid = await runStravaAutomations(
      runRequest({ ...body, units: "miles" }),
    );
    expect(invalid.status).toBe(400);
    expect((await invalid.json()).error.code).toBe("validation_error");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("renames, describes, and tags a matching activity with AI results", async () => {
    mockSession = await makeSession({ aiApiKey: "test-ai-key-123456" });
    aiMock.runAiAutomation.mockResolvedValue({
      name: "Dawn 5K",
      description: "Easy shakeout.",
      tag: "#easy",
      demo: false,
    });

    const calls: FetchCall[] = [];
    const matching = rawActivity(30, { id: 9001 });
    const skipped = rawActivity(30, { id: 9002 });
    const tooOld = rawActivity(120, { id: 9003 });
    const ride = rawActivity(30, {
      id: 9004,
      sport_type: "Ride",
      type: "Ride",
    });
    installFetch((call) => {
      calls.push(call);
      if (call.url.startsWith("https://www.strava.com/api/v3/athlete/activities")) {
        return jsonResponse([matching, skipped, tooOld, ride]);
      }
      if (call.method === "PUT" && call.url.endsWith("/activities/9001")) {
        return jsonResponse({
          ...matching,
          ...(JSON.parse(call.body ?? "{}") as Record<string, unknown>),
        });
      }
      return jsonResponse({ message: "unexpected" }, 500);
    });

    const rule = activityRule({
      name: "AI name",
      actions: {
        ...ALL_OFF,
        autoName: true,
        autoDescription: true,
        addTag: true,
        tag: "easy",
      },
      instruction: "Name and describe the run.",
    });
    const response = await runStravaAutomations(
      runRequest({
        rules: [rule],
        since: NOW - 3_600,
        skipActivityIds: ["9002"],
        units: "metric",
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = await response.json();
    expect(body).toMatchObject({
      scanned: 1,
      hasMore: false,
      results: [
        {
          activityId: "9001",
          activityName: "Evening Run",
          status: "updated",
          ruleNames: ["AI name"],
          applied: {
            name: "Dawn 5K",
            description: "Easy shakeout.\n\n#easy\n\nedited by zone2.fyi",
          },
          messages: [],
        },
      ],
    });
    expect(typeof body.checkedAt).toBe("number");

    expect(aiMock.runAiAutomation).toHaveBeenCalledTimes(1);
    const aiInput = aiMock.runAiAutomation.mock.calls[0]?.[0] as Record<
      string,
      unknown
    >;
    expect(aiInput).toMatchObject({
      units: "metric",
      activity: expect.objectContaining({ id: "9001", name: "Evening Run" }),
      rule: expect.objectContaining({ name: "AI name" }),
      session: mockSession,
    });

    const puts = calls.filter((call) => call.method === "PUT");
    expect(puts).toHaveLength(1);
    expect(puts[0]?.url).toBe(
      "https://www.strava.com/api/v3/activities/9001",
    );
    expect(puts[0]?.headers.authorization).toBe(`Bearer ${ACCESS_TOKEN}`);
    expect(JSON.parse(puts[0]?.body ?? "{}")).toEqual({
      name: "Dawn 5K",
      description: "Easy shakeout.\n\n#easy\n\nedited by zone2.fyi",
    });
    expect(calls.some((call) => call.url.includes("/activities/9002"))).toBe(false);
    expect(calls.some((call) => call.url.includes("/activities/9003"))).toBe(false);
    expect(calls.some((call) => call.url.includes("/activities/9004"))).toBe(false);
  });

  it("assigns gear and adds the credit for a shoe rule without an AI key or AI call", async () => {
    mockSession = await makeSession();
    const ride = rawActivity(30, {
      id: 9101,
      name: "Commute Spin",
      sport_type: "Ride",
      type: "Ride",
    });
    const calls: FetchCall[] = [];
    installFetch((call) => {
      calls.push(call);
      if (call.url.startsWith("https://www.strava.com/api/v3/athlete/activities")) {
        return jsonResponse([ride]);
      }
      if (call.method === "GET" && call.url.endsWith("/activities/9101")) {
        return jsonResponse({ ...ride, description: "Old note." });
      }
      if (call.method === "PUT" && call.url.endsWith("/activities/9101")) {
        return jsonResponse({
          ...ride,
          ...(JSON.parse(call.body ?? "{}") as Record<string, unknown>),
        });
      }
      return jsonResponse({ message: "unexpected" }, 500);
    });

    const rule = activityRule({
      name: "Bike gear",
      sports: ["ride"],
      actions: {
        ...ALL_OFF,
        autoShoe: true,
        shoeId: "bike123",
        shoeName: "Road Bike",
      },
    });
    const response = await runStravaAutomations(
      runRequest({ rules: [rule], since: NOW - 3_600, units: "metric" }),
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.results).toEqual([
      expect.objectContaining({
        activityId: "9101",
        status: "updated",
        applied: {
          gearId: "bike123",
          gearName: "Road Bike",
          description: "Old note.\n\nedited by zone2.fyi",
        },
        messages: [],
      }),
    ]);
    expect(aiMock.runAiAutomation).not.toHaveBeenCalled();
    const puts = calls.filter((call) => call.method === "PUT");
    expect(puts).toHaveLength(1);
    expect(JSON.parse(puts[0]?.body ?? "{}")).toEqual({
      gear_id: "bike123",
      description: "Old note.\n\nedited by zone2.fyi",
    });
    expect(calls.some((call) => call.url.includes("/activities/9101") && call.method === "GET")).toBe(true);
  });

  it("adds a tag hashtag to the existing description when no description action is on", async () => {
    mockSession = await makeSession({ aiApiKey: "test-ai-key-123456" });
    aiMock.runAiAutomation.mockResolvedValue({
      tag: "#commute",
      demo: false,
    });
    const activity = rawActivity(30, { id: 9201, name: "Morning Spin" });
    const calls: FetchCall[] = [];
    installFetch((call) => {
      calls.push(call);
      if (call.url.startsWith("https://www.strava.com/api/v3/athlete/activities")) {
        return jsonResponse([activity]);
      }
      if (call.method === "GET" && call.url.endsWith("/activities/9201")) {
        return jsonResponse({ ...activity, description: "Easy spin." });
      }
      if (call.method === "PUT" && call.url.endsWith("/activities/9201")) {
        return jsonResponse({
          ...activity,
          ...(JSON.parse(call.body ?? "{}") as Record<string, unknown>),
        });
      }
      return jsonResponse({ message: "unexpected" }, 500);
    });

    const rule = activityRule({
      name: "Tag rides",
      sports: [],
      actions: { ...ALL_OFF, addTag: true, tag: "commute" },
    });
    const response = await runStravaAutomations(
      runRequest({ rules: [rule], since: NOW - 3_600, units: "metric" }),
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.results[0]).toMatchObject({
      activityId: "9201",
      status: "updated",
      applied: {
        description: "Easy spin.\n\n#commute\n\nedited by zone2.fyi",
      },
    });
    const put = calls.find((call) => call.method === "PUT");
    expect(JSON.parse(put?.body ?? "{}")).toEqual({
      description: "Easy spin.\n\n#commute\n\nedited by zone2.fyi",
    });
  });

  it("adds the credit when the tag is already in the description", async () => {
    mockSession = await makeSession({ aiApiKey: "test-ai-key-123456" });
    aiMock.runAiAutomation.mockResolvedValue({
      tag: "#commute",
      demo: false,
    });
    const activity = rawActivity(30, { id: 9202, name: "Morning Spin" });
    const calls: FetchCall[] = [];
    installFetch((call) => {
      calls.push(call);
      if (call.url.startsWith("https://www.strava.com/api/v3/athlete/activities")) {
        return jsonResponse([activity]);
      }
      if (call.method === "GET" && call.url.endsWith("/activities/9202")) {
        return jsonResponse({ ...activity, description: "Easy spin. #commute" });
      }
      if (call.method === "PUT" && call.url.endsWith("/activities/9202")) {
        return jsonResponse({
          ...activity,
          ...(JSON.parse(call.body ?? "{}") as Record<string, unknown>),
        });
      }
      return jsonResponse({ message: "unexpected" }, 500);
    });

    const rule = activityRule({
      name: "Tag rides",
      sports: [],
      actions: { ...ALL_OFF, addTag: true, tag: "commute" },
    });
    const response = await runStravaAutomations(
      runRequest({ rules: [rule], since: NOW - 3_600, units: "metric" }),
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.results[0]).toMatchObject({
      activityId: "9202",
      status: "updated",
      applied: { description: "Easy spin. #commute\n\nedited by zone2.fyi" },
    });
    const put = calls.find((call) => call.method === "PUT");
    expect(JSON.parse(put?.body ?? "{}")).toEqual({
      description: "Easy spin. #commute\n\nedited by zone2.fyi",
    });
  });

  it("skips an activity that already has the tag and the credit", async () => {
    mockSession = await makeSession({ aiApiKey: "test-ai-key-123456" });
    aiMock.runAiAutomation.mockResolvedValue({
      tag: "#commute",
      demo: false,
    });
    const activity = rawActivity(30, { id: 9203, name: "Morning Spin" });
    const calls: FetchCall[] = [];
    installFetch((call) => {
      calls.push(call);
      if (call.url.startsWith("https://www.strava.com/api/v3/athlete/activities")) {
        return jsonResponse([activity]);
      }
      if (call.method === "GET" && call.url.endsWith("/activities/9203")) {
        return jsonResponse({
          ...activity,
          description: "Easy spin. #commute\n\nedited by zone2.fyi",
        });
      }
      return jsonResponse({ message: "unexpected" }, 500);
    });

    const rule = activityRule({
      name: "Tag rides",
      sports: [],
      actions: { ...ALL_OFF, addTag: true, tag: "commute" },
    });
    const response = await runStravaAutomations(
      runRequest({ rules: [rule], since: NOW - 3_600, units: "metric" }),
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.results[0]).toMatchObject({
      activityId: "9203",
      status: "skipped",
      applied: {},
      messages: ["No changes needed."],
    });
    expect(calls.filter((call) => call.method === "PUT")).toHaveLength(0);
  });

  it("returns 409 when AI actions are on but no AI key is configured", async () => {
    mockSession = await makeSession();
    const fetchMock = installFetch(() => jsonResponse([], 200));
    const response = await runStravaAutomations(
      runRequest({
        rules: [activityRule()],
        since: NOW - 3_600,
        units: "metric",
      }),
    );
    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe("ai_not_configured");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("leaves activities that started before a rule was saved alone", async () => {
    mockSession = await makeSession();
    const older = rawActivity(40, { id: 9501, name: "Earlier Run" });
    const newer = rawActivity(5, { id: 9502, name: "Fresh Run" });
    const calls: FetchCall[] = [];
    installFetch((call) => {
      calls.push(call);
      if (call.url.startsWith("https://www.strava.com/api/v3/athlete/activities")) {
        return jsonResponse([newer, older]);
      }
      if (call.method === "GET" && call.url.endsWith("/activities/9502")) {
        return jsonResponse({ ...newer, description: "Fresh note." });
      }
      if (call.method === "PUT") {
        return jsonResponse(newer);
      }
      return jsonResponse({ message: "unexpected" }, 500);
    });

    const rule = activityRule({
      name: "Race shoes",
      actions: {
        ...ALL_OFF,
        autoShoe: true,
        shoeId: "g1234567",
        shoeName: "Race Shoe",
      },
    });
    const response = await runStravaAutomations(
      runRequest({
        rules: [rule],
        since: NOW - 3_600,
        ruleSince: { "rule-1": NOW - 600 },
        units: "metric",
      }),
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.results).toEqual([
      expect.objectContaining({ activityId: "9502", status: "updated" }),
    ]);
    const puts = calls.filter((call) => call.method === "PUT");
    expect(puts).toHaveLength(1);
    expect(puts[0]?.url).toBe(
      "https://www.strava.com/api/v3/activities/9502",
    );
  });

  it("marks more work as pending when more than eight activities match", async () => {
    mockSession = await makeSession();
    const activities = Array.from({ length: 9 }, (_, index) =>
      rawActivity(30 + index, {
        id: 9300 + index,
        name: `Run ${index + 1}`,
      }),
    );
    const calls: FetchCall[] = [];
    installFetch((call) => {
      calls.push(call);
      if (call.url.startsWith("https://www.strava.com/api/v3/athlete/activities")) {
        return jsonResponse(activities);
      }
      if (call.method === "GET" && call.url.includes("/activities/")) {
        return jsonResponse({ ...rawActivity(30), description: "Note." });
      }
      if (call.method === "PUT") {
        return jsonResponse(rawActivity(30));
      }
      return jsonResponse({ message: "unexpected" }, 500);
    });

    const rule = activityRule({
      name: "Race shoes",
      actions: {
        ...ALL_OFF,
        autoShoe: true,
        shoeId: "g1234567",
        shoeName: "Race Shoe",
      },
    });
    const response = await runStravaAutomations(
      runRequest({ rules: [rule], since: NOW - 3_600, units: "metric" }),
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.scanned).toBe(9);
    expect(body.hasMore).toBe(true);
    expect(body.results).toHaveLength(8);
    expect(calls.filter((call) => call.method === "PUT")).toHaveLength(8);
    // Oldest matching activities are updated first; the newest waits for
    // the next check when hasMore is true.
    expect(
      body.results.map((result: { activityId: string }) => result.activityId),
    ).toEqual([
      "9308",
      "9307",
      "9306",
      "9305",
      "9304",
      "9303",
      "9302",
      "9301",
    ]);
  });

  it("reports a failed AI call per activity without stopping the run", async () => {
    mockSession = await makeSession({ aiApiKey: "test-ai-key-123456" });
    aiMock.runAiAutomation.mockRejectedValue(new Error("AI is down"));
    installFetch(() => jsonResponse([rawActivity(30, { id: 9401 })]));
    const rule = activityRule({
      name: "AI name",
      actions: { ...ALL_OFF, autoName: true },
    });
    const response = await runStravaAutomations(
      runRequest({ rules: [rule], since: NOW - 3_600, units: "metric" }),
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.results[0]).toMatchObject({
      activityId: "9401",
      status: "failed",
      applied: {},
    });
    expect(body.results[0].messages[0]).toContain("AI name");
  });

  it("returns no results when there are no active activity rules", async () => {
    mockSession = await makeSession();
    const fetchMock = installFetch(() => jsonResponse([], 200));
    const response = await runStravaAutomations(
      runRequest({
        rules: [activityRule({ enabled: false })],
        since: NOW - 3_600,
        units: "metric",
      }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      scanned: 0,
      hasMore: false,
      results: [],
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("maps a Strava rate limit to a 429 with Retry-After", async () => {
    mockSession = await makeSession();
    installFetch(() => jsonResponse({ message: "Rate Limit Exceeded" }, 429));
    const rule = activityRule({
      name: "Race shoes",
      actions: {
        ...ALL_OFF,
        autoShoe: true,
        shoeId: "g1234567",
        shoeName: "Race Shoe",
      },
    });
    const response = await runStravaAutomations(
      runRequest({ rules: [rule], since: NOW - 3_600, units: "metric" }),
    );
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("60");
    expect((await response.json()).error.code).toBe("rate_limited");
  });
});
