import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { DELETE, GET } from "@/app/api/intervals/[...path]/route";
import { intervalsResponseCache } from "@/lib/intervals/cache";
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

beforeEach(() => {
  intervalsResponseCache.clear();
});

afterEach(() => {
  intervalsResponseCache.clear();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function ctx(path: string[]) {
  return { params: Promise.resolve({ path }) };
}

function makeRequest(
  path: string,
  headers: Record<string, string> = {},
  method = "GET",
) {
  return new NextRequest(`${ORIGIN}/api/intervals/${path}`, {
    method,
    headers: { host: "localhost:3000", cookie: sessionCookie, ...headers },
  });
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

describe("intervals response cache", () => {
  it("serves repeated reads from memory and refreshes on request", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("INTERVALS_API_BASE_URL", BASE);
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        id: "i12345",
        name: "Sawyer",
        measurement_preference: "meters",
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const path = ["athlete", "0"];
    const first = await GET(makeRequest("athlete/0"), ctx(path));
    expect(first.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const second = await GET(makeRequest("athlete/0"), ctx(path));
    expect(second.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const fresh = await GET(
      makeRequest("athlete/0", { "x-skip-cache": "1" }),
      ctx(path),
    );
    expect(fresh.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("drops cached reads after a write in the same session", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("INTERVALS_API_BASE_URL", BASE);
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === "DELETE") return new Response(null, { status: 204 });
      return jsonResponse({ id: "i12345", name: "Sawyer" });
    });
    vi.stubGlobal("fetch", fetchMock);

    const athletePath = ["athlete", "0"];
    await GET(makeRequest("athlete/0"), ctx(athletePath));
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const removed = await DELETE(
      makeRequest("athlete/0/events/9010", { origin: ORIGIN }, "DELETE"),
      ctx(["athlete", "0", "events", "9010"]),
    );
    expect(removed.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const afterWrite = await GET(makeRequest("athlete/0"), ctx(athletePath));
    expect(afterWrite.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
