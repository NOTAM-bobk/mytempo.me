import { afterEach, describe, expect, it } from "vitest";
import {
  GarminMcpError,
  callGarminMcpTool,
  listGarminMcpTools,
  normalizeGarminMcpUrl,
  type McpTool,
} from "@/lib/garmin-mcp/client";
import {
  garminMcpConnectFailure,
  garminMcpFailure,
  garminMcpReadOnlyFailure,
} from "@/lib/garmin-mcp/errors";
import {
  findCreateWorkoutTool,
  findScheduleWorkoutTool,
  hasGarminMcpWriteAccess,
  isAiAllowedMcpTool,
  isWorkoutCreateTool,
  isWorkoutScheduleTool,
  selectAiTools,
} from "@/lib/garmin-mcp/tools";
import { validateGarminMcpConnection } from "@/lib/garmin-mcp/validate";
import {
  buildCreateWorkoutToolArgs,
  buildGarminWorkoutPlan,
  buildScheduleWorkoutToolArgs,
  defaultWorkoutForm,
  describeWorkoutPlan,
  extractWorkoutId,
  parsePace,
  workoutPlanSchema,
  type GarminWorkoutPlan,
} from "@/lib/garmin-mcp/workout-spec";

const MCP_URL = "https://mcp.example.com/mcp";

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

function rpcReply(id: number | string | undefined, result: unknown): Response {
  return json({ jsonrpc: "2.0", id, result });
}

function tool(name: string, extra: Partial<McpTool> = {}): McpTool {
  return { name, ...extra };
}

type RpcCall = { method: string; params: unknown; headers: Headers };

/** Small MCP server double that answers JSON-RPC over POST. */
function makeMcpFetch(options: {
  tools: unknown[];
  toolResult?: unknown;
  sse?: boolean;
  initializeResult?: unknown;
}): { fetchImpl: typeof fetch; calls: RpcCall[] } {
  const calls: RpcCall[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    const body = JSON.parse(String(init?.body ?? "{}")) as {
      id?: number;
      method?: string;
      params?: unknown;
    };
    calls.push({ method: body.method ?? "", params: body.params ?? null, headers });

    if (body.method === "initialize") {
      return json(
        {
          jsonrpc: "2.0",
          id: body.id,
          result: {
            protocolVersion: "2025-06-18",
            capabilities: { tools: {} },
            serverInfo: { name: "Mock Garmin MCP" },
            ...(options.initializeResult as object | undefined),
          },
        },
        200,
        { "Mcp-Session-Id": "session-123" },
      );
    }
    if (body.method === "notifications/initialized") {
      return new Response(null, { status: 202 });
    }
    if (body.method === "tools/list") {
      return json(
        { jsonrpc: "2.0", id: body.id, result: { tools: options.tools } },
        200,
        { "Mcp-Session-Id": "session-123" },
      );
    }
    if (body.method === "tools/call") {
      const result = options.toolResult ?? {
        content: [{ type: "text", text: "ok" }],
        isError: false,
      };
      if (options.sse) {
        return new Response(
          `event: message\ndata: ${JSON.stringify({ jsonrpc: "2.0", id: body.id, result })}\n\n`,
          { status: 200, headers: { "content-type": "text/event-stream" } },
        );
      }
      return rpcReply(body.id, result);
    }
    return rpcReply(body.id, null);
  }) as typeof fetch;
  return { fetchImpl, calls };
}

const originalAllowLocal = process.env.GARMIN_MCP_ALLOW_LOCAL;
afterEach(() => {
  if (originalAllowLocal === undefined) delete process.env.GARMIN_MCP_ALLOW_LOCAL;
  else process.env.GARMIN_MCP_ALLOW_LOCAL = originalAllowLocal;
});

