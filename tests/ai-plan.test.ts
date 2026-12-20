import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AI_PLAN_PROMPT_SUGGESTIONS,
  aiPlanRequestSchema,
  parseAiPlanContent,
  parseAiPlanObject,
  runAiPlan,
} from "@/lib/ai/plan";
import { AiRequestError } from "@/lib/ai/errors";
import { addDays } from "@/lib/date-keys";
import { buildDemoAiPlan } from "@/lib/demo/ai";
import type { SessionPayload } from "@/lib/session";

const TODAY = "2026-12-20";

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

function clearAiEnv() {
  for (const key of AI_ENV_KEYS) vi.stubEnv(key, "");
}

function makeSession(overrides: Partial<SessionPayload> = {}): SessionPayload {
  return {
    v: 1,
    sid: "test-session-id-123456",
    garminApiKey: "garmin-key-1234567890",
    iat: 1_700_000_000,
    exp: 1_800_000_000,
    ...overrides,
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function rawPlan(weeks: Array<Record<string, unknown>>) {
  return {
    title: "8-week 10K plan",
    summary: "A steady 10K build.",
    raceDate: "2027-02-14",
    notes: ["Keep easy days easy."],
    weeks,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("aiPlanRequestSchema", () => {
  it("accepts a prompt with optional race details", () => {
    const parsed = aiPlanRequestSchema.safeParse({
      prompt: "Build me an 8-week 10K plan",
      today: TODAY,
      units: "imperial",
      weekStartsOn: 1,
      raceDate: "2027-02-14",
      daysPerWeek: 4,
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects short prompts and out-of-range options", () => {
    expect(aiPlanRequestSchema.safeParse({ prompt: "hi" }).success).toBe(false);
    expect(
      aiPlanRequestSchema.safeParse({ prompt: "Build a 10K plan", daysPerWeek: 9 })
        .success,
    ).toBe(false);
    expect(
      aiPlanRequestSchema.safeParse({ prompt: "Build a 10K plan", raceDate: "soon" })
        .success,
    ).toBe(false);
    expect(
      aiPlanRequestSchema.safeParse({
        prompt: "Build a 10K plan",
        extraField: true,
      }).success,
    ).toBe(false);
  });

  it("ships prompt suggestions", () => {
    expect(AI_PLAN_PROMPT_SUGGESTIONS.length).toBeGreaterThanOrEqual(3);
    expect(AI_PLAN_PROMPT_SUGGESTIONS.join(" ")).toContain("10K");
  });
});

describe("parseAiPlanObject", () => {
  it("normalizes sessions, dates, sport, and types", () => {
    const plan = parseAiPlanObject(
      rawPlan([
        {
          weekNumber: 1,
          startDate: "2026-12-21",
          endDate: "2026-12-27",
          focus: "Base week",
          sessions: [
            {
              date: "2026-12-24",
              sport: "running",
              type: "Tempo",
              name: "Tempo 20 min",
              description: "Warm up, 20 min tempo, cool down.",
              durationMinutes: 40,
              distanceMeters: 7000,
            },
            {
              date: "2026-12-22",
              sport: "RUN",
              type: "intervals",
              description: "Track reps.",
              distanceMeters: 6000.4,
            },
            {
              date: "2026-12-27",
              sport: "Run",
              type: "long run",
              name: "Long run",
              durationMinutes: 75.2,
              distanceMeters: 12000,
            },
          ],
        },
        {
          weekNumber: 2,
          focus: "Race week",
          sessions: [
            {
              date: "2027-01-03",
              sport: "run",
              type: "race",
              name: "10K race",
              distanceMeters: 10000,
              durationMinutes: 49,
            },
          ],
        },
      ]),
      TODAY,
    );
    expect(plan).not.toBeNull();
    expect(plan!.title).toBe("8-week 10K plan");
    expect(plan!.raceDate).toBe("2027-02-14");
    expect(plan!.weeks).toHaveLength(2);

    const first = plan!.weeks[0]!;
    expect(first.weekNumber).toBe(1);
    expect(first.startDate).toBe("2026-12-21");
    expect(first.endDate).toBe("2026-12-27");
    expect(first.phase).toBe("base");
    expect(first.focus).toBe("Base week");
    expect(first.sessions.map((session) => session.date)).toEqual([
      "2026-12-22",
      "2026-12-24",
      "2026-12-27",
    ]);
    expect(first.sessions[0]).toMatchObject({
      date: "2026-12-22",
      type: "intervals",
      sport: "Run",
      name: "Intervals",
      description: "Track reps.",
      durationMinutes: null,
      distanceMeters: 6000,
    });
    expect(first.sessions[1]).toMatchObject({
      type: "tempo",
      sport: "Run",
      name: "Tempo 20 min",
      durationMinutes: 40,
      distanceMeters: 7000,
    });
    expect(first.sessions[2]).toMatchObject({
      type: "long",
      name: "Long run",
      durationMinutes: 75,
      distanceMeters: 12000,
    });
    expect(first.targetDistanceMeters).toBe(25000);

    const second = plan!.weeks[1]!;
    expect(second.phase).toBe("race");
    expect(second.startDate).toBe("2027-01-03");
    expect(second.endDate).toBe("2027-01-03");
  });

  it("drops sessions outside the allowed window and empty weeks", () => {
    const plan = parseAiPlanObject(
      rawPlan([
        {
          startDate: "2026-12-01",
          endDate: "2026-12-06",
          sessions: [
            { date: "2026-12-03", type: "easy", name: "Too old" },
          ],
        },
        {
          startDate: "2026-12-21",
          endDate: "2026-12-27",
          sessions: [
            { date: "2026-12-22", type: "easy", name: "Easy run" },
            { date: "2026-12-19", type: "easy", name: "Too old" },
            { date: "2028-06-01", type: "easy", name: "Too far" },
            { date: "bad-date", type: "easy", name: "Bad" },
          ],
        },
      ]),
      TODAY,
    );
    expect(plan).not.toBeNull();
    expect(plan!.weeks).toHaveLength(1);
    expect(plan!.weeks[0]!.sessions.map((session) => session.name)).toEqual([
      "Easy run",
    ]);
    expect(plan!.weeks[0]!.startDate).toBe("2026-12-21");
    expect(plan!.weeks[0]!.endDate).toBe("2026-12-27");
  });

  it("derives a race date from a race session and falls back for titles", () => {
    const plan = parseAiPlanObject(
      {
        weeks: [
          {
            sessions: [
              {
                date: "2027-01-03",
                sport: "Run",
                type: "race",
                name: "Race day",
              },
            ],
          },
        ],
      },
      TODAY,
    );
    expect(plan).not.toBeNull();
    expect(plan!.title).toBe("AI training plan");
    expect(plan!.raceDate).toBe("2027-01-03");
    expect(plan!.weeks[0]!.phase).toBe("race");
    expect(plan!.summary).toContain("1-week plan");
    expect(plan!.notes).toEqual([]);
  });

  it("rejects malformed plan payloads", () => {
    expect(parseAiPlanObject(null, TODAY)).toBeNull();
    expect(parseAiPlanObject({ weeks: [] }, TODAY)).toBeNull();
    expect(
      parseAiPlanObject(
        rawPlan([
          {
            sessions: [{ date: "2026-12-22", type: "easy" }],
          },
        ]),
        TODAY,
      ),
    ).not.toBeNull();
    // More than seven sessions in one week fails schema validation.
    expect(
      parseAiPlanObject(
        rawPlan([
          {
            sessions: Array.from({ length: 8 }, (_, index) => ({
              date: addDays("2026-12-21", index % 7),
              type: "easy",
              name: "Run",
            })),
          },
        ]),
        TODAY,
      ),
    ).toBeNull();
    // A 17th week is rejected by the schema.
    expect(
      parseAiPlanObject(
        rawPlan(
          Array.from({ length: 17 }, (_, index) => ({
            sessions: [
              {
                date: addDays(TODAY, index),
                type: "easy",
                name: "Run",
              },
            ],
          })),
        ),
        TODAY,
      ),
    ).toBeNull();
  });

  it("strips code fences and reads JSON inside surrounding text", () => {
    const payload = JSON.stringify(
      rawPlan([
        {
          focus: "Build",
          sessions: [{ date: "2026-12-22", type: "easy", name: "Easy run" }],
        },
      ]),
    );
    const fenced = `Here is your plan:\n\`\`\`json\n${payload}\n\`\`\``;
    const parsed = parseAiPlanContent(fenced, TODAY);
    expect(parsed?.weeks).toHaveLength(1);
    expect(parsed?.weeks[0]!.sessions[0]!.name).toBe("Easy run");
    expect(parseAiPlanContent("not json at all", TODAY)).toBeNull();
    expect(parseAiPlanContent('{"weeks": []}', TODAY)).toBeNull();
  });
});

describe("runAiPlan", () => {
  it("sends a JSON-only coaching prompt and returns the parsed plan", async () => {
    const payload = rawPlan([
      {
        focus: "Base",
        sessions: [
          { date: "2026-12-22", type: "easy", name: "Easy run", distanceMeters: 5000 },
        ],
      },
    ]);
    const fetchMock = vi.fn(async () =>
      jsonResponse({ choices: [{ message: { content: JSON.stringify(payload) } }] }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const session = makeSession({
      aiApiKey: "sk-test-123456",
      aiBaseUrl: "https://api.openai.test/v1",
      aiModel: "test-model",
    });

    const plan = await runAiPlan({
      prompt: "An 8-week 10K plan",
      today: TODAY,
      units: "metric",
      weekStartsOn: 1,
      raceDate: "2027-02-14",
      daysPerWeek: 4,
      session,
    });
    expect(plan.title).toBe("8-week 10K plan");
    expect(plan.weeks).toHaveLength(1);

    const call = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(call[0]).toBe("https://api.openai.test/v1/chat/completions");
    const body = JSON.parse(String(call[1].body)) as {
      model: string;
      messages: Array<{ role: string; content: string }>;
    };
    expect(body.model).toBe("test-model");
    expect(body.messages[0]!.role).toBe("system");
    expect(body.messages[0]!.content).toContain("Return only one JSON object");
    expect(body.messages[0]!.content).toContain("2027-02-14");
    expect(body.messages[0]!.content).toContain("4 training days per week");
    expect(body.messages[1]!.content).toContain("An 8-week 10K plan");
  });

  it("throws invalid_response when the model does not return a plan", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({ choices: [{ message: { content: "Sorry, no plan." } }] }),
      ),
    );
    const session = makeSession({
      aiApiKey: "sk-test-123456",
      aiBaseUrl: "https://api.openai.test/v1",
    });
    await expect(
      runAiPlan({
        prompt: "An 8-week 10K plan",
        today: TODAY,
        units: "metric",
        weekStartsOn: 1,
        session,
      }),
    ).rejects.toMatchObject({ kind: "invalid_response" });
  });

  it("maps provider rate limits and missing config", async () => {
    clearAiEnv();
    await expect(
      runAiPlan({
        prompt: "An 8-week 10K plan",
        today: TODAY,
        units: "metric",
        weekStartsOn: 1,
        session: makeSession(),
      }),
    ).rejects.toBeInstanceOf(AiRequestError);

    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({ error: { message: "Too many requests" } }, 429),
      ),
    );
    const session = makeSession({
      aiApiKey: "sk-test-123456",
      aiBaseUrl: "https://api.openai.test/v1",
    });
    await expect(
      runAiPlan({
        prompt: "An 8-week 10K plan",
        today: TODAY,
        units: "metric",
        weekStartsOn: 1,
        session,
      }),
    ).rejects.toMatchObject({ kind: "rate_limited" });
  });
});

describe("buildDemoAiPlan", () => {
  it("builds a prompt-matched 10K plan with the requested days per week", () => {
    const plan = buildDemoAiPlan({
      prompt: "An 8-week 10K plan with 4 runs a week",
      today: TODAY,
      units: "metric",
    });
    expect(plan.title).toContain("10K");
    expect(plan.weeks).toHaveLength(8);
    expect(plan.summary).toContain("8-week");
    expect(plan.notes.join(" ")).toContain("Demo plan");
    const race = plan.weeks
      .flatMap((week) => week.sessions)
      .find((session) => session.type === "race");
    expect(race?.distanceMeters).toBe(10_000);
    expect(race?.date).toBe(plan.raceDate);
    for (const week of plan.weeks) {
      expect(week.sessions.length).toBeLessThanOrEqual(4);
    }
  });

  it("detects marathon plans, target times, and five-day weeks", () => {
    const plan = buildDemoAiPlan({
      prompt: "A sub-3:45 marathon plan with 5 days a week",
      today: TODAY,
      units: "metric",
    });
    expect(plan.title).toContain("Marathon");
    expect(plan.weeks.length).toBeGreaterThanOrEqual(12);
    const sessions = plan.weeks.flatMap((week) => week.sessions);
    const race = sessions.find((session) => session.type === "race");
    expect(race?.distanceMeters).toBe(42_195);
    expect(race?.description).toContain("3:45");
    expect(race?.durationMinutes).toBe(225);
    const fullWeek = plan.weeks[1]!;
    expect(fullWeek.sessions).toHaveLength(5);
  });

  it("detects 5K plans and short distances", () => {
    const plan = buildDemoAiPlan({
      prompt: "A 5K plan for a beginner with 3 days a week",
      today: TODAY,
      units: "metric",
    });
    expect(plan.title).toContain("5K");
    expect(plan.weeks).toHaveLength(8);
    const race = plan.weeks
      .flatMap((week) => week.sessions)
      .find((session) => session.type === "race");
    expect(race?.distanceMeters).toBe(5_000);
    expect(plan.weeks[1]!.sessions).toHaveLength(3);
  });

  it("uses a valid race date and days override from the form", () => {
    const raceDate = "2027-03-07";
    const plan = buildDemoAiPlan({
      prompt: "A 10K plan",
      today: TODAY,
      units: "metric",
      raceDate,
      daysPerWeek: 6,
    });
    expect(plan.raceDate).toBe(raceDate);
    expect(plan.weeks[1]!.sessions).toHaveLength(6);
  });

  it("moves race day when the supplied race date is too close", () => {
    const plan = buildDemoAiPlan({
      prompt: "A marathon plan",
      today: TODAY,
      units: "metric",
      raceDate: "2027-01-10",
    });
    expect(plan.raceDate).not.toBe("2027-01-10");
    expect(plan.raceDate! > "2027-01-10").toBe(true);
    expect(plan.summary).toContain("moved race day");
  });

  it("is deterministic and honors imperial units", () => {
    const input = {
      prompt: "An 8-week 10K plan with 4 runs a week",
      today: TODAY,
      units: "imperial" as const,
    };
    const first = buildDemoAiPlan(input);
    const second = buildDemoAiPlan(input);
    expect(first).toEqual(second);
    const metric = buildDemoAiPlan({ ...input, units: "metric" });
    expect(first.weeks).toHaveLength(metric.weeks.length);
  });

  it("handles a two-week taper prompt without crashing", () => {
    const plan = buildDemoAiPlan({
      prompt: AI_PLAN_PROMPT_SUGGESTIONS[3]!,
      today: TODAY,
      units: "metric",
    });
    expect(plan.weeks.length).toBeGreaterThan(0);
    expect(plan.title).toContain("Half Marathon");
  });
});
