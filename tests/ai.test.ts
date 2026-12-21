import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildUserMessageContent,
  runAiChat,
  type ChatMessage,
} from "@/lib/ai/chat";
import {
  DEFAULT_AI_BASE_URL,
  DEFAULT_AI_MODEL,
  normalizeAiBaseUrl,
  resolveAiConfig,
  serverAiConfig,
  validateAiConnection,
} from "@/lib/ai/config";
import {
  AiRequestError,
  aiChatFailure,
  aiConnectFailure,
} from "@/lib/ai/errors";
import type { SessionPayload } from "@/lib/session";
import { aiBaseUrlSchema } from "@/lib/validation";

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

const originalEnv = {
  AI_API_KEY: process.env.AI_API_KEY,
  OPENAI_API_KEY: process.env.OPENAI_API_KEY,
  AI_BASE_URL: process.env.AI_BASE_URL,
  AI_MODEL: process.env.AI_MODEL,
};

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.AI_ALLOW_LOCAL;
  for (const key of Object.keys(originalEnv) as (keyof typeof originalEnv)[]) {
    const value = originalEnv[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe("AI config", () => {
  it("prefers session settings and falls back to server env keys", () => {
    delete process.env.AI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.AI_BASE_URL;
    delete process.env.AI_MODEL;

    expect(serverAiConfig()).toBeNull();
    expect(resolveAiConfig(makeSession())).toBeNull();
    expect(resolveAiConfig(null)).toBeNull();

    expect(
      resolveAiConfig(
        makeSession({
          aiApiKey: "sk-session-123456",
          aiBaseUrl: "https://api.example.com/v1/",
          aiModel: "custom-model",
        }),
      ),
    ).toEqual({
      apiKey: "sk-session-123456",
      baseUrl: "https://api.example.com/v1",
      model: "custom-model",
    });

    process.env.AI_API_KEY = "sk-server-123456";
    expect(serverAiConfig()).toEqual({
      apiKey: "sk-server-123456",
      baseUrl: DEFAULT_AI_BASE_URL,
      model: DEFAULT_AI_MODEL,
    });
    expect(resolveAiConfig(makeSession())?.apiKey).toBe("sk-server-123456");
    // Session key still wins over the server key.
    expect(
      resolveAiConfig(makeSession({ aiApiKey: "sk-session-123456" }))?.apiKey,
    ).toBe("sk-session-123456");

    delete process.env.AI_API_KEY;
    process.env.OPENAI_API_KEY = "sk-openai-env-123456";
    process.env.AI_BASE_URL = "https://gateway.example.com/v1/";
    process.env.AI_MODEL = "env-model";
    expect(serverAiConfig()).toEqual({
      apiKey: "sk-openai-env-123456",
      baseUrl: "https://gateway.example.com/v1",
      model: "env-model",
    });
    expect(normalizeAiBaseUrl(" https://api.openai.com/v1/// ")).toBe(
      "https://api.openai.com/v1",
    );
  });

  it("blocks private, loopback, and non-HTTPS base URLs", async () => {
    const blocked = [
      "http://api.example.com/v1",
      "https://localhost/v1",
      "http://127.0.0.1:4040/v1",
      "https://127.0.0.1/v1",
      "https://[::ffff:127.0.0.1]/v1",
      "https://10.0.0.5/v1",
      "https://192.168.1.10/v1",
      "https://metadata.google.internal/v1",
      "https://api.example.com/v1?debug=1",
    ];
    for (const aiBaseUrl of blocked) {
      expect(aiBaseUrlSchema.safeParse(aiBaseUrl).success, aiBaseUrl).toBe(
        false,
      );
      let thrown: unknown;
      try {
        resolveAiConfig(
          makeSession({ aiApiKey: "sk-session-123456", aiBaseUrl }),
        );
      } catch (error) {
        thrown = error;
      }
      expect(thrown, aiBaseUrl).toMatchObject({
        name: "AiRequestError",
        kind: "invalid_base_url",
      });
    }

    process.env.AI_API_KEY = "sk-server-123456";
    process.env.AI_BASE_URL = "http://169.254.169.254/latest";
    expect(serverAiConfig()).toBeNull();

    const fetchSpy = vi.fn();
    await expect(
      validateAiConnection(
        { apiKey: "sk-test-123456", baseUrl: "https://[::ffff:127.0.0.1]/v1" },
        { fetchImpl: fetchSpy as unknown as typeof fetch },
      ),
    ).rejects.toMatchObject({ kind: "invalid_base_url" });
    expect(fetchSpy).not.toHaveBeenCalled();

    process.env.AI_ALLOW_LOCAL = "1";
    process.env.AI_BASE_URL = "http://127.0.0.1:4040/v1";
    expect(serverAiConfig()?.baseUrl).toBe("http://127.0.0.1:4040/v1");
  });

  it("validates a key against the models endpoint", async () => {
    const requests: { url: string; auth: string | null }[] = [];
    const okFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      requests.push({
        url: String(input),
        auth: new Headers(init?.headers).get("authorization"),
      });
      return json({ data: [] });
    }) as typeof fetch;

    await expect(
      validateAiConnection(
        { apiKey: "sk-test-123456", baseUrl: "https://api.example.com/v1/", model: "my-model" },
        { fetchImpl: okFetch },
      ),
    ).resolves.toEqual({ baseUrl: "https://api.example.com/v1", model: "my-model" });
    expect(requests).toEqual([
      { url: "https://api.example.com/v1/models", auth: "Bearer sk-test-123456" },
    ]);

    const failWith = (status: number) =>
      (async () => new Response("{}", { status })) as typeof fetch;
    await expect(
      validateAiConnection({ apiKey: "sk-test-123456" }, { fetchImpl: failWith(401) }),
    ).rejects.toMatchObject({ kind: "unauthorized" });
    await expect(
      validateAiConnection({ apiKey: "sk-test-123456" }, { fetchImpl: failWith(404) }),
    ).rejects.toMatchObject({ kind: "not_found" });
    await expect(
      validateAiConnection({ apiKey: "sk-test-123456" }, { fetchImpl: failWith(429) }),
    ).rejects.toMatchObject({ kind: "rate_limited" });
    await expect(
      validateAiConnection({ apiKey: "sk-test-123456" }, { fetchImpl: failWith(500) }),
    ).rejects.toMatchObject({ kind: "upstream" });

    const networkFetch = (async () => {
      throw new TypeError("offline");
    }) as typeof fetch;
    await expect(
      validateAiConnection({ apiKey: "sk-test-123456" }, { fetchImpl: networkFetch }),
    ).rejects.toMatchObject({ kind: "network" });
  });

  it("maps failures to user-facing errors", () => {
    expect(aiConnectFailure(new AiRequestError("unauthorized", 401))).toMatchObject({
      status: 401,
      code: "invalid_ai_key",
      field: "apiKey",
    });
    expect(aiConnectFailure(new AiRequestError("not_found", 404))).toMatchObject({
      status: 404,
      code: "invalid_ai_base_url",
      field: "baseUrl",
    });
    expect(aiConnectFailure(new AiRequestError("invalid_base_url"))).toMatchObject({
      status: 400,
      code: "invalid_ai_base_url",
      field: "baseUrl",
    });
    expect(aiConnectFailure(new AiRequestError("rate_limited", 429))).toMatchObject({
      status: 429,
      code: "rate_limited",
    });
    expect(aiConnectFailure(new Error("boom"))).toMatchObject({
      status: 500,
      code: "internal_error",
    });

    expect(aiChatFailure(new AiRequestError("not_configured"))).toMatchObject({
      status: 409,
      code: "ai_not_configured",
    });
    expect(aiChatFailure(new AiRequestError("unauthorized", 401))).toMatchObject({
      status: 401,
      code: "ai_key_rejected",
    });
    expect(
      aiChatFailure(new AiRequestError("upstream", 500, "model overloaded")),
    ).toMatchObject({
      status: 502,
      code: "ai_provider_error",
      message: expect.stringContaining("model overloaded"),
    });
    expect(aiChatFailure(new AiRequestError("invalid_response"))).toMatchObject({
      code: "ai_invalid_response",
    });
  });
});