describe("Garmin MCP URL guard", () => {
  it("accepts public https URLs and normalizes them", () => {
    expect(normalizeGarminMcpUrl("  https://mcp.garmincommunitymcp.com/mcp  ")).toBe(
      "https://mcp.garmincommunitymcp.com/mcp",
    );
  });

  it("blocks local, private, plain http, and credentialed URLs by default", () => {
    delete process.env.GARMIN_MCP_ALLOW_LOCAL;
    for (const url of [
      "http://mcp.example.com/mcp",
      "https://localhost/mcp",
      "https://127.0.0.1/mcp",
      "https://192.168.1.20/mcp",
      "https://10.0.0.5/mcp",
      "https://172.20.1.1/mcp",
      "https://[::1]/mcp",
      "https://[::]/mcp",
      "https://[::ffff:127.0.0.1]/mcp",
      "https://[::ffff:10.0.0.5]/mcp",
      "https://[fe80::1]/mcp",
      "https://[fd12:3456::1]/mcp",
      "https://[64:ff9b::7f00:1]/mcp",
      "https://localhost./mcp",
      "https://metadata.google.internal/mcp",
      "https://169.254.169.254/latest",
      "https://user:pass@mcp.example.com/mcp",
      "https://mcp.example.com/mcp#frag",
      "ftp://mcp.example.com/mcp",
      "not a url",
    ]) {
      expect(() => normalizeGarminMcpUrl(url), url).toThrowError(GarminMcpError);
    }
  });

  it("blocks IPv4-mapped IPv6 addresses as blocked URLs and allows public IPv6", () => {
    delete process.env.GARMIN_MCP_ALLOW_LOCAL;
    try {
      normalizeGarminMcpUrl("https://[::ffff:127.0.0.1]/mcp");
      expect.unreachable();
    } catch (error) {
      expect(error).toMatchObject({ kind: "blocked_url" });
    }
    expect(normalizeGarminMcpUrl("https://[2606:4700:4700::1111]/mcp")).toBe(
      "https://[2606:4700:4700::1111]/mcp",
    );
  });

  it("allows local URLs only with the local development flag", () => {
    process.env.GARMIN_MCP_ALLOW_LOCAL = "1";
    expect(normalizeGarminMcpUrl("http://127.0.0.1:4030/mcp")).toBe(
      "http://127.0.0.1:4030/mcp",
    );
    expect(normalizeGarminMcpUrl("http://localhost:4030/mcp")).toBe(
      "http://localhost:4030/mcp",
    );
  });
});

