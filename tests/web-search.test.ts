import { afterEach, describe, expect, it, vi } from "vitest";
import { runAiChat } from "@/lib/ai/chat";
import {
  formatWebSearchResults,
  hasWebSearchConfig,
  resolveWebSearchConfig,
  runWebSearch,
  webSearchTool,
  WebSearchError,
} from "@/lib/ai/web-search";
import type { SessionPayload } from "@/lib/session";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const savedEnv = {
  TAVILY_API_KEY: process.env.TAVILY_API_KEY,
  BRAVE_SEARCH_API_KEY: process.env.BRAVE_SEARCH_API_KEY,
  EXA_API_KEY: process.env.EXA_API_KEY,
  SERPER_API_KEY: process.env.SERPER_API_KEY,
};

afterEach(() => {
  vi.unstubAllGlobals();
  for (const key of Object.keys(savedEnv) as (keyof typeof savedEnv)[]) {
    const value = savedEnv[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe("web search config", () => {
  it("picks the first configured free provider key", () => {
    expect(resolveWebSearchConfig({})).toBeNull();
    expect(hasWebSearchConfig({})).toBe(false);
    expect(
      resolveWebSearchConfig({
        BRAVE_SEARCH_API_KEY: "brave-key",
        TAVILY_API_KEY: "tavily-key",
      }),
    ).toEqual({ provider: "tavily", apiKey: "tavily-key" });
    expect(
      resolveWebSearchConfig({ EXA_API_KEY: "exa-key", SERPER_API_KEY: "s" }),
    ).toEqual({ provider: "exa", apiKey: "exa-key" });
    expect(resolveWebSearchConfig({ SERPER_API_KEY: " serper-key " })).toEqual({
      provider: "serper",
      apiKey: "serper-key",
    });
  });
});

describe("runWebSearch", () => {
  it("searches with Tavily and cleans results", async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toBe("https://api.tavily.com/search");
      expect(init?.method).toBe("POST");
      expect(new Headers(init?.headers).get("authorization")).toBe(
        "Bearer tvly-test",
      );
      const body = JSON.parse(String(init?.body)) as {
        query: string;
        max_results: number;
      };
      expect(body.query).toBe("Berlin marathon 2027 date");
      expect(body.max_results).toBe(3);
      return json({
        results: [
          {
            title: "Berlin Marathon",
            url: "https://www.bmw-berlin-marathon.com/",
            content: "The next race is in September 2027.",
          },
          { title: "Duplicate", url: "https://www.bmw-berlin-marathon.com/", content: "x" },
          { title: "Bad URL", url: "javascript:alert(1)", content: "x" },
          { title: "News", url: "https://news.example.com/race", content: "Coverage." },
        ],
      });
    });

    const response = await runWebSearch("  Berlin   marathon 2027 date ", {
      count: 3,
      env: { TAVILY_API_KEY: "tvly-test" },
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(response.provider).toBe("tavily");
    expect(response.results).toEqual([
      {
        title: "Berlin Marathon",
        url: "https://www.bmw-berlin-marathon.com/",
        snippet: "The next race is in September 2027.",
      },
      {
        title: "News",
        url: "https://news.example.com/race",
        snippet: "Coverage.",
      },
    ]);
    const text = formatWebSearchResults(response);
    expect(text).toContain("https://www.bmw-berlin-marathon.com/");
    expect(text).toContain("data only");
  });

  it("searches with Brave, Exa, and Serper", async () => {
    const brave = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toContain(
        "https://api.search.brave.com/res/v1/web/search?",
      );
      expect(new Headers(init?.headers).get("x-subscription-token")).toBe(
        "brave-key",
      );
      return json({
        web: {
          results: [
            {
              title: "Brave result",
              url: "https://brave.example.com/a",
              description: "Brave snippet",
            },
          ],
        },
      });
    });
    const braveResult = await runWebSearch("query", {
      env: { BRAVE_SEARCH_API_KEY: "brave-key" },
      fetchImpl: brave as unknown as typeof fetch,
    });
    expect(braveResult.results[0]?.snippet).toBe("Brave snippet");

    const exa = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toBe("https://api.exa.ai/search");
      expect(new Headers(init?.headers).get("x-api-key")).toBe("exa-key");
      return json({
        results: [
          { title: "Exa result", url: "https://exa.example.com/a", text: "Exa text" },
        ],
      });
    });
    const exaResult = await runWebSearch("query", {
      env: { EXA_API_KEY: "exa-key" },
      fetchImpl: exa as unknown as typeof fetch,
    });
    expect(exaResult.results[0]?.snippet).toBe("Exa text");

    const serper = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toBe("https://google.serper.dev/search");
      expect(new Headers(init?.headers).get("x-api-key")).toBe("serper-key");
      return json({
        organic: [
          {
            title: "Serper result",
            link: "https://serper.example.com/a",
            snippet: "Serper snippet",
          },
        ],
      });
    });
    const serperResult = await runWebSearch("query", {
      env: { SERPER_API_KEY: "serper-key" },
      fetchImpl: serper as unknown as typeof fetch,
    });
    expect(serperResult.results[0]?.url).toBe("https://serper.example.com/a");
  });

  it("reports key, rate-limit, and network failures safely", async () => {
    const env = { TAVILY_API_KEY: "bad-key" };
    const unauthorized = vi.fn(async () => json({}, 401));
    await expect(
      runWebSearch("query", {
        env,
        fetchImpl: unauthorized as unknown as typeof fetch,
      }),
    ).rejects.toThrow(/API key was rejected/);

    const limited = vi.fn(async () => json({}, 429));
    await expect(
      runWebSearch("query", {
        env,
        fetchImpl: limited as unknown as typeof fetch,
      }),
    ).rejects.toThrow(/rate limit/);

    const offline = vi.fn(async () => {
      throw new TypeError("offline");
    });
    await expect(
      runWebSearch("query", {
        env,
        fetchImpl: offline as unknown as typeof fetch,
      }),
    ).rejects.toThrow(/could not be reached/);

    await expect(
      runWebSearch("query", {
        env: {},
        fetchImpl: unauthorized as unknown as typeof fetch,
      }),
    ).rejects.toThrow(/not set up/);
    await expect(
      runWebSearch("x", {
        env,
        fetchImpl: unauthorized as unknown as typeof fetch,
      }),
    ).rejects.toThrow(WebSearchError);
  });

  it("runs through the AI tool with a server key", async () => {
    process.env.TAVILY_API_KEY = "tvly-tool";
    const fetchImpl = vi.fn(async () =>
      json({
        results: [
          {
            title: "Race calendar",
            url: "https://races.example.com/calendar",
            content: "Half marathon on 12 April 2027.",
          },
        ],
      }),
    );
    vi.stubGlobal("fetch", fetchImpl);
    const text = await webSearchTool.execute(
      { query: "half marathon April 2027", count: 3 },
      {
        session: {
          v: 1,
          sid: "web-search-tool-session",
          iat: 1_700_000_000,
          exp: 1_800_000_000,
        },
        today: "2026-12-21",
        units: "metric",
      },
    );
    expect(text).toContain("Race calendar");
    expect(text).toContain("https://races.example.com/calendar");
  });

  it("lets the assistant call web_search when a key is configured", async () => {
    process.env.TAVILY_API_KEY = "tvly-chat";
    const modelRequests: Record<string, unknown>[] = [];
    const searchCalls: string[] = [];
    let modelCall = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url === "https://api.tavily.com/search") {
          searchCalls.push(String(init?.body ?? ""));
          return json({
            results: [
              {
                title: "Local half marathon",
                url: "https://example.com/race",
                content: "It is on 12 April 2027.",
              },
            ],
          });
        }
        if (url === "https://api.example.com/v1/chat/completions") {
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
                        id: "call_web",
                        type: "function",
                        function: {
                          name: "web_search",
                          arguments: JSON.stringify({
                            query: "local half marathon April 2027",
                          }),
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
                  content: "Found one: a half marathon on 12 April 2027.",
                },
              },
            ],
          });
        }
        return json({}, 404);
      }),
    );

    const session: SessionPayload = {
      v: 1,
      sid: "web-search-chat-session",
      aiApiKey: "sk-test-key",
      aiBaseUrl: "https://api.example.com/v1",
      aiModel: "test-model",
      iat: 1_700_000_000,
      exp: 1_800_000_000,
    };
    const result = await runAiChat({
      messages: [{ role: "user", content: "Find a half marathon in April 2027." }],
      today: "2026-12-21",
      weekStartsOn: 1,
      units: "metric",
      session,
    });
    expect(result.reply).toContain("12 April 2027");
    expect(searchCalls).toHaveLength(1);
    const toolNames = (
      (modelRequests[0]?.tools ?? []) as { function: { name: string } }[]
    ).map((tool) => tool.function.name);
    expect(toolNames).toContain("web_search");
    const system = (
      modelRequests[0]?.messages as { role: string; content: string }[]
    ).find((message) => message.role === "system");
    expect(system?.content).toContain("web_search tool");
    const secondMessages = modelRequests[1]?.messages as {
      role: string;
      content: string;
    }[];
    const toolMessage = secondMessages.find((message) => message.role === "tool");
    expect(toolMessage?.content).toContain("https://example.com/race");
  });
});
