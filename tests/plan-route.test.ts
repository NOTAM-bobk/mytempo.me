import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/ai/plan/route";
import type { SessionPayload } from "@/lib/session";

const TODAY = "2026-12-20";
const ORIGIN = "http://localhost:3000";
const AI_ENV_KEYS = [
  "AI_API_KEY",
  "AI_PROVIDER_API_KEY",
  "AI_PROVIDER",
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

let mockSession: SessionPayload | null = null;

vi.mock("@/lib/session-server", () => ({
  readSessionFromCookies: vi.fn(async () => mockSession),
}));

function demoSession(): SessionPayload {
  return {
    v: 1,
    sid: "test-session-id-123456",
    demo: true,
    demoDate: TODAY,
    iat: 1_700_000_000,
    exp: 1_800_000_000,
  };
}

function realSession(overrides: Partial<SessionPayload> = {}): SessionPayload {
  return {
    v: 1,
    sid: "test-session-id-123456",
    apiKey: "test-api-key-123456",
    athleteId: "i12345",
    iat: 1_700_000_000,
    exp: 1_800_000_000,
    ...overrides,
  };
}

beforeEach(() => {
  mockSession = demoSession();
});

afterEach(() => {
  mockSession = null;
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function makeRequest(
  body: unknown,
  options: {
    origin?: string | null;
    contentType?: string;
    method?: string;
    rawBody?: string;
  } = {},
) {
  const headers: Record<string, string> = {
    host: "localhost:3000",
    cookie: "session=unused",
  };
  if (options.origin !== null) {
    headers.origin = options.origin ?? ORIGIN;
  }
  if (options.origin === null) headers["sec-fetch-site"] = "same-origin";
  if (options.contentType !== "none") {
    headers["content-type"] = options.contentType ?? "application/json";
  }
  return new NextRequest(`${ORIGIN}/api/ai/plan`, {
    method: options.method ?? "POST",
    headers,
    body: options.rawBody ?? JSON.stringify(body),
  });
}

describe("POST /api/ai/plan", () => {
  it("returns a deterministic demo plan for demo sessions", async () => {
    const response = await POST(
      makeRequest({
        prompt: "An 8-week 10K plan with 4 runs a week",
        today: TODAY,
        units: "metric",
        weekStartsOn: 1,
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("vary")).toBe("Cookie");
    const payload = (await response.json()) as {
      demo: boolean;
      plan: {
        title: string;
        weeks: Array<{ sessions: Array<{ type: string; date: string }> }>;
      };
    };
    expect(payload.demo).toBe(true);
    expect(payload.plan.title).toContain("10K");
    expect(payload.plan.weeks).toHaveLength(8);
    const race = payload.plan.weeks
      .flatMap((week) => week.sessions)
      .find((session) => session.type === "race");
    expect(race).toBeDefined();
    expect(race!.date >= TODAY).toBe(true);
  });

  it("passes race date and days per week overrides into the demo plan", async () => {
    const response = await POST(
      makeRequest({
        prompt: "A 5K plan",
        today: TODAY,
        units: "metric",
        raceDate: "2027-02-28",
        daysPerWeek: 6,
      }),
    );
    expect(response.status).toBe(200);
    const payload = (await response.json()) as {
      plan: {
        raceDate: string;
        weeks: Array<{ sessions: unknown[] }>;
      };
    };
    expect(payload.plan.raceDate).toBe("2027-02-28");
    expect(payload.plan.weeks[1]!.sessions).toHaveLength(6);
  });

  it("accepts a same-origin request without an Origin header", async () => {
    const response = await POST(
      makeRequest({ prompt: "A 5K plan", today: TODAY }, { origin: null }),
    );
    expect(response.status).toBe(200);
  });

  it("rejects cross-site requests", async () => {
    const response = await POST(
      makeRequest(
        { prompt: "A 5K plan", today: TODAY },
        { origin: "https://evil.example" },
      ),
    );
    expect(response.status).toBe(403);
    const payload = (await response.json()) as { error: { code: string } };
    expect(payload.error.code).toBe("forbidden");
  });

  it("requires a session", async () => {
    mockSession = null;
    const response = await POST(
      makeRequest({ prompt: "A 5K plan", today: TODAY }),
    );
    expect(response.status).toBe(401);
  });

  it("validates the prompt and body", async () => {
    const short = await POST(makeRequest({ prompt: "hi", today: TODAY }));
    expect(short.status).toBe(400);
    const shortPayload = (await short.json()) as {
      error: { code: string; field?: string };
    };
    expect(shortPayload.error.code).toBe("validation_error");
    expect(shortPayload.error.field).toBe("prompt");

    const extra = await POST(
      makeRequest({ prompt: "A 5K plan", today: TODAY, extra: true }),
    );
    expect(extra.status).toBe(400);

    const badJson = await POST(makeRequest(null, { rawBody: "{not json" }));
    expect(badJson.status).toBe(400);

    const wrongType = await POST(
      makeRequest({ prompt: "A 5K plan" }, { contentType: "text/plain" }),
    );
    expect(wrongType.status).toBe(415);
  });

  it("returns 409 when a real session has no AI key", async () => {
    for (const key of AI_ENV_KEYS) vi.stubEnv(key, "");
    mockSession = realSession();
    const response = await POST(
      makeRequest({ prompt: "An 8-week 10K plan", today: TODAY }),
    );
    expect(response.status).toBe(409);
    const payload = (await response.json()) as {
      error: { code: string; message: string };
    };
    expect(payload.error.code).toBe("ai_not_configured");
    expect(payload.error.message).toContain("Settings");
  });

  it("uses the AI provider for a real session and returns its plan", async () => {
    for (const key of AI_ENV_KEYS) vi.stubEnv(key, "");
    mockSession = realSession({
      aiApiKey: "sk-session-123456",
      aiBaseUrl: "https://api.openai.test/v1",
      aiModel: "test-model",
    });
    const providerPlan = {
      title: "AI 10K build",
      summary: "Four weeks of steady running.",
      raceDate: null,
      notes: [],
      weeks: [
        {
          weekNumber: 1,
          startDate: "2026-12-21",
          endDate: "2026-12-27",
          focus: "Base",
          sessions: [
            {
              date: "2026-12-22",
              sport: "Run",
              type: "easy",
              name: "Easy run",
              description: "Keep it relaxed.",
              durationMinutes: 30,
              distanceMeters: 5000,
            },
          ],
        },
      ],
    };
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify(providerPlan) } }],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(
      makeRequest({
        prompt: "Build a 4-week 10K plan",
        today: TODAY,
        units: "metric",
      }),
    );
    expect(response.status).toBe(200);
    const payload = (await response.json()) as {
      demo: boolean;
      plan: { title: string; weeks: Array<{ sessions: unknown[] }> };
    };
    expect(payload.demo).toBe(false);
    expect(payload.plan.title).toBe("AI 10K build");
    expect(payload.plan.weeks[0]!.sessions).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const call = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(call[0]).toBe("https://api.openai.test/v1/chat/completions");
  });

  it("maps provider failures to JSON errors", async () => {
    for (const key of AI_ENV_KEYS) vi.stubEnv(key, "");
    mockSession = realSession({
      aiApiKey: "sk-session-123456",
      aiBaseUrl: "https://api.openai.test/v1",
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify({ error: { message: "Slow down" } }), {
          status: 429,
          headers: { "content-type": "application/json" },
        }),
      ),
    );
    const response = await POST(
      makeRequest({ prompt: "Build a 4-week 10K plan", today: TODAY }),
    );
    expect(response.status).toBe(429);
    const payload = (await response.json()) as {
      error: { code: string };
    };
    expect(payload.error.code).toBe("rate_limited");
  });
});