describe("Garmin MCP client", () => {
  it("initializes, sends the bearer token, and lists tools", async () => {
    const { fetchImpl, calls } = makeMcpFetch({
      tools: [
        { name: "create_workout", description: "Create a workout", inputSchema: { type: "object", properties: { name: { type: "string" } } } },
        { name: "delete_workout", annotations: { destructiveHint: true } },
        "invalid-tool",
      ],
    });

    const listed = await listGarminMcpTools(
      { url: MCP_URL, token: "gm_live_secret_token" },
      { fetchImpl },
    );

    expect(listed.serverName).toBe("Mock Garmin MCP");
    expect(listed.protocolVersion).toBe("2025-06-18");
    expect(listed.tools.map((entry) => entry.name)).toEqual([
      "create_workout",
      "delete_workout",
    ]);
    expect(listed.tools[1]?.annotations).toEqual({ destructiveHint: true });
    expect(calls.map((call) => call.method)).toEqual([
      "initialize",
      "notifications/initialized",
      "tools/list",
    ]);
    expect(calls[0]?.headers.get("authorization")).toBe("Bearer gm_live_secret_token");
    expect(calls[1]?.headers.get("mcp-protocol-version")).toBe("2025-06-18");
    expect(calls[2]?.headers.get("mcp-session-id")).toBe("session-123");
    expect(calls[0]?.params).toMatchObject({
      protocolVersion: "2025-06-18",
      clientInfo: { name: "splitline" },
    });
  });

  it("parses SSE tool results and surfaces tool errors", async () => {
    const { fetchImpl } = makeMcpFetch({
      tools: [],
      sse: true,
      toolResult: {
        content: [{ type: "text", text: "Workout 77 created" }],
        structuredContent: { workoutId: 77 },
        isError: false,
      },
    });
    const result = await callGarminMcpTool(
      { url: MCP_URL },
      "create_workout",
      { name: "Test" },
      { fetchImpl },
    );
    expect(result.isError).toBe(false);
    expect(result.text).toBe("Workout 77 created");
    expect(result.structured).toEqual({ workoutId: 77 });
    expect(extractWorkoutId(result)).toBe("77");

    const errorFetch = makeMcpFetch({
      tools: [],
      toolResult: { content: [{ type: "text", text: "Missing steps" }], isError: true },
    }).fetchImpl;
    const failed = await callGarminMcpTool(
      { url: MCP_URL },
      "create_workout",
      {},
      { fetchImpl: errorFetch },
    );
    expect(failed.isError).toBe(true);
    expect(failed.text).toBe("Missing steps");
  });

  it("maps HTTP statuses and rejects non-MCP responses", async () => {
    const statusFetch = (status: number) =>
      (async () => new Response("nope", { status })) as typeof fetch;

    await expect(
      listGarminMcpTools({ url: MCP_URL }, { fetchImpl: statusFetch(401) }),
    ).rejects.toMatchObject({ name: "GarminMcpError", kind: "unauthorized" });
    expect(garminMcpConnectFailure(new GarminMcpError("unauthorized", 401))).toMatchObject({
      status: 401,
      code: "invalid_garmin_mcp_token",
      field: "token",
    });

    await expect(
      listGarminMcpTools({ url: MCP_URL }, { fetchImpl: statusFetch(429) }),
    ).rejects.toMatchObject({ kind: "rate_limited" });

    const htmlFetch = (async () =>
      new Response("<html>hello</html>", {
        status: 200,
        headers: { "content-type": "text/html" },
      })) as typeof fetch;
    await expect(
      listGarminMcpTools({ url: MCP_URL }, { fetchImpl: htmlFetch }),
    ).rejects.toMatchObject({ kind: "invalid_response" });

    const networkFetch = (async () => {
      throw new TypeError("fetch failed");
    }) as typeof fetch;
    await expect(
      listGarminMcpTools({ url: MCP_URL }, { fetchImpl: networkFetch }),
    ).rejects.toMatchObject({ kind: "network" });
    expect(garminMcpFailure(new GarminMcpError("network"))).toMatchObject({
      status: 502,
      code: "network",
    });
  });

  it("accepts read-only servers and writable servers, and rejects empty ones", async () => {
    const readOnly = makeMcpFetch({
      tools: [{ name: "get_garmin_data", annotations: { readOnlyHint: true } }, { name: "delete_workout" }],
    }).fetchImpl;
    await expect(
      validateGarminMcpConnection({ url: MCP_URL }, { fetchImpl: readOnly }),
    ).resolves.toEqual({ serverName: "Mock Garmin MCP", toolCount: 2 });
    expect(garminMcpReadOnlyFailure()).toMatchObject({
      status: 422,
      code: "garmin_mcp_read_only",
    });

    const writable = makeMcpFetch({
      tools: [{ name: "create_workout" }, { name: "today" }],
    }).fetchImpl;
    await expect(
      validateGarminMcpConnection({ url: MCP_URL }, { fetchImpl: writable }),
    ).resolves.toEqual({ serverName: "Mock Garmin MCP", toolCount: 2 });

    const empty = makeMcpFetch({ tools: [] }).fetchImpl;
    await expect(
      validateGarminMcpConnection({ url: MCP_URL }, { fetchImpl: empty }),
    ).rejects.toMatchObject({ kind: "protocol" });
  });
});

