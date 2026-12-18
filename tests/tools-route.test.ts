import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "@/app/api/intervals/[...path]/route";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/session";

const API_KEY = "test-api-key-123456";
const BASE = "https://intervals.test/api/v1";
const ORIGIN = "http://localhost:3000";

let sessionCookie = "";

beforeAll(async () => {
  const token = await createSessionToken({
    apiKey: API_KEY,
    athleteId: "i12345",
  });
  sessionCookie = `${SESSION_COOKIE_NAME}=${token}`;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function ctx(path: string[]) {
  return { params: Promise.resolve({ path }) };
}

function makeRequest(path: string, cookie = sessionCookie) {
  return new NextRequest(`${ORIGIN}/api/intervals/${path}`, {
    method: "GET",
    headers: { host: "localhost:3000", cookie },
  });
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function stubUpstream(response: Response) {
  vi.stubEnv("INTERVALS_API_BASE_URL", BASE);
  const fetchMock = vi.fn(async () => response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("M5 sport settings and curves routes", () => {
  it("serves sanitized sport settings with no upstream query", async () => {
    const fetchMock = stubUpstream(
      jsonResponse([
        {
          id: 2,
          types: ["Run"],
          threshold_pace: 3.5714,
          hr_zones: [145, 160, 999],
          pace_zones: [80, 90, 100, 999],
          icu_api_key: "upstream-secret",
          email: "runner@example.com",
        },
      ]),
    );

    const response = await GET(
      makeRequest("athlete/0/sport-settings"),
      ctx(["athlete", "0", "sport-settings"]),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("private");
    const body = (await response.json()) as {
      sportSettings: Array<Record<string, unknown>>;
    };
    expect(body.sportSettings).toHaveLength(1);
    expect(body.sportSettings[0]).toMatchObject({
      label: "Run",
      thresholdPaceMps: 3.5714,
    });
    expect(JSON.stringify(body)).not.toContain("upstream-secret");
    expect(JSON.stringify(body)).not.toContain("runner@example.com");

    const call = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(call[0]).toBe(`${BASE}/athlete/i12345/sport-settings`);
  });

  it("fixes curve type and forwards validated curve specs", async () => {
    const fetchMock = stubUpstream(
      jsonResponse({
        list: [
          {
            id: "r.2026-09-20.2026-12-18",
            label: "Last 90 days",
            days: 90,
            secs: [60, 300],
            values: [420, 320],
            activity_id: ["a1", "a2"],
            icu_api_key: "curve-secret",
          },
        ],
        activities: { a1: { email: "runner@example.com" } },
      }),
    );

    const curves =
      "r.2026-09-20.2026-12-18,r.2026-06-22.2026-09-19";
    const response = await GET(
      makeRequest(
        `athlete/0/curves/power?curves=${encodeURIComponent(curves)}`,
      ),
      ctx(["athlete", "0", "curves", "power"]),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      curves: Array<{ id: string; points: unknown[] }>;
    };
    expect(body.curves).toHaveLength(1);
    expect(body.curves[0]?.id).toBe("r.2026-09-20.2026-12-18");
    expect(body.curves[0]?.points).toHaveLength(2);
    expect(JSON.stringify(body)).not.toContain("curve-secret");
    expect(JSON.stringify(body)).not.toContain("runner@example.com");

    const call = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const url = new URL(call[0]);
    expect(url.pathname).toBe("/api/v1/athlete/i12345/power-curves.json");
    expect(url.searchParams.get("type")).toBe("Ride");
    expect(url.searchParams.get("curves")).toBe(curves);

    const paceFetch = stubUpstream(
      jsonResponse({
        list: [
          {
            id: "all",
            distance: [5000],
            values: [1350],
          },
        ],
      }),
    );
    const paceResponse = await GET(
      makeRequest("athlete/0/curves/pace?curves=all"),
      ctx(["athlete", "0", "curves", "pace"]),
    );
    expect(paceResponse.status).toBe(200);
    const paceCall = paceFetch.mock.calls[0] as unknown as [string, RequestInit];
    const paceUrl = new URL(paceCall[0]);
    expect(paceUrl.pathname).toBe("/api/v1/athlete/i12345/pace-curves.json");
    expect(paceUrl.searchParams.get("type")).toBe("Run");
    expect(paceUrl.searchParams.get("curves")).toBe("all");
  });

  it("rejects unauthenticated and invalid curve queries without upstream calls", async () => {
    const fetchMock = stubUpstream(jsonResponse([]));

    const unauthenticated = await GET(
      makeRequest("athlete/0/sport-settings", ""),
      ctx(["athlete", "0", "sport-settings"]),
    );
    expect(unauthenticated.status).toBe(401);

    for (const [segments, query] of [
      [["athlete", "0", "curves", "power"], ""],
      [["athlete", "0", "curves", "power"], "?curves=all&type=Run"],
      [["athlete", "0", "curves", "power"], "?curves=all,all"],
      [["athlete", "0", "curves", "power"], "?curves=r.2026-02-30.2026-03-01"],
      [["athlete", "0", "curves", "heartrate"], "?curves=all"],
      [["athlete", "0", "sport-settings"], "?fields=all"],
    ] as const) {
      const response = await GET(
        makeRequest(`${segments.join("/")}${query}`),
        ctx([...segments]),
      );
      expect(response.status).toBe(404);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns 502 when upstream returns an unexpected shape", async () => {
    stubUpstream(jsonResponse({ list: "not-an-array" }));
    const response = await GET(
      makeRequest("athlete/0/curves/pace?curves=all"),
      ctx(["athlete", "0", "curves", "pace"]),
    );
    expect(response.status).toBe(502);
    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe("upstream_error");
  });
});
