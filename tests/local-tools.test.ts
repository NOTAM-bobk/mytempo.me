import { afterEach, describe, expect, it, vi } from "vitest";
import { runAiChat, type ChatStreamEvent } from "@/lib/ai/chat";
import { describeToolCall } from "@/lib/ai/chat-events";
import {
  LOCAL_AI_TOOLS,
  findLocalAiTool,
  localToolsForSession,
  type LocalAiToolContext,
} from "@/lib/ai/local-tools";
import type { SessionPayload } from "@/lib/session";

const TODAY = "2026-12-19";

function makeSession(overrides: Partial<SessionPayload> = {}): SessionPayload {
  return {
    v: 1,
    sid: "test-session-id-123456",
    iat: 1_700_000_000,
    exp: 1_800_000_000,
    ...overrides,
  };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const ctx: LocalAiToolContext = {
  session: makeSession({
    apiKey: "intervals-key-123456",
    athleteId: "i12345",
    aiApiKey: "sk-test-123456",
    aiBaseUrl: "https://api.openai.test/v1",
  }),
  today: TODAY,
  units: "metric",
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("built-in AI tools", () => {
  it("lists eight tools and needs an intervals.icu session", () => {
    expect(LOCAL_AI_TOOLS).toHaveLength(8);
    expect(LOCAL_AI_TOOLS.map((tool) => tool.name)).toEqual([
      "get_training_overview",
      "get_recent_activities",
      "get_activity_detail",
      "get_planned_events",
      "get_wellness",
      "get_zones",
      "predict_race_times",
      "calculate_splits",
    ]);
    expect(findLocalAiTool("get_wellness")?.name).toBe("get_wellness");
    expect(findLocalAiTool("create_workout")).toBeNull();

    expect(localToolsForSession(makeSession())).toEqual([]);
    expect(localToolsForSession(makeSession({ demo: true, apiKey: "k", athleteId: "i" }))).toEqual([]);
    expect(
      localToolsForSession(makeSession({ apiKey: "k", athleteId: "i" })),
    ).toHaveLength(8);
  });

  it("predicts race times with Riegel", async () => {
    const tool = findLocalAiTool("predict_race_times")!;
    const text = await tool.execute(
      { distance_km: 5, time: "20:00", targets: ["10k", "marathon"] },
      ctx,
    );
    expect(text).toContain("5 km (3.1 mi) in 20:00");
    expect(text).toContain("10K:");
    expect(text).toContain("Marathon:");
    expect(text).not.toContain("Half marathon:");

    await expect(tool.execute({}, ctx)).rejects.toThrow(/distance/i);
  });

  it("calculates even splits", async () => {
    const tool = findLocalAiTool("calculate_splits")!;
    const text = await tool.execute(
      { distance_meters: 5000, time_seconds: 1500, split_meters: 1000 },
      ctx,
    );
    expect(text).toContain("5 km in 25:00");
    expect(text).toContain("5:00 /km");
    expect(text).toContain("Split 1: 1 km in 5:00, cumulative 5:00");
    expect(text).toContain("Split 5: 1 km in 5:00, cumulative 25:00");
  });

  it("labels built-in tool calls", () => {
    expect(describeToolCall("get_training_overview", {})).toBe(
      "Get training overview",
    );
    expect(
      describeToolCall("get_activity_detail", { query: "Tempo" }),
    ).toBe("Get activity detail: Tempo");
    expect(
      describeToolCall("get_recent_activities", { sport: "Run" }),
    ).toBe("Get recent activities (run)");
    expect(describeToolCall("get_zones", {})).toBe("Get zones");
  });

  it("runs a built-in tool inside the chat loop without Garmin MCP", async () => {
    const modelRequests: Record<string, unknown>[] = [];
    const intervalsRequests: string[] = [];
    let modelCall = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.startsWith("https://intervals.icu/")) {
          intervalsRequests.push(url);
          if (url.includes("/activities")) {
            return json([
              {
                id: "a1",
                name: "Morning Run",
                type: "Run",
                start_date_local: "2026-12-18T07:00:00",
                distance: 10000,
                moving_time: 3000,
                average_speed: 3.333,
                average_heartrate: 150,
                icu_training_load: 70,
              },
            ]);
          }
          return json([]);
        }
        if (url.startsWith("https://api.openai.test")) {
          const body = JSON.parse(String(init?.body ?? "{}")) as Record<
            string,
            unknown
          >;
          modelRequests.push(body);
          modelCall += 1;
          if (modelCall === 1) {
            return json({
              choices: [
                {
                  message: {
                    role: "assistant",
                    content: null,
                    tool_calls: [
                      {
                        id: "call_1",
                        type: "function",
                        function: {
                          name: "get_recent_activities",
                          arguments: JSON.stringify({ days: 7 }),
                        },
                      },
                    ],
                  },
                },
              ],
            });
          }
          return json({
            choices: [
              {
                message: {
                  role: "assistant",
                  content: "You ran 10 km yesterday.",
                },
              },
            ],
          });
        }
        return json({ error: "unexpected fetch" }, 500);
      }),
    );

    const events: ChatStreamEvent[] = [];
    const result = await runAiChat(
      {
        messages: [{ role: "user", content: "What did I run recently?" }],
        today: TODAY,
        weekStartsOn: 1,
        units: "metric",
        session: ctx.session,
      },
      { onEvent: (event) => events.push(event) },
    );

    expect(result).toEqual({
      reply: "You ran 10 km yesterday.",
      actions: [],
      pending: [],
    });

    const first = modelRequests[0] as {
      tools?: { function: { name: string } }[];
      messages: { role: string; content: string }[];
    };
    const toolNames = (first.tools ?? []).map((entry) => entry.function.name);
    expect(toolNames).toEqual([
      "mytempo_create_calendar_event",
      "mytempo_update_calendar_event",
      "mytempo_delete_calendar_event",
      "mytempo_get_calendar_events",
      "mytempo_get_activities",
      "mytempo_update_preferences",
      "mytempo_save_brain_entry",
      "mytempo_update_brain_entry",
      ...LOCAL_AI_TOOLS.map((tool) => tool.name),
    ]);
    expect(first.messages[0]?.content).toContain("get_recent_activities");
    expect(events).toContainEqual({
      type: "status",
      label: "Checking Get recent activities",
    });
    expect(events).toContainEqual({ type: "status", label: "Reviewing results" });

    const second = modelRequests[1] as {
      messages: { role: string; content: string }[];
    };
    const toolMessage = second.messages.find((message) => message.role === "tool");
    expect(toolMessage?.content).toContain("Morning Run");
    expect(toolMessage?.content).toContain("10 km");
    expect(toolMessage?.content).not.toContain("intervals-key-123456");
    // The snapshot plus the activities lookup both hit intervals.icu.
    expect(intervalsRequests.length).toBeGreaterThanOrEqual(2);
  });

  it("records a failed built-in tool call as a failed action", async () => {
    const modelRequests: Record<string, unknown>[] = [];
    let modelCall = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.startsWith("https://intervals.icu/")) return json([]);
        if (url.startsWith("https://api.openai.test")) {
          modelRequests.push(
            JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>,
          );
          modelCall += 1;
          if (modelCall === 1) {
            return json({
              choices: [
                {
                  message: {
                    role: "assistant",
                    content: null,
                    tool_calls: [
                      {
                        id: "call_1",
                        type: "function",
                        function: {
                          name: "get_activity_detail",
                          arguments: "{}",
                        },
                      },
                    ],
                  },
                },
              ],
            });
          }
          return json({
            choices: [
              { message: { role: "assistant", content: "Which activity?" } },
            ],
          });
        }
        return json({ error: "unexpected fetch" }, 500);
      }),
    );

    const result = await runAiChat({
      messages: [{ role: "user", content: "Show my tempo run" }],
      today: TODAY,
      weekStartsOn: 1,
      units: "metric",
      session: ctx.session,
    });

    expect(result.reply).toBe("Which activity?");
    expect(result.actions).toEqual([
      {
        tool: "get_activity_detail",
        label: "Get activity detail",
        ok: false,
        detail: "Error: Provide an activity_id or a query to find an activity.",
      },
    ]);
    const second = modelRequests[1] as {
      messages: { role: string; content: string }[];
    };
    expect(
      second.messages.find((message) => message.role === "tool")?.content,
    ).toContain("Error: Provide an activity_id or a query");
  });
});