describe("Garmin MCP tool policy", () => {
  it("recognizes workout create and schedule tools", () => {
    expect(isWorkoutCreateTool("create_workout")).toBe(true);
    expect(isWorkoutCreateTool("upload_workout")).toBe(true);
    expect(isWorkoutCreateTool("create_workouts")).toBe(true);
    expect(isWorkoutCreateTool("create_workout_raw")).toBe(false);
    expect(isWorkoutCreateTool("schedule_workout")).toBe(false);
    expect(isWorkoutCreateTool("delete_workout")).toBe(false);
    expect(isWorkoutScheduleTool("schedule_workout")).toBe(true);
    expect(isWorkoutScheduleTool("unschedule_workout")).toBe(false);
    expect(isWorkoutScheduleTool("reschedule_workout")).toBe(true);
  });

  it("picks the best create and schedule tools", () => {
    const tools = [
      tool("create_running_workout"),
      tool("create_workout"),
      tool("schedule_garmin_workout"),
      tool("schedule_workout"),
    ];
    expect(findCreateWorkoutTool(tools)?.name).toBe("create_workout");
    expect(findScheduleWorkoutTool(tools)?.name).toBe("schedule_workout");
    expect(hasGarminMcpWriteAccess(tools)).toBe(true);
    expect(hasGarminMcpWriteAccess([tool("today"), tool("delete_workout")])).toBe(false);
    expect(findCreateWorkoutTool([tool("create_swim_workout")])?.name).toBe(
      "create_swim_workout",
    );
    expect(findScheduleWorkoutTool([tool("today")])).toBeNull();
  });

  it("allows safe AI tools only", () => {
    const allowed = [
      tool("create_workout"),
      tool("schedule_workout"),
      tool("today"),
      tool("get_garmin_data"),
      tool("list_garmin_endpoints"),
      tool("daily_overview", { annotations: { readOnlyHint: true } }),
    ];
    const blocked = [
      tool("delete_workout", { annotations: { destructiveHint: true } }),
      tool("delete_activity"),
      tool("unschedule_workout"),
      tool("update_workout"),
      tool("create_workout_raw"),
      tool("garmin_api_get"),
      tool("garmin_api_write"),
      tool("set_activity"),
      tool("send_message"),
    ];
    for (const entry of allowed) {
      expect(isAiAllowedMcpTool(entry), entry.name).toBe(true);
    }
    for (const entry of blocked) {
      expect(isAiAllowedMcpTool(entry), entry.name).toBe(false);
    }
    const selected = selectAiTools([...blocked, ...allowed]);
    expect(selected.map((entry) => entry.name)).toEqual(allowed.map((entry) => entry.name));
  });
});

