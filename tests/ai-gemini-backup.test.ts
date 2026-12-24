import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runAiChat, type ChatStreamEvent } from "@/lib/ai/chat";
import { resolveAiConfigs } from "@/lib/ai/config";
import { getAiProviderOption } from "@/lib/ai/providers";
import type { SessionPayload } from "@/lib/session";

const TODAY = "2026-12-19";
const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/openai";
const GROQ_BASE = "https://api.groq.com/openai/v1";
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
            name: "get_bad_schema_tool",
            description: "A tool whose schema needs cleanup",
            inputSchema: {
              $schema: "http://json-schema.org/draft-07/schema#",
              type: "object",
              additionalProperties: false,
              properties: {
                steps: {
                  type: "array",
                  items: {
                    type: "object",
                    additionalProperties: false,
                    properties: {
                      kind: { type: "string", enum: ["run", "rest"] },
                      count: {
                        type: "integer",
                        exclusiveMinimum: 0,
                        minimum: 1,
                      },
                    },
                    required: [],
                  },
                },
                note: {
                  oneOf: [{ type: "string" }, { type: "null" }],
                },
              },
              required: [],
            },
          },
        ],
      },
    });
  }
  return json({ jsonrpc: "2.0", id: body.id, result: null });
}

function findKeyDeep(value: unknown, key: string): boolean {
  if (Array.isArray(value)) return value.some((item) => findKeyDeep(item, key));
  if (value && typeof value === "object") {
    return Object.entries(value).some(
      ([entryKey, entryValue]) =>
        entryKey === key || findKeyDeep(entryValue, key),
    );
  }
  return false;
}

