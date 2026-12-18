import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  DELETE,
  POST,
  PUT,
} from "@/app/api/intervals/[...path]/route";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/session";

const API_KEY = "test-api-key-123456";
const BASE = "https://intervals.test/api/v1";
const SAME_ORIGIN = "http://localhost:3000";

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

function makeRequest(
  method: "POST" | "PUT" | "DELETE",
  path: string,
  options: { body?: string; headers?: Record<string, string> } = {},
) {
  const headers: Record<string, string> = {
    host: "localhost:3000",
    ...options.headers,
  };
  return new NextRequest(`${SAME_ORIGIN}/api/intervals/${path}`, {
    method,
    headers,
    ...(options.body !== undefined ? { body: options.body } : {}),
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

function upstreamCall(fetchMock: ReturnType<typeof vi.fn>) {
  const call = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
  return {
    url: call[0],
    init: call[1],
    body:
      typeof call[1].body === "string"
        ? (JSON.parse(call[1].body) as Record<string, unknown>)
        : null,
  };
}

const validWorkout = {
  category: "WORKOUT",
  type: "Run",
  name: "Easy run",
  description: "Steady.",
  startDateLocal: "2026-12-18T07:30:00",
  endDateLocal: "2026-12-19T00:00:00",
  plannedTimeSeconds: 1800,
  plannedDistanceMeters: 5000,
  plannedLoad: 40,
};

const rawEvent = {
  id: 777,
  start_date_local: "2026-12-18T07:30:00",
  end_date_local: "2026-12-19T00:00:00",
  category: "WORKOUT",
  type: "Run",
  name: "Easy run",
  moving_time: 1800,
  time_target: 1800,
  distance: 5000,
  icu_training_load: 40,
  athlete_cannot_edit: false,
  secret: "drop-me",
};

describe("event write route guards", () => {
  it("rejects cross-origin, unauthenticated, wrong-type, oversize, and malformed writes", async () => {
    const fetchMock = stubUpstream(jsonResponse(rawEvent));

    const crossOrigin = await POST(
      makeRequest("POST", "athlete/0/events", {
        headers: {
          origin: "https://evil.example",
          cookie: sessionCookie,
        },
        body: JSON.stringify(validWorkout),
      }),
      ctx(["athlete", "0", "events"]),
    );
    expect(crossOrigin.status).toBe(403);

    const unauthenticated = await POST(
      makeRequest("POST", "athlete/0/events", {
        headers: { origin: SAME_ORIGIN },
        body: JSON.stringify(validWorkout),
      }),
      ctx(["athlete", "0", "events"]),
    );
    expect(unauthenticated.status).toBe(401);

    const wrongType = await POST(
      makeRequest("POST", "athlete/0/events", {
        headers: {
          origin: SAME_ORIGIN,
          cookie: sessionCookie,
          "content-type": "text/plain",
        },
        body: JSON.stringify(validWorkout),
      }),
      ctx(["athlete", "0", "events"]),
    );
    expect(wrongType.status).toBe(415);

    const oversize = await POST(
      makeRequest("POST", "athlete/0/events", {
        headers: {
          origin: SAME_ORIGIN,
          cookie: sessionCookie,
          "content-type": "application/json",
        },
        body: JSON.stringify({ ...validWorkout, description: "x".repeat(17_000) }),
      }),
      ctx(["athlete", "0", "events"]),
    );
    expect(oversize.status).toBe(413);

    const badJson = await POST(
      makeRequest("POST", "athlete/0/events", {
        headers: {
          origin: SAME_ORIGIN,
          cookie: sessionCookie,
          "content-type": "application/json",
        },
        body: "{",
      }),
      ctx(["athlete", "0", "events"]),
    );
    expect(badJson.status).toBe(400);

    const unknownField = await POST(
      makeRequest("POST", "athlete/0/events", {
        headers: {
          origin: SAME_ORIGIN,
          cookie: sessionCookie,
          "content-type": "application/json",
        },
        body: JSON.stringify({ ...validWorkout, athlete_id: "i99999" }),
      }),
      ctx(["athlete", "0", "events"]),
    );
    expect(unknownField.status).toBe(400);

    const badQuery = await POST(
      makeRequest("POST", "athlete/0/events?upsertOnUid=true", {
        headers: {
          origin: SAME_ORIGIN,
          cookie: sessionCookie,
          "content-type": "application/json",
        },
        body: JSON.stringify(validWorkout),
      }),
      ctx(["athlete", "0", "events"]),
    );
    expect(badQuery.status).toBe(404);

    const badId = await PUT(
      makeRequest("PUT", "athlete/0/events/abc", {
        headers: {
          origin: SAME_ORIGIN,
          cookie: sessionCookie,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          startDateLocal: "2026-12-18T07:30:00",
          endDateLocal: null,
        }),
      }),
      ctx(["athlete", "0", "events", "abc"]),
    );
    expect(badId.status).toBe(404);

    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("event write route upstream calls", () => {
  it("creates an event with the fixed upsert flag and sanitizes the response", async () => {
    const fetchMock = stubUpstream(jsonResponse(rawEvent));

    const response = await POST(
      makeRequest("POST", "athlete/0/events", {
        headers: {
          origin: SAME_ORIGIN,
          cookie: sessionCookie,
          "content-type": "application/json",
        },
        body: JSON.stringify(validWorkout),
      }),
      ctx(["athlete", "0", "events"]),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const payload = (await response.json()) as {
      event: Record<string, unknown>;
    };
    expect(payload.event).toEqual({
      id: "777",
      startDateLocal: "2026-12-18T07:30:00",
      endDateLocal: "2026-12-19T00:00:00",
      category: "WORKOUT",
      type: "Run",
      name: "Easy run",
      description: null,
      plannedTimeSeconds: 1800,
      plannedDistanceMeters: 5000,
      plannedLoad: 40,
      canEdit: true,
    });
    expect(JSON.stringify(payload)).not.toContain("drop-me");

    const call = upstreamCall(fetchMock);
    expect(call.url).toBe(`${BASE}/athlete/i12345/events?upsertOnUid=false`);
    expect(call.init.method).toBe("POST");
    expect(call.body).toEqual({
      category: "WORKOUT",
      name: "Easy run",
      start_date_local: "2026-12-18T07:30:00",
      type: "Run",
      description: "Steady.",
      end_date_local: "2026-12-19T00:00:00",
      moving_time: 1800,
      distance: 5000,
      icu_training_load: 40,
    });
  });

  it("reschedules with a date-only PUT body", async () => {
    const fetchMock = stubUpstream(
      jsonResponse({
        ...rawEvent,
        id: 9009,
        start_date_local: "2026-12-19T07:30:00",
        end_date_local: "2026-12-20T00:00:00",
      }),
    );

    const response = await PUT(
      makeRequest("PUT", "athlete/0/events/9009", {
        headers: {
          origin: SAME_ORIGIN,
          cookie: sessionCookie,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          startDateLocal: "2026-12-19T07:30:00",
          endDateLocal: "2026-12-20T00:00:00",
        }),
      }),
      ctx(["athlete", "0", "events", "9009"]),
    );

    expect(response.status).toBe(200);
    const call = upstreamCall(fetchMock);
    expect(call.url).toBe(`${BASE}/athlete/i12345/events/9009`);
    expect(call.init.method).toBe("PUT");
    expect(call.body).toEqual({
      start_date_local: "2026-12-19T07:30:00",
      end_date_local: "2026-12-20T00:00:00",
    });
  });

  it("clears optional targets with zeros on a full PUT", async () => {
    const fetchMock = stubUpstream(
      jsonResponse({
        ...rawEvent,
        id: 9002,
        description: "",
        moving_time: 0,
        distance: 0,
        icu_training_load: 0,
        time_target: 0,
        distance_target: 0,
        load_target: 0,
      }),
    );

    const response = await PUT(
      makeRequest("PUT", "athlete/0/events/9002", {
        headers: {
          origin: SAME_ORIGIN,
          cookie: sessionCookie,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          ...validWorkout,
          description: null,
          endDateLocal: null,
          plannedTimeSeconds: null,
          plannedDistanceMeters: null,
          plannedLoad: null,
        }),
      }),
      ctx(["athlete", "0", "events", "9002"]),
    );

    expect(response.status).toBe(200);
    const payload = (await response.json()) as {
      event: Record<string, unknown>;
    };
    expect(payload.event.plannedTimeSeconds).toBeNull();
    expect(payload.event.plannedDistanceMeters).toBeNull();
    expect(payload.event.plannedLoad).toBeNull();

    const call = upstreamCall(fetchMock);
    expect(call.init.method).toBe("PUT");
    expect(call.body).toEqual({
      category: "WORKOUT",
      name: "Easy run",
      start_date_local: "2026-12-18T07:30:00",
      type: "Run",
      description: "",
      end_date_local: null,
      moving_time: 0,
      distance: 0,
      icu_training_load: 0,
      time_target: 0,
      distance_target: 0,
      load_target: 0,
    });
  });

  it("deletes an event and maps an empty 204 upstream response to ok", async () => {
    const fetchMock = stubUpstream(new Response(null, { status: 204 }));

    const response = await DELETE(
      makeRequest("DELETE", "athlete/0/events/9009", {
        headers: { origin: SAME_ORIGIN, cookie: sessionCookie },
      }),
      ctx(["athlete", "0", "events", "9009"]),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true });
    const call = upstreamCall(fetchMock);
    expect(call.url).toBe(`${BASE}/athlete/i12345/events/9009`);
    expect(call.init.method).toBe("DELETE");
  });
});