describe("Workout spec", () => {
  const basePlan: GarminWorkoutPlan = {
    name: "5 x 1 km",
    sport: "running",
    scheduleDate: null,
    steps: [
      { kind: "warmup", duration: { type: "time", seconds: 600 }, target: { type: "heart_rate_zone", zone: 2 } },
      {
        kind: "repeat",
        times: 5,
        steps: [
          {
            kind: "interval",
            duration: { type: "distance", meters: 1000 },
            target: { type: "pace", fastest: "4:30", slowest: "4:45" },
          },
          { kind: "recovery", duration: { type: "time", seconds: 90 } },
        ],
      },
      { kind: "cooldown", duration: { type: "lap_button" } },
    ],
  };

  it("parses paces", () => {
    expect(parsePace("4:30")).toBe(270);
    expect(parsePace(" 5:05 ")).toBe(305);
    expect(parsePace("4:60")).toBeNull();
    expect(parsePace("fast")).toBeNull();
    expect(parsePace("0:30")).toBeNull();
  });

  it("builds a plan from the manual form in metric and imperial units", () => {
    const metric = buildGarminWorkoutPlan(
      {
        ...defaultWorkoutForm(),
        name: "Track 5 x 1 km",
        warmupZone: "2",
        intervalTarget: "pace",
        recoveryMinutes: "1.5",
        cooldownZone: "1",
        scheduleDate: "2026-12-22",
      },
      "metric",
    );
    expect(metric.ok).toBe(true);
    if (!metric.ok) return;
    expect(workoutPlanSchema.safeParse(metric.plan).success).toBe(true);
    expect(metric.plan.steps).toEqual([
      { kind: "warmup", duration: { type: "time", seconds: 600 }, target: { type: "heart_rate_zone", zone: 2 } },
      {
        kind: "repeat",
        times: 5,
        steps: [
          {
            kind: "interval",
            duration: { type: "distance", meters: 1000 },
            target: { type: "pace", fastest: "4:30", slowest: "4:45" },
          },
          { kind: "recovery", duration: { type: "time", seconds: 90 } },
        ],
      },
      { kind: "cooldown", duration: { type: "time", seconds: 600 }, target: { type: "heart_rate_zone", zone: 1 } },
    ]);
    expect(metric.plan.scheduleDate).toBe("2026-12-22");
    expect(describeWorkoutPlan(metric.plan, "metric")).toEqual([
      "Warm up · 10 min · Z2",
      "5 × (1 km · 4:30–4:45 /km + 1:30 min)",
      "Cool down · 10 min · Z1",
    ]);

    const imperial = buildGarminWorkoutPlan(
      { ...defaultWorkoutForm(), name: "Mile repeats", intervalDistance: "1", repeats: "4", intervalTarget: "zone", intervalZone: "4" },
      "imperial",
    );
    expect(imperial.ok).toBe(true);
    if (!imperial.ok) return;
    const repeat = imperial.plan.steps.find((step) => step.kind === "repeat");
    expect(repeat).toMatchObject({
      kind: "repeat",
      times: 4,
      steps: [
        { kind: "interval", duration: { type: "distance", meters: 1609.3 }, target: { type: "heart_rate_zone", zone: 4 } },
        { kind: "recovery", duration: { type: "time", seconds: 120 } },
      ],
    });
    expect(describeWorkoutPlan(imperial.plan, "imperial")[1]).toBe(
      "4 × (1 mi · Z4 + 2 min)",
    );
  });

  it("reports form errors and enforces fastest quicker than slowest", () => {
    const missing = buildGarminWorkoutPlan(
      { ...defaultWorkoutForm(), name: " " },
      "metric",
    );
    expect(missing).toEqual({
      ok: false,
      errors: expect.objectContaining({ name: "Add a name for the workout." }),
    });

    const reversed = buildGarminWorkoutPlan(
      { ...defaultWorkoutForm(), name: "Test", intervalTarget: "pace", paceFast: "5:00", paceSlow: "4:40" },
      "metric",
    );
    expect(reversed.ok).toBe(false);
    if (!reversed.ok) expect(reversed.errors.paceSlow).toBeTruthy();

    expect(
      workoutPlanSchema.safeParse({ ...basePlan, steps: [] }).success,
    ).toBe(false);
    expect(
      workoutPlanSchema.safeParse({ ...basePlan, name: "" }).success,
    ).toBe(false);
    expect(
      workoutPlanSchema.safeParse({
        ...basePlan,
        steps: [
          { kind: "interval", duration: { type: "distance", meters: 1000 }, target: { type: "pace", fastest: "5:00", slowest: "4:30" } },
        ],
      }).success,
    ).toBe(false);
    expect(workoutPlanSchema.safeParse(basePlan).success).toBe(true);
  });

  it("adds notes, warm-up and cool-down pace targets, and a recovery zone", () => {
    const built = buildGarminWorkoutPlan(
      {
        ...defaultWorkoutForm(),
        name: "Paced session",
        description: "Keep it relaxed.",
        warmupZone: "2",
        warmupPaceFast: "5:40",
        warmupPaceSlow: "6:00",
        repeats: "4",
        recoveryZone: "1",
        cooldownPaceFast: "5:45",
        cooldownPaceSlow: "6:10",
      },
      "metric",
    );
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.plan.description).toBe("Keep it relaxed.");
    expect(workoutPlanSchema.safeParse(built.plan).success).toBe(true);
    expect(built.plan.steps[0]).toMatchObject({
      kind: "warmup",
      target: { type: "pace", fastest: "5:40", slowest: "6:00" },
    });
    const repeat = built.plan.steps.find((step) => step.kind === "repeat");
    expect(repeat).toMatchObject({
      kind: "repeat",
      times: 4,
      steps: [
        { kind: "interval" },
        { kind: "recovery", target: { type: "heart_rate_zone", zone: 1 } },
      ],
    });
    expect(built.plan.steps.at(-1)).toMatchObject({
      kind: "cooldown",
      target: { type: "pace", fastest: "5:45", slowest: "6:10" },
    });

    const partial = buildGarminWorkoutPlan(
      { ...defaultWorkoutForm(), name: "Test", warmupPaceFast: "5:30" },
      "metric",
    );
    expect(partial.ok).toBe(false);
    if (!partial.ok) expect(partial.errors.warmupPaceSlow).toBeTruthy();

    const badZone = buildGarminWorkoutPlan(
      { ...defaultWorkoutForm(), name: "Test", recoveryZone: "8" },
      "metric",
    );
    expect(badZone.ok).toBe(false);
    if (!badZone.ok) expect(badZone.errors.recoveryZone).toBeTruthy();

    const longNotes = buildGarminWorkoutPlan(
      { ...defaultWorkoutForm(), name: "Test", description: "x".repeat(501) },
      "metric",
    );
    expect(longNotes.ok).toBe(false);
    if (!longNotes.ok) expect(longNotes.errors.description).toBeTruthy();
  });

  it("matches create and schedule tool schemas", () => {
    const createTool = tool("create_workout", {
      inputSchema: {
        type: "object",
        properties: {
          name: { type: "string" },
          sport: { type: "string" },
          steps: { type: "array" },
          schedule_date: { type: "string" },
        },
        required: ["name", "sport", "steps"],
      },
    });
    const withSchedule = buildCreateWorkoutToolArgs(
      { ...basePlan, scheduleDate: "2026-12-22" },
      createTool,
    );
    expect(withSchedule.scheduleIncluded).toBe(true);
    expect(withSchedule.args).toMatchObject({
      name: "5 x 1 km",
      sport: "running",
      schedule_date: "2026-12-22",
      steps: basePlan.steps,
    });

    const noDateProp = tool("create_workout", {
      inputSchema: { type: "object", properties: { name: { type: "string" }, steps: { type: "array" } } },
    });
    const withoutDate = buildCreateWorkoutToolArgs(
      { ...basePlan, scheduleDate: "2026-12-22" },
      noDateProp,
    );
    expect(withoutDate.scheduleIncluded).toBe(false);
    expect(withoutDate.args.schedule_date).toBeUndefined();

    const scheduleTool = tool("schedule_workout", {
      inputSchema: {
        type: "object",
        properties: { workout_id: { type: "integer" }, date: { type: "string" } },
      },
    });
    expect(
      buildScheduleWorkoutToolArgs("501", "2026-12-22", scheduleTool),
    ).toEqual({ workout_id: 501, date: "2026-12-22" });
    expect(
      buildScheduleWorkoutToolArgs("501", "2026-12-22", tool("other")),
    ).toEqual({ workout_id: "501", date: "2026-12-22" });
    expect(
      buildScheduleWorkoutToolArgs(
        "501",
        "2026-12-22",
        tool("schedule_workout", {
          inputSchema: { type: "object", properties: { workout_id: { type: "integer" } } },
        }),
      ),
    ).toBeNull();
  });

  it("extracts workout ids from structured and text results", () => {
    expect(
      extractWorkoutId({ text: "", structured: { data: { workoutId: "abc" } }, isError: false }),
    ).toBeNull();
    expect(
      extractWorkoutId({ text: "", structured: { data: { workoutId: 1234 } }, isError: false }),
    ).toBe("1234");
    expect(
      extractWorkoutId({
        text: "Created workout_id=88 successfully",
        structured: null,
        isError: false,
      }),
    ).toBe("88");
    expect(
      extractWorkoutId({ text: "Done", structured: null, isError: false }),
    ).toBeNull();
  });
});
