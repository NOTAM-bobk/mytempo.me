import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/intervals/[...path]/route";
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

function jsonRequest(
  path: string,
  body: unknown,
  options: { headers?: Record<string, string>; cookie?: string } = {},
): NextRequest {
  const headers: Record<string, string> = {
    host: "localhost:3000",
    origin: SAME_ORIGIN,
    "content-type": "application/json",
    ...(options.cookie ? { cookie: options.cookie } : {}),
    ...options.headers,
  };
  return new NextRequest(`${SAME_ORIGIN}/api/intervals/${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

function uploadRequest(
  path: string,
  form: FormData,
  options: { headers?: Record<string, string>; cookie?: string } = {},
): NextRequest {
  const headers: Record<string, string> = {
    host: "localhost:3000",
    origin: SAME_ORIGIN,
    ...(options.cookie ? { cookie: options.cookie } : {}),
    ...options.headers,
  };
  return new NextRequest(`${SAME_ORIGIN}/api/intervals/${path}`, {
    method: "POST",
    headers,
    body: form,
  });
}

function fileForm(
  file: File | null,
  fields: Record<string, string> = {},
): FormData {
  const form = new FormData();
  if (file) form.append("file", file, file.name);
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  return form;
}

const validManual = {
  name: "Manual run",
  type: "Run",
  startDateLocal: "2026-12-18T07:15:00",
  movingTimeSeconds: 1800,
  distanceMeters: 5000,
  trainingLoad: 40,
  description: "Easy laps",
};

const rawManualActivity = {
  id: "m-new-1",
  name: "Manual run",
  type: "Run",
  start_date_local: "2026-12-18T07:15:00",
  start_date: "2026-12-18T13:15:00Z",
  distance: 5000,
  moving_time: 1800,
  icu_training_load: 40,
  source: "MANUAL",
  icu_api_key: "SECRET-DO-NOT-LEAK",
};

describe("activity upload route", () => {
  it("rejects cross-origin, unauthenticated, wrong-type, and invalid files", async () => {
    const fetchMock = stubUpstream(jsonResponse({ id: "upload-1" }));
    const file = new File(["fit-data"], "ride.fit", {
      type: "application/octet-stream",
    });

    const crossOrigin = await POST(
      uploadRequest("athlete/0/activities", fileForm(file), {
        headers: { origin: "https://evil.example" },
        cookie: sessionCookie,
      }),
      ctx(["athlete", "0", "activities"]),
    );
    expect(crossOrigin.status).toBe(403);

    const unauthenticated = await POST(
      uploadRequest("athlete/0/activities", fileForm(file)),
      ctx(["athlete", "0", "activities"]),
    );
    expect(unauthenticated.status).toBe(401);

    const wrongType = await POST(
      jsonRequest(
        "athlete/0/activities",
        { file: "nope" },
        { cookie: sessionCookie },
      ),
      ctx(["athlete", "0", "activities"]),
    );
    expect(wrongType.status).toBe(415);

    const missing = await POST(
      uploadRequest("athlete/0/activities", fileForm(null), {
        cookie: sessionCookie,
      }),
      ctx(["athlete", "0", "activities"]),
    );
    expect(missing.status).toBe(400);
    expect((await missing.json()).error.field).toBe("file");

    const badExtension = new File(["text"], "notes.txt");
    const wrongFile = await POST(
      uploadRequest("athlete/0/activities", fileForm(badExtension), {
        cookie: sessionCookie,
      }),
      ctx(["athlete", "0", "activities"]),
    );
    expect(wrongFile.status).toBe(400);
    expect((await wrongFile.json()).error.message).toContain("FIT, TCX, GPX");

    const longName = await POST(
      uploadRequest(
        "athlete/0/activities",
        fileForm(file, { name: "x".repeat(200) }),
        { cookie: sessionCookie },
      ),
      ctx(["athlete", "0", "activities"]),
    );
    expect(longName.status).toBe(400);
    expect((await longName.json()).error.field).toBe("name");

    const badQuery = await POST(
      uploadRequest("athlete/0/activities?name=Injected", fileForm(file), {
        cookie: sessionCookie,
      }),
      ctx(["athlete", "0", "activities"]),
    );
    expect(badQuery.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects an oversized streamed body when Content-Length is missing", async () => {
    const fetchMock = stubUpstream(jsonResponse({ id: "upload-1" }));
    const chunk = new Uint8Array(1024 * 1024);
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (let index = 0; index < 17; index += 1) controller.enqueue(chunk);
        controller.close();
      },
    });
    // Node's fetch needs a duplex option for streaming request bodies.
    const init = {
      method: "POST",
      headers: {
        host: "localhost:3000",
        origin: SAME_ORIGIN,
        cookie: sessionCookie,
        "content-type": "multipart/form-data; boundary=----mytempo-test",
      },
      body: stream,
      duplex: "half",
    } as unknown as ConstructorParameters<typeof NextRequest>[1];
    const request = new NextRequest(
      `${SAME_ORIGIN}/api/intervals/athlete/0/activities`,
      init,
    );
    expect(request.headers.get("content-length")).toBeNull();

    const response = await POST(
      request,
      ctx(["athlete", "0", "activities"]),
    );
    expect(response.status).toBe(413);
    expect((await response.json()).error.field).toBe("file");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("forwards the file as multipart form data with optional name and description", async () => {
    const fetchMock = stubUpstream(jsonResponse({ id: "upload-1" }));
    const file = new File(["fit-data"], "morning-ride.fit", {
      type: "application/octet-stream",
    });

    const response = await POST(
      uploadRequest(
        "athlete/0/activities",
        fileForm(file, { name: " Morning Ride ", description: " Notes " }),
        { cookie: sessionCookie },
      ),
      ctx(["athlete", "0", "activities"]),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(response.headers.get("Cache-Control")).toBe("no-store");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe(
      `${BASE}/athlete/i12345/activities?name=Morning+Ride&description=Notes`,
    );
    expect(init.method).toBe("POST");
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe(
      `Basic ${btoa(`API_KEY:${API_KEY}`)}`,
    );
    expect(headers["Content-Type"]).toBeUndefined();
    expect(init.body).toBeInstanceOf(FormData);
    const sent = init.body as FormData;
    const sentFile = sent.get("file");
    expect(sentFile).toBeInstanceOf(File);
    expect((sentFile as File).name).toBe("morning-ride.fit");
  });
});

describe("manual activity route", () => {
  it("creates a manual activity and returns a sanitized summary", async () => {
    const fetchMock = stubUpstream(jsonResponse(rawManualActivity));

    const response = await POST(
      jsonRequest("athlete/0/activities/manual", validManual, {
        cookie: sessionCookie,
      }),
      ctx(["athlete", "0", "activities", "manual"]),
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.ok).toBe(true);
    expect(body.activities).toHaveLength(1);
    expect(body.activities[0]).toMatchObject({
      id: "m-new-1",
      name: "Manual run",
      type: "Run",
      distanceMeters: 5000,
      movingTimeSeconds: 1800,
      trainingLoad: 40,
    });
    expect(JSON.stringify(body)).not.toContain("SECRET");

    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe(`${BASE}/athlete/i12345/activities/manual`);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({
      name: "Manual run",
      type: "Run",
      start_date_local: "2026-12-18T07:15:00",
      moving_time: 1800,
      elapsed_time: 1800,
      distance: 5000,
      icu_training_load: 40,
      description: "Easy laps",
    });
  });

  it("rejects bad input, unknown fields, cross-origin, and unauthenticated calls", async () => {
    const fetchMock = stubUpstream(jsonResponse(rawManualActivity));

    const badType = await POST(
      jsonRequest(
        "athlete/0/activities/manual",
        { ...validManual, type: "Skateboard" },
        { cookie: sessionCookie },
      ),
      ctx(["athlete", "0", "activities", "manual"]),
    );
    expect(badType.status).toBe(400);
    expect((await badType.json()).error.field).toBe("type");

    const unknownField = await POST(
      jsonRequest(
        "athlete/0/activities/manual",
        { ...validManual, athlete_id: "i99999" },
        { cookie: sessionCookie },
      ),
      ctx(["athlete", "0", "activities", "manual"]),
    );
    expect(unknownField.status).toBe(400);

    const crossOrigin = await POST(
      jsonRequest("athlete/0/activities/manual", validManual, {
        headers: { origin: "https://evil.example" },
        cookie: sessionCookie,
      }),
      ctx(["athlete", "0", "activities", "manual"]),
    );
    expect(crossOrigin.status).toBe(403);

    const unauthenticated = await POST(
      jsonRequest("athlete/0/activities/manual", validManual),
      ctx(["athlete", "0", "activities", "manual"]),
    );
    expect(unauthenticated.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