type StubOptions = {
  toolNames?: string[];
  modelReplies?: unknown[];
  toolResult?: unknown;
};

/** Stub fetch for both the MCP server and the OpenAI-compatible model. */
function stubNetwork(options: StubOptions = {}) {
  const toolNames = options.toolNames ?? [
    "create_workout",
    "schedule_workout",
    "today",
    "delete_workout",
    "update_workout",
    "create_workout_raw",
  ];
  const modelRequests: Record<string, unknown>[] = [];
  const toolCalls: { name: string; args: Record<string, unknown> }[] = [];
  const replies = options.modelReplies ?? [
    {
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
                  name: "create_workout",
                  arguments: JSON.stringify({
                    name: "5 × 1 km intervals",
                    sport: "running",
                    schedule_date: "2026-12-22",
                    steps: [
                      { kind: "warmup", duration: { type: "time", seconds: 600 } },
                      {
                        kind: "repeat",
                        times: 5,
                        steps: [
                          {
                            kind: "interval",
                            duration: { type: "distance", meters: 1000 },
                            target: { type: "pace", fastest: "4:30", slowest: "4:45" },
                          },
                          {
                            kind: "recovery",
                            duration: { type: "time", seconds: 90 },
                          },
                        ],
                      },
                    ],
                  }),
                },
              },
            ],
          },
        },
      ],
    },
    {
      choices: [
        {
          message: {
            role: "assistant",
            content:
              "I prepared \"5 × 1 km intervals\" for 2026-12-22. Confirm it below to send it to Garmin Connect.",
          },
        },
      ],
    },
  ];
  let modelCallIndex = 0;

  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith("https://mcp.example.com")) {
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        id?: number;
        method?: string;
        params?: { name?: string; arguments?: Record<string, unknown> };
      };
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
            tools: toolNames.map((name) => ({
              name,
              description: `Tool ${name}`,
              inputSchema: {
                type: "object",
                properties: {
                  name: { type: "string" },
                  sport: { type: "string" },
                  steps: { type: "array" },
                  schedule_date: { type: "string" },
                },
              },
              annotations: name.startsWith("delete")
                ? { destructiveHint: true }
                : undefined,
            })),
          },
        });
      }
      if (body.method === "tools/call") {
        toolCalls.push({
          name: body.params?.name ?? "",
          args: body.params?.arguments ?? {},
        });
        return json({
          jsonrpc: "2.0",
          id: body.id,
          result:
            options.toolResult ?? {
              content: [
                {
                  type: "text",
                  text: JSON.stringify({ ok: true, workoutId: 501 }),
                },
              ],
              structuredContent: { workoutId: 501 },
              isError: false,
            },
        });
      }
      return json({ jsonrpc: "2.0", id: body.id, result: null });
    }
    if (url.startsWith("https://api.openai.test")) {
      const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      modelRequests.push(body);
      const reply = replies[Math.min(modelCallIndex, replies.length - 1)];
      modelCallIndex += 1;
      return json(reply);
    }
    return json({ error: "unexpected fetch" }, 500);
  }) as typeof fetch;

  vi.stubGlobal("fetch", fetchImpl);
  return { modelRequests, toolCalls };
}

