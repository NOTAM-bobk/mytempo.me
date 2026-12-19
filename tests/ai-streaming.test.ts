import { afterEach, describe, expect, it, vi } from "vitest";
import { runAiChat, type ChatStreamEvent } from "@/lib/ai/chat";
import { describeToolCall } from "@/lib/ai/chat-events";
import type { SessionPayload } from "@/lib/session";

const TODAY = "2026-12-19";
const MCP_URL = "https://mcp.example.com/mcp";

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

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function sseResponse(chunks: string[]): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
  return new Response(body, {
    status: 200,
    headers: { "content-type": "text/event-stream" },
  });
}

function mcpResponse(body: Record<string, unknown>): Response {
  if (body.method === "initialize") {
    return json({
      jsonrpc: "2.0",
      id: body.id,
      result: {
        protocolVersion: "2025-06-18",
        serverInfo: { name: "Mock Garmin MCP" },
        capabilities: { tools: {} },
      },
    });
  }
  if (body.method === "notifications/initialized") {
    return new Response(null, { status: 202 });
  }
  if (body.method === "tools/list") {
    return json({
      jsonrpc: "2.0",
      id: body.id,
      result: {
        tools: [
          {
            name: "create_workout",
            description: "Create a workout",
            inputSchema: {
              type: "object",
              properties: {
                name: { type: "string" },
                sport: { type: "string" },
                schedule_date: { type: "string" },
                steps: { type: "array" },
              },
            },
          },
        ],
      },
    });
  }
  return json({ jsonrpc: "2.0", id: body.id, result: null });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AI streaming", () => {
  it("streams content deltas and status events", async () => {
    const modelRequests: Record<string, unknown>[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.startsWith("https://api.openai.test")) {
          modelRequests.push(
            JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>,
          );
          return sseResponse([
            'data: {"choices":[{"delta":{"content":"You "}}]}\n\n',
            'data: {"choices":[{"delta":{"content":"trained well."}}]}\n\n',
            "data: [DONE]\n\n",
          ]);
        }
        return json({ error: "unexpected fetch" }, 500);
      }),
    );

    const events: ChatStreamEvent[] = [];
    const result = await runAiChat(
      {
        messages: [{ role: "user", content: "How was my week?" }],
        today: TODAY,
        weekStartsOn: 1,
        units: "metric",
        session: makeSession({
          aiApiKey: "sk-test-123456",
          aiBaseUrl: "https://api.openai.test/v1",
        }),
      },
      { onEvent: (event) => events.push(event) },
    );

    expect(result).toEqual({
      reply: "You trained well.",
      actions: [],
      pending: [],
    });
    expect(events).toContainEqual({
      type: "status",
      label: "Reading your recent training",
    });
    expect(events).toContainEqual({ type: "status", label: "Thinking" });
    expect(events.filter((event) => event.type === "delta")).toEqual([
      { type: "delta", text: "You " },
      { type: "delta", text: "trained well." },
    ]);
    const first = modelRequests[0] as { stream?: boolean };
    expect(first.stream).toBe(true);
  });

  it("assembles streamed tool-call arguments and holds the write", async () => {
    const modelRequests: Record<string, unknown>[] = [];
    const toolCalls: string[] = [];
    let modelCall = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.startsWith("https://mcp.example.com")) {
          const body = JSON.parse(String(init?.body ?? "{}")) as Record<
            string,
            unknown
          > & { params?: { name?: string } };
          if (body.method === "tools/call") {
            toolCalls.push(body.params?.name ?? "");
          }
          return mcpResponse(body);
        }
        const body = JSON.parse(String(init?.body ?? "{}")) as Record<
          string,
          unknown
        >;
        modelRequests.push(body);
        modelCall += 1;
        if (modelCall === 1) {
          return sseResponse([
            'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_1","type":"function","function":{"name":"create_workout","arguments":"{\\"name\\":\\"5 × 1 km"}}]}}]}\n\n',
            'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":" intervals\\",\\"sport\\":\\"running\\"}"}}]}}]}\n\n',
            "data: [DONE]\n\n",
          ]);
        }
        return sseResponse([
          'data: {"choices":[{"delta":{"content":"I prepared "}}]}\n\n',
          'data: {"choices":[{"delta":{"content":"the workout. Confirm it below."}}]}\n\n',
          "data: [DONE]\n\n",
        ]);
      }),
    );

    const events: ChatStreamEvent[] = [];
    const result = await runAiChat(
      {
        messages: [{ role: "user", content: "Make me a workout." }],
        today: TODAY,
        weekStartsOn: 1,
        units: "metric",
        session: makeSession({
          aiApiKey: "sk-test-123456",
          aiBaseUrl: "https://api.openai.test/v1",
          garminMcpUrl: MCP_URL,
          garminMcpToken: "gm_live_token_123456",
        }),
      },
      { onEvent: (event) => events.push(event) },
    );

    expect(result.reply).toBe("I prepared the workout. Confirm it below.");
    expect(result.actions).toEqual([]);
    expect(result.pending).toEqual([
      {
        id: "pending-0-0",
        tool: "create_workout",
        label: "Create workout: 5 × 1 km intervals",
        arguments: { name: "5 × 1 km intervals", sport: "running" },
      },
    ]);
    // The write tool is never called during the stream.
    expect(toolCalls).toEqual([]);
    expect(events).toContainEqual({
      type: "status",
      label: "Waiting for confirmation: Create workout: 5 × 1 km intervals",
    });
    expect(events).toContainEqual({ type: "status", label: "Reviewing results" });
    expect(events.filter((event) => event.type === "delta")).toEqual([
      { type: "delta", text: "I prepared " },
      { type: "delta", text: "the workout. Confirm it below." },
    ]);

    expect(modelRequests).toHaveLength(2);
    const first = modelRequests[0] as { stream?: boolean };
    expect(first.stream).toBe(true);
    const second = modelRequests[1] as {
      messages: { role: string; content: string | null; tool_calls?: unknown }[];
    };
    const toolMessage = second.messages.find((message) => message.role === "tool");
    expect(toolMessage?.content).toContain("Waiting for athlete confirmation");
    const assistantMessage = second.messages.find(
      (message) => message.role === "assistant" && message.tool_calls,
    );
    expect(assistantMessage).toBeTruthy();
  });

  it("falls back to a JSON response when the provider ignores stream", async () => {
    let modelCall = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        if (String(input).startsWith("https://api.openai.test")) {
          modelCall += 1;
          return json({
            choices: [
              {
                message: {
                  role: "assistant",
                  content: "Plain JSON reply.",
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
        messages: [{ role: "user", content: "Hello" }],
        today: TODAY,
        weekStartsOn: 0,
        units: "metric",
        session: makeSession({
          aiApiKey: "sk-test-123456",
          aiBaseUrl: "https://api.openai.test/v1",
        }),
      },
      { onEvent: (event) => events.push(event) },
    );

    expect(modelCall).toBe(1);
    expect(result.reply).toBe("Plain JSON reply.");
    expect(events.filter((event) => event.type === "delta")).toEqual([]);
  });
});

describe("describeToolCall", () => {
  it("formats workout write labels", () => {
    expect(
      describeToolCall("create_workout", { name: "Tempo run" }),
    ).toBe("Create workout: Tempo run");
    expect(
      describeToolCall("schedule_workout", {
        workout_id: 501,
        schedule_date: "2026-12-22",
      }),
    ).toBe("Schedule workout #501 for 2026-12-22");
    expect(describeToolCall("today", {})).toBe("Today");
  });
});