beforeEach(() => {
  for (const key of [
    "AI_PROVIDER",
    "AI_API_KEY",
    "AI_PROVIDER_API_KEY",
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
    "AI_BACKUP_PROVIDER",
    "AI_BACKUP_API_KEY",
    "AI_BACKUP_PROVIDER_API_KEY",
    "AI_BACKUP_BASE_URL",
    "AI_BACKUP_MODEL",
  ]) {
    vi.stubEnv(key, "");
  }
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("Gemini tool-call support", () => {
  it("replays thought signatures, keeps tool schemas Gemini-safe, and handles streamed tool calls", async () => {
    const modelRequests: Array<Record<string, unknown>> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.startsWith("https://mcp.example.com")) {
          return mcpResponse(
            JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>,
          );
        }
        if (url.startsWith(GEMINI_BASE)) {
          modelRequests.push(
            JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>,
          );
          if (modelRequests.length === 1) {
            // Gemini streams a complete tool call without an index.
            return sseResponse([
              'data: {"choices":[{"delta":{"tool_calls":[{"id":"call_sig_1","type":"function","extra_content":{"google":{"thought_signature":"sig-opaque-123"}},"function":{"name":"mytempo_update_preferences","arguments":"{\\"theme\\":\\"dark\\"}"}}]},"finish_reason":"tool_calls"}]}\n\n',
              "data: [DONE]\n\n",
            ]);
          }
          return sseResponse([
            'data: {"choices":[{"delta":{"content":"Theme "}}]}\n\n',
            'data: {"choices":[{"delta":{"content":"updated."}}]}\n\n',
            "data: [DONE]\n\n",
          ]);
        }
        return json({ error: "unexpected fetch" }, 500);
      }),
    );

    const events: ChatStreamEvent[] = [];
    const result = await runAiChat(
      {
        messages: [{ role: "user", content: "Use dark mode." }],
        today: TODAY,
        weekStartsOn: 1,
        units: "metric",
        session: makeSession({
          aiApiKey: "AIzaTestGeminiKey123456",
          aiBaseUrl: GEMINI_BASE,
          aiModel: "gemini-3-flash-preview",
          garminMcpUrl: MCP_URL,
          garminMcpToken: "gm_live_token_123456",
        }),
      },
      { onEvent: (event) => events.push(event) },
    );

    expect(result.reply).toBe("Theme updated.");
    expect(result.pending).toEqual([
      expect.objectContaining({
        tool: "mytempo_update_preferences",
        arguments: { theme: "dark" },
      }),
    ]);
    expect(modelRequests).toHaveLength(2);

    const first = modelRequests[0] as {
      tools: Array<{
        function: { name: string; parameters: Record<string, unknown> };
      }>;
    };
    const badTool = first.tools.find(
      (entry) => entry.function.name === "get_bad_schema_tool",
    );
    expect(badTool).toBeTruthy();
    const params = badTool!.function.parameters as {
      type: string;
      required?: unknown;
      additionalProperties?: unknown;
      $schema?: unknown;
      properties: {
        steps: {
          items: {
            properties: { count: Record<string, unknown> };
            required?: unknown;
          };
        };
        note: Record<string, unknown>;
      };
    };
    expect(params.type).toBe("object");
    expect(params.additionalProperties).toBeUndefined();
    expect(params.$schema).toBeUndefined();
    expect(params.required).toBeUndefined();
    expect(findKeyDeep(params, "additionalProperties")).toBe(false);
    expect(findKeyDeep(params, "exclusiveMinimum")).toBe(false);
    expect(params.properties.steps.items.required).toBeUndefined();
    expect(params.properties.steps.items.properties.count).toEqual({
      type: "integer",
      minimum: 1,
    });
    expect(params.properties.note).toEqual({
      anyOf: [{ type: "string" }],
      nullable: true,
    });

    const second = modelRequests[1] as {
      messages: Array<{
        role: string;
        tool_calls?: Array<{ extra_content?: unknown }>;
      }>;
    };
    const assistantToolMessage = second.messages.find(
      (message) => message.role === "assistant" && message.tool_calls,
    );
    expect(assistantToolMessage?.tool_calls?.[0]?.extra_content).toEqual({
      google: { thought_signature: "sig-opaque-123" },
    });
    expect(events.filter((event) => event.type === "delta")).toEqual([
      { type: "delta", text: "Theme " },
      { type: "delta", text: "updated." },
    ]);
  });

  it("preserves thought signatures from non-streaming tool calls", async () => {
    const modelRequests: Array<Record<string, unknown>> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        if (!String(input).startsWith(GEMINI_BASE)) {
          return json({ error: "unexpected fetch" }, 500);
        }
        modelRequests.push(
          JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>,
        );
        if (modelRequests.length === 1) {
          return json({
            choices: [
              {
                message: {
                  role: "assistant",
                  content: null,
                  tool_calls: [
                    {
                      id: "call_sig_2",
                      type: "function",
                      extra_content: {
                        google: { thought_signature: "sig-json-456" },
                      },
                      function: {
                        name: "mytempo_update_preferences",
                        arguments: JSON.stringify({ theme: "light" }),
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
            { message: { role: "assistant", content: "Updated to light." } },
          ],
        });
      }),
    );

    const result = await runAiChat({
      messages: [{ role: "user", content: "Use light mode." }],
      today: TODAY,
      weekStartsOn: 1,
      units: "metric",
      session: makeSession({
        aiApiKey: "AIzaTestGeminiKey123456",
        aiBaseUrl: GEMINI_BASE,
        aiModel: "gemini-3-flash-preview",
      }),
    });

    expect(result.reply).toBe("Updated to light.");
    expect(modelRequests).toHaveLength(2);
    const second = modelRequests[1] as {
      messages: Array<{
        role: string;
        tool_calls?: Array<{ extra_content?: unknown }>;
      }>;
    };
    const assistantToolMessage = second.messages.find(
      (message) => message.role === "assistant" && message.tool_calls,
    );
    expect(assistantToolMessage?.tool_calls?.[0]?.extra_content).toEqual({
      google: { thought_signature: "sig-json-456" },
    });
  });
});

describe("Gemini error handling", () => {
  it("retries without streaming when a stream request is rejected and forwards the reply", async () => {
    const requests: Array<Record<string, unknown>> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        if (!String(input).startsWith("https://api.openai.test")) {
          return json({ error: "unexpected fetch" }, 500);
        }
        requests.push(
          JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>,
        );
        if (requests.length === 1) {
          return json(
            { error: { message: "stream is not supported for this model" } },
            400,
          );
        }
        return json({
          choices: [
            { message: { role: "assistant", content: "Plain JSON answer." } },
          ],
        });
      }),
    );

    const events: ChatStreamEvent[] = [];
    const result = await runAiChat(
      {
        messages: [{ role: "user", content: "Hello" }],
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

    expect(result.reply).toBe("Plain JSON answer.");
    expect(requests).toHaveLength(2);
    expect(requests[0]?.stream).toBe(true);
    expect(requests[1]?.stream).toBeUndefined();
    expect(events).toContainEqual({
      type: "delta",
      text: "Plain JSON answer.",
    });
  });

  it("treats a Google 'API key not valid' 400 as a rejected key", async () => {
    const fetchMock = vi.fn(async () =>
      json(
        {
          error: {
            code: 400,
            message: "API key not valid. Please pass a valid API key.",
            status: "INVALID_ARGUMENT",
          },
        },
        400,
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      runAiChat({
        messages: [{ role: "user", content: "Hello" }],
        today: TODAY,
        weekStartsOn: 1,
        units: "metric",
        session: makeSession({
          aiApiKey: "AIzaTestGeminiKey123456",
          aiBaseUrl: GEMINI_BASE,
          aiModel: "gemini-2.5-flash",
        }),
      }),
    ).rejects.toMatchObject({ name: "AiRequestError", kind: "unauthorized" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("retries without tools when the provider rejects tool calls", async () => {
    const requests: Array<Record<string, unknown>> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        if (!String(input).startsWith(GEMINI_BASE)) {
          return json({ error: "unexpected fetch" }, 500);
        }
        requests.push(
          JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>,
        );
        if (requests.length === 1) {
          return json(
            {
              error: {
                message:
                  "Function call is missing a thought_signature in functionCall parts.",
              },
            },
            400,
          );
        }
        return sseResponse([
          'data: {"choices":[{"delta":{"content":"Answer without tools."}}]}\n\n',
          "data: [DONE]\n\n",
        ]);
      }),
    );

    const events: ChatStreamEvent[] = [];
    const result = await runAiChat(
      {
        messages: [{ role: "user", content: "Hello" }],
        today: TODAY,
        weekStartsOn: 1,
        units: "metric",
        session: makeSession({
          aiApiKey: "AIzaTestGeminiKey123456",
          aiBaseUrl: GEMINI_BASE,
          aiModel: "gemini-3-flash-preview",
        }),
      },
      { onEvent: (event) => events.push(event) },
    );

    expect(result.reply).toBe("Answer without tools.");
    expect(requests).toHaveLength(2);
    expect(requests[0]?.tools).toBeDefined();
    expect(requests[1]?.tools).toBeUndefined();
    expect(requests[1]?.tool_choice).toBeUndefined();
    expect(events).toContainEqual({
      type: "status",
      label: "Retrying without tools",
    });
  });
});

describe("backup AI provider", () => {
  it("resolves the primary config plus a server Groq backup", () => {
    vi.stubEnv("GROQ_API_KEY", "gsk_backup_123456");
    const configs = resolveAiConfigs(
      makeSession({
        aiApiKey: "AIzaTestGeminiKey123456",
        aiBaseUrl: GEMINI_BASE,
        aiModel: "gemini-2.5-flash",
      }),
    );
    expect(configs).toEqual([
      {
        apiKey: "AIzaTestGeminiKey123456",
        baseUrl: GEMINI_BASE,
        model: "gemini-2.5-flash",
      },
      {
        apiKey: "gsk_backup_123456",
        baseUrl: GROQ_BASE,
        model: "openai/gpt-oss-120b",
      },
    ]);
    expect(resolveAiConfigs(makeSession())).toHaveLength(1);
  });

  it("falls back to Groq when the primary provider fails", async () => {
    vi.stubEnv("GROQ_API_KEY", "gsk_backup_123456");
    const requests: Array<{ url: string; auth: string | null; body: Record<string, unknown> }> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        requests.push({
          url,
          auth: new Headers(init?.headers).get("authorization"),
          body: JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>,
        });
        if (url.startsWith("https://api.openai.test")) {
          return json({ error: { message: "provider down" } }, 500);
        }
        if (url.startsWith(GROQ_BASE)) {
          return sseResponse([
            'data: {"choices":[{"delta":{"content":"Backup reply."}}]}\n\n',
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
          aiApiKey: "sk-primary-123456",
          aiBaseUrl: "https://api.openai.test/v1",
        }),
      },
      { onEvent: (event) => events.push(event) },
    );

    expect(result.reply).toBe("Backup reply.");
    expect(requests).toHaveLength(2);
    expect(requests[0]?.url).toBe("https://api.openai.test/v1/chat/completions");
    expect(requests[1]?.url).toBe(`${GROQ_BASE}/chat/completions`);
    expect(requests[1]?.auth).toBe("Bearer gsk_backup_123456");
    expect(requests[1]?.body.model).toBe(
      getAiProviderOption("groq").defaultModel,
    );
    expect(events).toContainEqual({
      type: "status",
      label: "Trying backup AI provider",
    });
    expect(events).toContainEqual({ type: "delta", text: "Backup reply." });
  });

  it("strips Gemini thought signatures when the backup provider takes over", async () => {
    vi.stubEnv("GROQ_API_KEY", "gsk_backup_123456");
    const groqRequests: Array<Record<string, unknown>> = [];
    let primaryCalls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.startsWith(GEMINI_BASE)) {
          primaryCalls += 1;
          if (primaryCalls === 1) {
            return sseResponse([
              'data: {"choices":[{"delta":{"tool_calls":[{"id":"call_sig_3","type":"function","extra_content":{"google":{"thought_signature":"sig-secret"}},"function":{"name":"mytempo_update_preferences","arguments":"{\\"theme\\":\\"dark\\"}"}}]}}]}\n\n',
              "data: [DONE]\n\n",
            ]);
          }
          return json({ error: { message: "backend overloaded" } }, 500);
        }
        if (url.startsWith(GROQ_BASE)) {
          groqRequests.push(
            JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>,
          );
          return sseResponse([
            'data: {"choices":[{"delta":{"content":"Handled by backup."}}]}\n\n',
            "data: [DONE]\n\n",
          ]);
        }
        return json({ error: "unexpected fetch" }, 500);
      }),
    );

    const result = await runAiChat(
      {
        messages: [{ role: "user", content: "Use dark mode." }],
        today: TODAY,
        weekStartsOn: 1,
        units: "metric",
        session: makeSession({
          aiApiKey: "AIzaTestGeminiKey123456",
          aiBaseUrl: GEMINI_BASE,
          aiModel: "gemini-3-flash-preview",
        }),
      },
      { onEvent: () => {} },
    );

    expect(result.reply).toBe("Handled by backup.");
    expect(groqRequests).toHaveLength(1);
    const messages = groqRequests[0]?.messages as Array<{
      role: string;
      tool_calls?: Array<Record<string, unknown>>;
    }>;
    const assistantToolMessage = messages.find(
      (message) => message.role === "assistant" && message.tool_calls,
    );
    expect(assistantToolMessage?.tool_calls?.[0]).toBeDefined();
    expect(assistantToolMessage?.tool_calls?.[0]).not.toHaveProperty(
      "extra_content",
    );
    expect(assistantToolMessage?.tool_calls?.[0]?.function).toMatchObject({
      name: "mytempo_update_preferences",
    });
  });

  it("does not fall back after text has already streamed", async () => {
    vi.stubEnv("GROQ_API_KEY", "gsk_backup_123456");
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (!String(input).startsWith("https://api.openai.test")) {
        return json({ error: "unexpected fetch" }, 500);
      }
      const encoder = new TextEncoder();
      let step = 0;
      const body = new ReadableStream<Uint8Array>({
        pull(controller) {
          if (step === 0) {
            controller.enqueue(
              encoder.encode(
                'data: {"choices":[{"delta":{"content":"Partial"}}]}\n\n',
              ),
            );
            step = 1;
          } else {
            controller.error(new Error("connection reset"));
          }
        },
      });
      return new Response(body, {
        status: 200,
        headers: { "content-type": "text/event-stream" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const events: ChatStreamEvent[] = [];
    await expect(
      runAiChat(
        {
          messages: [{ role: "user", content: "How was my week?" }],
          today: TODAY,
          weekStartsOn: 1,
          units: "metric",
          session: makeSession({
            aiApiKey: "sk-primary-123456",
            aiBaseUrl: "https://api.openai.test/v1",
          }),
        },
        { onEvent: (event) => events.push(event) },
      ),
    ).rejects.toMatchObject({ name: "AiRequestError", kind: "network" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(events).toContainEqual({ type: "delta", text: "Partial" });
    expect(events).not.toContainEqual({
      type: "status",
      label: "Trying backup AI provider",
    });
  });

  it("does not fall back when the request was aborted", async () => {
    vi.stubEnv("GROQ_API_KEY", "gsk_backup_123456");
    const controller = new AbortController();
    const fetchMock = vi.fn(async () => {
      controller.abort();
      throw new TypeError("aborted");
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      runAiChat({
        messages: [{ role: "user", content: "Hello" }],
        today: TODAY,
        weekStartsOn: 1,
        units: "metric",
        session: makeSession({
          aiApiKey: "sk-primary-123456",
          aiBaseUrl: "https://api.openai.test/v1",
        }),
        signal: controller.signal,
      }),
    ).rejects.toMatchObject({ name: "AiRequestError" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