describe("AI chat loop", () => {
  const messages: ChatMessage[] = [
    { role: "user", content: "Create a 5 x 1 km interval run for Tuesday." },
  ];

  it("prepares the workout tool as a pending action without calling it", async () => {
    const { modelRequests, toolCalls } = stubNetwork();
    const session = makeSession({
      garminMcpUrl: MCP_URL,
      garminMcpToken: "gm_live_token_123456",
      aiApiKey: "sk-test-123456",
      aiBaseUrl: "https://api.openai.test/v1",
      aiModel: "test-model",
    });

    const result = await runAiChat({
      messages,
      today: TODAY,
      weekStartsOn: 1,
      units: "metric",
      session,
    });

    expect(result.reply).toBe(
      'I prepared "5 × 1 km intervals" for 2026-12-22. Confirm it below to send it to Garmin Connect.',
    );
    expect(result.actions).toEqual([]);
    expect(result.pending).toEqual([
      expect.objectContaining({
        id: "pending-0-0",
        tool: "create_workout",
        label: "Create workout: 5 × 1 km intervals",
        arguments: expect.objectContaining({
          name: "5 × 1 km intervals",
          sport: "running",
          schedule_date: "2026-12-22",
        }),
      }),
    ]);
    // Write tools never run inside the chat loop; the client confirms them.
    expect(toolCalls).toEqual([]);

    expect(modelRequests).toHaveLength(2);
    const first = modelRequests[0] as {
      model: string;
      tools: { function: { name: string } }[];
      messages: { role: string; content: string }[];
    };
    expect(first.model).toBe("test-model");
    // Destructive, update, and raw tools are never shown to the model.
    // Settings tools are always available; calendar tools need intervals.icu.
    expect(first.tools.map((entry) => entry.function.name)).toEqual([
      "mytempo_update_preferences",
      "mytempo_save_brain_entry",
      "mytempo_update_brain_entry",
      "create_workout",
      "schedule_workout",
      "today",
    ]);
    expect(first.messages[0]?.role).toBe("system");
    expect(first.messages[0]?.content).toContain(`Today is ${TODAY}`);
    expect(first.messages[0]?.content).toContain("Garmin MCP is connected.");
    expect(first.messages[0]?.content).toContain("Monday");

    const second = modelRequests[1] as {
      messages: { role: string; content: string; tool_call_id?: string }[];
    };
    const toolMessage = second.messages.find((message) => message.role === "tool");
    expect(toolMessage?.tool_call_id).toBe("call_1");
    expect(toolMessage?.content).toContain("Waiting for athlete confirmation");
    expect(toolMessage?.content).toContain("Nothing has been created");
  });

  it("falls back to the provider default when the model is missing", async () => {
    const models: string[] = [];
    const fallbackFetch = (async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      if (!String(input).includes("/chat/completions")) {
        return json({ error: "unexpected" }, 500);
      }
      const body = JSON.parse(String(init?.body ?? "{}")) as { model?: string };
      const model = body.model ?? "";
      models.push(model);
      if (model === "retired-model") {
        return json(
          { error: { message: "The model `retired-model` does not exist" } },
          404,
        );
      }
      return json({
        choices: [{ message: { role: "assistant", content: "Fallback worked." } }],
      });
    }) as typeof fetch;
    vi.stubGlobal("fetch", fallbackFetch);

    const result = await runAiChat({
      messages,
      today: TODAY,
      weekStartsOn: 1,
      units: "metric",
      session: makeSession({
        aiApiKey: "sk-test-123456",
        aiBaseUrl: "https://api.openai.com/v1",
        aiModel: "retired-model",
      }),
    });

    expect(result.reply).toBe("Fallback worked.");
    expect(models).toEqual(["retired-model", "gpt-4.1-mini"]);
  });

  it("tells the model when Garmin MCP is not connected and allows questions", async () => {
    const { modelRequests } = stubNetwork({
      modelReplies: [
        { choices: [{ message: { role: "assistant", content: "You trained well this week." } }] },
      ],
    });
    const session = makeSession({ aiApiKey: "sk-test-123456", aiBaseUrl: "https://api.openai.test/v1" });

    const result = await runAiChat({
      messages: [{ role: "user", content: "How was my week?" }],
      today: TODAY,
      weekStartsOn: 0,
      units: "imperial",
      session,
    });

    expect(result).toEqual({
      reply: "You trained well this week.",
      actions: [],
      pending: [],
    });
    const first = modelRequests[0] as {
      tools?: { function: { name: string } }[];
      messages: { content: string }[];
    };
    expect(first.tools?.map((entry) => entry.function.name)).toEqual([
      "mytempo_update_preferences",
      "mytempo_save_brain_entry",
      "mytempo_update_brain_entry",
    ]);
    expect(first.messages[0]?.content).toContain("Garmin MCP is not connected.");
    expect(first.messages[0]?.content).toContain("intervals.icu is not connected.");
    expect(first.messages[0]?.content).toContain("Sunday");
    expect(first.messages[0]?.content).toContain("imperial");
  });

  it("reports a read tool error to the model and records a failed action", async () => {
    const { modelRequests } = stubNetwork({
      toolResult: {
        content: [{ type: "text", text: "Garmin Connect rejected the request." }],
        isError: true,
      },
      modelReplies: [
        {
          choices: [
            {
              message: {
                role: "assistant",
                content: null,
                tool_calls: [
                  {
                    id: "call_9",
                    type: "function",
                    function: {
                      name: "today",
                      arguments: "{}",
                    },
                  },
                ],
              },
            },
          ],
        },
        {
          choices: [
            { message: { role: "assistant", content: "Garmin Connect could not read that data." } },
          ],
        },
      ],
    });

    const result = await runAiChat({
      messages,
      today: TODAY,
      weekStartsOn: 1,
      units: "metric",
      session: makeSession({
        garminMcpUrl: MCP_URL,
        aiApiKey: "sk-test-123456",
        aiBaseUrl: "https://api.openai.test/v1",
      }),
    });

    expect(result.reply).toBe("Garmin Connect could not read that data.");
    expect(result.pending).toEqual([]);
    expect(result.actions).toEqual([
      {
        tool: "today",
        label: "Today",
        ok: false,
        detail: "Garmin Connect rejected the request.",
      },
    ]);
    const second = modelRequests[1] as { messages: { role: string; content: string }[] };
    expect(second.messages.find((message) => message.role === "tool")?.content).toBe(
      "Garmin Connect rejected the request.",
    );
  });

  it("sends images as multimodal parts and falls back to text when rejected", async () => {
    const dataUrl = "data:image/png;base64,iVBORw0KGgo=";
    const requests: Array<{
      messages?: Array<{ role: string; content: unknown }>;
    }> = [];
    let modelCalls = 0;
    const fetchImpl = (async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      if (!String(input).startsWith("https://api.openai.test")) {
        return json({ error: "unexpected" }, 500);
      }
      requests.push(
        JSON.parse(String(init?.body ?? "{}")) as {
          messages?: Array<{ role: string; content: unknown }>;
        },
      );
      modelCalls += 1;
      if (modelCalls === 1) {
        return json({ error: { message: "image input is not supported" } }, 400);
      }
      return json({
        choices: [
          {
            message: {
              role: "assistant",
              content: "I can help with that run.",
            },
          },
        ],
      });
    }) as typeof fetch;
    vi.stubGlobal("fetch", fetchImpl);

    const result = await runAiChat({
      messages: [
        {
          role: "user",
          content: "What is in this picture?",
          attachments: [
            { kind: "image", name: "run.png", mimeType: "image/png", dataUrl },
          ],
        },
      ],
      today: TODAY,
      weekStartsOn: 1,
      units: "metric",
      session: makeSession({
        aiApiKey: "sk-test-123456",
        aiBaseUrl: "https://api.openai.test/v1",
      }),
    });

    expect(result.reply).toBe("I can help with that run.");
    expect(requests).toHaveLength(2);
    const firstUser = requests[0]?.messages?.filter(
      (message) => message.role === "user",
    ).pop();
    expect(Array.isArray(firstUser?.content)).toBe(true);
    expect(firstUser?.content).toEqual([
      {
        type: "text",
        text: expect.stringContaining("What is in this picture?"),
      },
      { type: "image_url", image_url: { url: dataUrl } },
    ]);
    const firstParts = firstUser?.content as Array<{ type: string; text?: string }>;
    expect(firstParts[0]?.text).toContain("The athlete attached an image.");

    const secondUser = requests[1]?.messages?.filter(
      (message) => message.role === "user",
    ).pop();
    expect(typeof secondUser?.content).toBe("string");
    expect(secondUser?.content).toContain(
      "Attached images were omitted because this model could not read them.",
    );
  });

  it("builds text for text files and multimodal parts for images", () => {
    const textOnly = buildUserMessageContent("Check this", [
      {
        kind: "file",
        name: "notes.txt",
        mimeType: "text/plain",
        text: "Mon: 5 km easy",
      },
    ]);
    expect(textOnly).toBe(
      'Check this\n\nAttached file "notes.txt":\nMon: 5 km easy',
    );

    const dataUrl = "data:image/jpeg;base64,AAAA";
    const multimodal = buildUserMessageContent("", [
      {
        kind: "image",
        name: "photo.jpg",
        mimeType: "image/jpeg",
        dataUrl,
      },
    ]);
    expect(multimodal).toEqual([
      {
        type: "text",
        text: "The athlete attached an image. Use it to answer or describe what you see.",
      },
      { type: "image_url", image_url: { url: dataUrl } },
    ]);
  });

  it("surfaces provider errors with friendly messages", async () => {
    const failingFetch = (async (input: RequestInfo | URL) => {
      if (String(input).includes("/chat/completions")) {
        return json({ error: { message: "Incorrect API key provided" } }, 401);
      }
      return json({ error: "unexpected" }, 500);
    }) as typeof fetch;
    vi.stubGlobal("fetch", failingFetch);

    await expect(
      runAiChat({
        messages,
        today: TODAY,
        weekStartsOn: 1,
        units: "metric",
        session: makeSession({
          aiApiKey: "sk-test-123456",
          aiBaseUrl: "https://api.openai.test/v1",
        }),
      }),
    ).rejects.toMatchObject({ name: "AiRequestError", kind: "unauthorized" });

    await expect(
      runAiChat({
        messages,
        today: TODAY,
        weekStartsOn: 1,
        units: "metric",
        session: makeSession(),
      }),
    ).rejects.toMatchObject({ name: "AiRequestError", kind: "not_configured" });
  });
});
