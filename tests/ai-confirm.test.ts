import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  confirmActionsRequestSchema,
  executeConfirmedWorkoutActions,
  isConfirmableWorkoutTool,
} from "@/lib/ai/confirm";
import type { SessionPayload } from "@/lib/session";

const MCP_URL = "https://mcp.example.com/mcp";

const readSessionFromCookies = vi.fn<() => Promise<SessionPayload | null>>();

vi.mock("@/lib/session-server", () => ({
  readSessionFromCookies: () => readSessionFromCookies(),
}));

import { POST } from "@/app/api/ai/confirm/route";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function stubMcp() {
  const toolCalls: { name: string; args: Record<string, unknown> }[] = [];
  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (!url.startsWith("https://mcp.example.com")) {
        return json({ error: "unexpected fetch" }, 500);
      }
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
            tools: [
              {
                name: "create_workout",
                description: "Create a workout",
                inputSchema: { type: "object", properties: {} },
              },
              {
                name: "schedule_workout",
                description: "Schedule a workout",
                inputSchema: { type: "object", properties: {} },
              },
              {
                name: "delete_workout",
                description: "Delete a workout",
                inputSchema: { type: "object", properties: {} },
                annotations: { destructiveHint: true },
              },
              {
                name: "today",
                description: "Current date",
                inputSchema: { type: "object", properties: {} },
              },
            ],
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
          result: {
            content: [
              { type: "text", text: JSON.stringify({ ok: true, workoutId: 501 }) },
            ],
            structuredContent: { workoutId: 501 },
            isError: false,
          },
        });
      }
      return json({ jsonrpc: "2.0", id: body.id, result: null });
    },
  );
  vi.stubGlobal("fetch", fetchMock);
  return toolCalls;
}

function makeRequest(
  body: unknown,
  options: {
    origin?: string;
    contentType?: string;
  } = {},
) {
  return new NextRequest("http://localhost:3000/api/ai/confirm", {
    method: "POST",
    headers: {
      host: "localhost:3000",
      origin: options.origin ?? "http://localhost:3000",
      "content-type": options.contentType ?? "application/json",
    },
    body: JSON.stringify(body),
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  readSessionFromCookies.mockReset();
});

describe("AI confirmation helpers", () => {
  it("allows only workout create and schedule tools", () => {
    expect(isConfirmableWorkoutTool("create_workout")).toBe(true);
    expect(isConfirmableWorkoutTool("schedule_workout")).toBe(true);
    expect(isConfirmableWorkoutTool("delete_workout")).toBe(false);
    expect(isConfirmableWorkoutTool("today")).toBe(false);
    expect(isConfirmableWorkoutTool("create_workout_raw")).toBe(false);
  });

  it("validates the confirmation payload strictly", () => {
    expect(
      confirmActionsRequestSchema.safeParse({
        actions: [{ tool: "create_workout", arguments: { name: "Run" } }],
      }).success,
    ).toBe(true);
    expect(confirmActionsRequestSchema.safeParse({ actions: [] }).success).toBe(
      false,
    );
    expect(
      confirmActionsRequestSchema.safeParse({
        actions: [{ tool: "create_workout", arguments: {}, extra: true }],
      }).success,
    ).toBe(false);
    expect(
      confirmActionsRequestSchema.safeParse({
        actions: Array.from({ length: 5 }, () => ({
          tool: "create_workout",
          arguments: {},
        })),
      }).success,
    ).toBe(false);
  });

  it("executes confirmed writes and refuses other tools", async () => {
    const toolCalls = stubMcp();

    const results = await executeConfirmedWorkoutActions(
      { garminMcpUrl: MCP_URL, garminMcpToken: "gm_live_token_123456" },
      [
        {
          tool: "create_workout",
          arguments: {
            name: "5 × 1 km intervals",
            sport: "running",
            steps: [],
          },
        },
        {
          tool: "schedule_workout",
          arguments: { workout_id: 501, schedule_date: "2026-12-22" },
        },
        { tool: "delete_workout", arguments: { workout_id: 501 } },
        { tool: "today", arguments: {} },
      ],
    );

    expect(toolCalls.map((call) => call.name)).toEqual([
      "create_workout",
      "schedule_workout",
    ]);
    expect(results).toEqual([
      {
        tool: "create_workout",
        label: "Create workout: 5 × 1 km intervals",
        ok: true,
        detail: "Garmin Connect confirmed the change.",
      },
      {
        tool: "schedule_workout",
        label: "Schedule workout #501 for 2026-12-22",
        ok: true,
        detail: "Garmin Connect confirmed the change.",
      },
      {
        tool: "delete_workout",
        label: "Delete Workout",
        ok: false,
        detail: "This action cannot be confirmed from the assistant.",
      },
      {
        tool: "today",
        label: "Today",
        ok: false,
        detail: "This action cannot be confirmed from the assistant.",
      },
    ]);
  });

  it("reports missing Garmin MCP without calling anything", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const results = await executeConfirmedWorkoutActions(
      { garminMcpUrl: undefined, garminMcpToken: undefined },
      [{ tool: "create_workout", arguments: { name: "Run" } }],
    );
    expect(fetchMock).not.toHaveBeenCalled();
    expect(results).toEqual([
      {
        tool: "create_workout",
        label: "Create workout: Run",
        ok: false,
        detail: "Garmin MCP is not connected.",
      },
    ]);
  });
});

describe("POST /api/ai/confirm", () => {
  it("rejects cross-site requests", async () => {
    const response = await POST(
      makeRequest(
        { actions: [{ tool: "create_workout", arguments: {} }] },
        { origin: "https://evil.example" },
      ),
    );
    expect(response.status).toBe(403);
    expect(readSessionFromCookies).not.toHaveBeenCalled();
  });

  it("requires a session and reports missing Garmin MCP per action", async () => {
    readSessionFromCookies.mockResolvedValueOnce(null);
    const missingSession = await POST(
      makeRequest({ actions: [{ tool: "create_workout", arguments: {} }] }),
    );
    expect(missingSession.status).toBe(401);

    // Confirm now handles per action, so calendar- or settings-only sessions
    // can use it without Garmin MCP. Garmin actions fail with a clear detail.
    readSessionFromCookies.mockResolvedValueOnce({
      v: 1,
      sid: "route-test-session-123456",
      iat: 1_700_000_000,
      exp: 1_800_000_000,
    });
    const missingMcp = await POST(
      makeRequest({
        actions: [{ tool: "create_workout", arguments: { name: "Run" } }],
      }),
    );
    expect(missingMcp.status).toBe(200);
    const body = (await missingMcp.json()) as {
      ok: boolean;
      actions: { tool: string; ok: boolean; detail: string }[];
    };
    expect(body.ok).toBe(true);
    expect(body.actions).toEqual([
      {
        tool: "create_workout",
        label: "Create workout: Run",
        ok: false,
        detail: "Garmin MCP is not connected.",
      },
    ]);
  });

  it("rejects invalid JSON content types and payloads", async () => {
    readSessionFromCookies.mockResolvedValue({
      v: 1,
      sid: "route-test-session-654321",
      iat: 1_700_000_000,
      exp: 1_800_000_000,
      garminMcpUrl: MCP_URL,
      garminMcpToken: "gm_live_token_123456",
    });

    const wrongType = await POST(
      makeRequest(
        { actions: [{ tool: "create_workout", arguments: {} }] },
        { contentType: "text/plain" },
      ),
    );
    expect(wrongType.status).toBe(415);

    const invalidPayload = await POST(makeRequest({ actions: [] }));
    expect(invalidPayload.status).toBe(400);
  });

  it("returns confirmed action results with no-store headers", async () => {
    readSessionFromCookies.mockResolvedValue({
      v: 1,
      sid: "route-test-session-777777",
      iat: 1_700_000_000,
      exp: 1_800_000_000,
      garminMcpUrl: MCP_URL,
      garminMcpToken: "gm_live_token_123456",
    });
    const toolCalls = stubMcp();

    const response = await POST(
      makeRequest({
        actions: [
          {
            tool: "create_workout",
            arguments: { name: "Tempo run", sport: "running", steps: [] },
          },
        ],
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("vary")).toContain("Cookie");
    expect(toolCalls).toEqual([
      {
        name: "create_workout",
        args: { name: "Tempo run", sport: "running", steps: [] },
      },
    ]);
    const body = (await response.json()) as {
      ok: boolean;
      actions: { tool: string; ok: boolean }[];
    };
    expect(body.ok).toBe(true);
    expect(body.actions).toEqual([
      expect.objectContaining({
        tool: "create_workout",
        label: "Create workout: Tempo run",
        ok: true,
      }),
    ]);
  });
});
