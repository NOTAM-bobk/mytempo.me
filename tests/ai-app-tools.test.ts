import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  APP_TOOL_NAMES,
  buildAppToolDefinitions,
  executeConfirmedAppAction,
  parsePreferencesPatch,
  prepareAppWriteAction,
  validateCalendarEventArgs,
} from "@/lib/ai/app-tools";
import { runAiChat } from "@/lib/ai/chat";
import {
  describePreferencePatch,
  describeToolCall,
} from "@/lib/ai/chat-events";
import { executeConfirmedActions } from "@/lib/ai/confirm";
import { buildDemoChatReply } from "@/lib/demo/ai";
import { DEFAULT_PREFERENCES, type Preferences } from "@/lib/prefs";
import type { SessionPayload } from "@/lib/session";

const API_KEY = "test-api-key-123456";
const BASE = "https://intervals.test/api/v1";
const TODAY = "2026-12-19"; // Saturday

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

const intervalsSession = {
  sid: "ai-app-session-123456",
  apiKey: API_KEY,
  athleteId: "i12345",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function rawEvent(overrides: Record<string, unknown> = {}) {
  return {
    id: 777,
    start_date_local: "2026-12-22T07:00:00",
    end_date_local: null,
    category: "WORKOUT",
    type: "Run",
    name: "Tempo run",
    description: null,
    moving_time: 2400,
    distance: 8000,
    icu_training_load: 45,
    athlete_cannot_edit: false,
    ...overrides,
  };
}

const readSessionFromCookies = vi.fn<() => Promise<SessionPayload | null>>();

vi.mock("@/lib/session-server", () => ({
  readSessionFromCookies: () => readSessionFromCookies(),
}));

import { POST as confirmPost } from "@/app/api/ai/confirm/route";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  readSessionFromCookies.mockReset();
});

describe("app tool definitions", () => {
  it("exposes calendar tools only with intervals.icu and settings always", () => {
    expect(
      buildAppToolDefinitions({ hasIntervals: false }).map(
        (definition) => definition.function.name,
      ),
    ).toEqual([
      "mytempo_update_preferences",
      "mytempo_save_brain_entry",
      "mytempo_update_brain_entry",
    ]);

    const all = buildAppToolDefinitions({ hasIntervals: true });
    expect(all.map((definition) => definition.function.name)).toEqual([
      ...APP_TOOL_NAMES,
    ]);
    for (const definition of all) {
      expect(definition.function.parameters).toMatchObject({ type: "object" });
      expect(JSON.stringify(definition).length).toBeLessThanOrEqual(8_000);
    }
  });
});

describe("app write validation", () => {
  it("validates and normalizes create event arguments", () => {
    const prepared = prepareAppWriteAction("mytempo_create_calendar_event", {
      name: "Tempo run",
      date: "2026-12-22",
      durationMinutes: 40,
      distanceKm: 8,
      load: 45,
    });
    expect(prepared).toEqual({
      ok: true,
      tool: "mytempo_create_calendar_event",
      label: "Create calendar event: Tempo run on 2026-12-22",
      arguments: {
        name: "Tempo run",
        date: "2026-12-22",
        category: "WORKOUT",
        durationMinutes: 40,
        distanceKm: 8,
        load: 45,
      },
    });
    if (!prepared.ok) throw new Error("expected a valid action");
    const plan = validateCalendarEventArgs(
      "mytempo_create_calendar_event",
      prepared.arguments,
    );
    expect(plan.ok).toBe(true);
    if (plan.ok && plan.plan.kind === "create") {
      expect(plan.plan.input).toEqual({
        category: "WORKOUT",
        type: "Run",
        name: "Tempo run",
        description: null,
        startDateLocal: "2026-12-22",
        endDateLocal: null,
        plannedTimeSeconds: 2400,
        plannedDistanceMeters: 8000,
        plannedLoad: 45,
      });
    }
  });

  it("handles notes and rejects invalid event details", () => {
    const note = prepareAppWriteAction("mytempo_create_calendar_event", {
      name: "Rest day",
      date: "2026-12-23",
      category: "NOTE",
    });
    expect(note.ok).toBe(true);
    if (note.ok) {
      expect(note.arguments).toEqual({
        name: "Rest day",
        date: "2026-12-23",
        category: "NOTE",
      });
      const plan = validateCalendarEventArgs(
        "mytempo_create_calendar_event",
        note.arguments,
      );
      expect(plan.ok).toBe(true);
      if (plan.ok && plan.plan.kind === "create") {
        expect(plan.plan.input.type).toBeNull();
      }
    }

    expect(
      prepareAppWriteAction("mytempo_create_calendar_event", {
        name: "Rest day",
        date: "2026-12-23",
        category: "NOTE",
        durationMinutes: 30,
      }).ok,
    ).toBe(false);
    expect(
      prepareAppWriteAction("mytempo_create_calendar_event", {
        name: "Run",
        date: "2026-02-30",
      }).ok,
    ).toBe(false);
    expect(
      prepareAppWriteAction("mytempo_create_calendar_event", {
        date: "2026-12-23",
      }).ok,
    ).toBe(false);
    expect(
      prepareAppWriteAction("mytempo_update_calendar_event", {
        eventId: "42",
      }).ok,
    ).toBe(false);
  });

  it("requires full details for updates and strict ids for deletes", () => {
    const update = prepareAppWriteAction("mytempo_update_calendar_event", {
      eventId: "42",
      name: "Tempo run",
      date: "2026-12-22T07:00",
      category: "WORKOUT",
      sport: "Ride",
      durationMinutes: 60,
    });
    expect(update).toEqual({
      ok: true,
      tool: "mytempo_update_calendar_event",
      label: "Update calendar event: Tempo run on 2026-12-22T07:00",
      arguments: {
        eventId: "42",
        name: "Tempo run",
        date: "2026-12-22T07:00",
        category: "WORKOUT",
        sport: "Ride",
        durationMinutes: 60,
      },
    });
    if (update.ok) {
      const plan = validateCalendarEventArgs(
        "mytempo_update_calendar_event",
        update.arguments,
      );
      expect(plan.ok).toBe(true);
      if (plan.ok && plan.plan.kind === "update") {
        expect(plan.plan.eventId).toBe("42");
        expect(plan.plan.input.type).toBe("Ride");
        expect(plan.plan.input.startDateLocal).toBe("2026-12-22T07:00:00");
        expect(plan.plan.input.plannedTimeSeconds).toBe(3600);
      }
    }

    expect(
      prepareAppWriteAction("mytempo_delete_calendar_event", {
        eventId: "42",
      }),
    ).toEqual({
      ok: true,
      tool: "mytempo_delete_calendar_event",
      label: "Delete calendar event #42",
      arguments: { eventId: "42" },
    });
    expect(
      prepareAppWriteAction("mytempo_delete_calendar_event", {
        eventId: "42",
        name: "Tempo run",
        date: "2026-12-22",
      }),
    ).toEqual({
      ok: true,
      tool: "mytempo_delete_calendar_event",
      label: "Delete calendar event: Tempo run on 2026-12-22",
      arguments: { eventId: "42", name: "Tempo run", date: "2026-12-22" },
    });
    expect(
      prepareAppWriteAction("mytempo_delete_calendar_event", { eventId: "abc" })
        .ok,
    ).toBe(false);
    expect(
      prepareAppWriteAction("mytempo_delete_calendar_event", { eventId: "0" })
        .ok,
    ).toBe(false);
  });

  it("validates preference patches and rejects unknown keys", () => {
    expect(parsePreferencesPatch({ theme: "dark" })).toEqual({
      ok: true,
      patch: { theme: "dark" },
    });
    expect(parsePreferencesPatch({ units: null })).toEqual({
      ok: true,
      patch: { units: null },
    });
    expect(
      parsePreferencesPatch({ hiddenNavItems: ["tools", "tools", "planning"] }),
    ).toEqual({
      ok: true,
      patch: { hiddenNavItems: ["tools", "planning"] },
    });

    expect(parsePreferencesPatch({}).ok).toBe(false);
    expect(parsePreferencesPatch({ hack: true }).ok).toBe(false);
    expect(parsePreferencesPatch({ theme: "neon" }).ok).toBe(false);
    expect(parsePreferencesPatch({ firstDayOfWeek: 2 }).ok).toBe(false);
    expect(parsePreferencesPatch({ hiddenNavItems: ["settings"] }).ok).toBe(
      false,
    );

    expect(
      prepareAppWriteAction("mytempo_update_preferences", {
        theme: "dark",
        hiddenNavItems: ["tools"],
      }),
    ).toEqual({
      ok: true,
      tool: "mytempo_update_preferences",
      label: "Update settings: theme set to dark, hide in sidebar: Tools",
      arguments: { theme: "dark", hiddenNavItems: ["tools"] },
    });
  });

  it("describes app tool calls and settings changes", () => {
    expect(
      describeToolCall("mytempo_get_calendar_events", {
        oldest: "2026-12-01",
        newest: "2026-12-07",
      }),
    ).toBe("Check calendar 2026-12-01 to 2026-12-07");
    expect(describeToolCall("mytempo_get_activities", {})).toBe(
      "Check recent activities",
    );
    expect(
      describeToolCall("mytempo_update_preferences", { hiddenNavItems: [] }),
    ).toBe("Update settings: show all sidebar items");
    expect(
      describePreferencePatch({
        units: "imperial",
        firstDayOfWeek: 0,
        calendarShowNotes: false,
      }),
    ).toBe("units set to imperial, week starts on Sunday, hide calendar notes");
  });
});

describe("confirmed app actions", () => {
  it("applies preference patches in demo and real sessions without network", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const result = await executeConfirmedAppAction(
      { demo: true, sid: "demo-session-123456" },
      {
        tool: "mytempo_update_preferences",
        arguments: { theme: "dark", hiddenNavItems: ["tools"] },
      },
    );
    expect(result).toEqual({
      tool: "mytempo_update_preferences",
      label: "Update settings: theme set to dark, hide in sidebar: Tools",
      ok: true,
      detail: "Settings saved on this device.",
      preferences: { theme: "dark", hiddenNavItems: ["tools"] },
    });
    expect(fetchMock).not.toHaveBeenCalled();

    const invalid = await executeConfirmedAppAction(
      { demo: true, sid: "demo-session-123456" },
      {
        tool: "mytempo_update_preferences",
        arguments: { theme: "neon" },
      },
    );
    expect(invalid.ok).toBe(false);
    expect(invalid.preferences).toBeUndefined();
  });

  it("refuses calendar writes in demo sessions and without intervals.icu", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const demo = await executeConfirmedAppAction(
      { demo: true, sid: "demo-session-123456" },
      {
        tool: "mytempo_create_calendar_event",
        arguments: { name: "Tempo run", date: "2026-12-22" },
      },
    );
    expect(demo).toMatchObject({
      tool: "mytempo_create_calendar_event",
      label: "Create calendar event: Tempo run on 2026-12-22",
      ok: false,
      detail: expect.stringContaining("Demo mode is read-only"),
    });

    const missing = await executeConfirmedAppAction(
      { sid: "no-intervals-session" },
      {
        tool: "mytempo_create_calendar_event",
        arguments: { name: "Tempo run", date: "2026-12-22" },
      },
    );
    expect(missing).toMatchObject({
      ok: false,
      detail: "Connect intervals.icu in Settings to change your calendar.",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("creates, updates, and deletes intervals.icu calendar events", async () => {
    vi.stubEnv("INTERVALS_API_BASE_URL", BASE);
    const calls: { url: string; init: RequestInit }[] = [];
    let nextResponse: () => Response = () => json(rawEvent({ id: 901 }));
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        calls.push({ url: String(input), init: init ?? {} });
        return nextResponse();
      }),
    );

    const created = await executeConfirmedAppAction(intervalsSession, {
      tool: "mytempo_create_calendar_event",
      arguments: {
        name: "Tempo run",
        date: "2026-12-22",
        durationMinutes: 40,
        distanceKm: 8,
        load: 45,
      },
    });
    expect(created).toEqual({
      tool: "mytempo_create_calendar_event",
      label: "Create calendar event: Tempo run on 2026-12-22",
      ok: true,
      detail: 'Created "Tempo run" on 2026-12-22.',
    });
    expect(calls[0]?.url).toBe(`${BASE}/athlete/i12345/events?upsertOnUid=false`);
    expect(calls[0]?.init.method).toBe("POST");
    const headers = new Headers(calls[0]?.init.headers);
    expect(headers.get("authorization")).toBe(
      `Basic ${btoa(`API_KEY:${API_KEY}`)}`,
    );
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      category: "WORKOUT",
      name: "Tempo run",
      start_date_local: "2026-12-22",
      type: "Run",
      moving_time: 2400,
      distance: 8000,
      icu_training_load: 45,
    });

    const updated = await executeConfirmedAppAction(intervalsSession, {
      tool: "mytempo_update_calendar_event",
      arguments: {
        eventId: "42",
        name: "Tempo run",
        date: "2026-12-22T07:00",
        category: "WORKOUT",
        sport: "Ride",
        durationMinutes: 60,
      },
    });
    expect(updated).toEqual({
      tool: "mytempo_update_calendar_event",
      label: "Update calendar event: Tempo run on 2026-12-22T07:00",
      ok: true,
      detail: 'Updated "Tempo run" on 2026-12-22.',
    });
    expect(calls[1]?.url).toBe(`${BASE}/athlete/i12345/events/42`);
    expect(calls[1]?.init.method).toBe("PUT");
    expect(JSON.parse(String(calls[1]?.init.body))).toEqual({
      category: "WORKOUT",
      name: "Tempo run",
      start_date_local: "2026-12-22T07:00:00",
      type: "Ride",
      description: "",
      end_date_local: null,
      moving_time: 3600,
      distance: 0,
      icu_training_load: 0,
      time_target: 3600,
      distance_target: 0,
      load_target: 0,
    });

    nextResponse = () => new Response(null, { status: 200 });
    const deleted = await executeConfirmedAppAction(intervalsSession, {
      tool: "mytempo_delete_calendar_event",
      arguments: { eventId: "42", name: "Tempo run", date: "2026-12-22" },
    });
    expect(deleted).toEqual({
      tool: "mytempo_delete_calendar_event",
      label: "Delete calendar event: Tempo run on 2026-12-22",
      ok: true,
      detail: 'Deleted calendar event "Tempo run".',
    });
    expect(calls[2]?.url).toBe(`${BASE}/athlete/i12345/events/42`);
    expect(calls[2]?.init.method).toBe("DELETE");
  });

  it("maps intervals.icu failures to readable details", async () => {
    vi.stubEnv("INTERVALS_API_BASE_URL", BASE);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({ error: "not found" }, 404)),
    );
    const result = await executeConfirmedAppAction(intervalsSession, {
      tool: "mytempo_delete_calendar_event",
      arguments: { eventId: "404" },
    });
    expect(result.ok).toBe(false);
    expect(result.detail).toBe(
      "That item was not found in intervals.icu. It may have been deleted already.",
    );
  });

  it("dispatches mixed actions in order and refuses unknown tools", async () => {
    vi.stubEnv("INTERVALS_API_BASE_URL", BASE);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json(rawEvent({ id: 901 }))),
    );
    const results = await executeConfirmedActions(
      { ...intervalsSession, garminMcpUrl: undefined, garminMcpToken: undefined },
      [
        {
          tool: "mytempo_update_preferences",
          arguments: { theme: "dark" },
        },
        {
          tool: "create_workout",
          arguments: { name: "Run" },
        },
        {
          tool: "delete_workout",
          arguments: { workout_id: 1 },
        },
        {
          tool: "mytempo_create_calendar_event",
          arguments: { name: "Tempo run", date: "2026-12-22" },
        },
      ],
    );
    expect(results.map((result) => [result.tool, result.ok])).toEqual([
      ["mytempo_update_preferences", true],
      ["create_workout", false],
      ["delete_workout", false],
      ["mytempo_create_calendar_event", true],
    ]);
    expect(results[0]?.preferences).toEqual({ theme: "dark" });
    expect(results[1]?.detail).toBe("Garmin MCP is not connected.");
    expect(results[2]?.detail).toBe(
      "This action cannot be confirmed from the assistant.",
    );
    expect(results[3]?.detail).toBe('Created "Tempo run" on 2026-12-22.');
  });
});

describe("POST /api/ai/confirm first-party actions", () => {
  function makeRequest(body: unknown) {
    return new NextRequest("http://localhost:3000/api/ai/confirm", {
      method: "POST",
      headers: {
        host: "localhost:3000",
        origin: "http://localhost:3000",
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    });
  }

  it("confirms a calendar event without a Garmin MCP connection", async () => {
    readSessionFromCookies.mockResolvedValueOnce(
      makeSession({ ...intervalsSession, garminApiKey: undefined }),
    );
    vi.stubEnv("INTERVALS_API_BASE_URL", BASE);
    const fetchMock = vi.fn(async () => json(rawEvent({ id: 901 })));
    vi.stubGlobal("fetch", fetchMock);

    const response = await confirmPost(
      makeRequest({
        actions: [
          {
            tool: "mytempo_create_calendar_event",
            arguments: { name: "Tempo run", date: "2026-12-22" },
          },
        ],
      }),
    );
    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = (await response.json()) as {
      ok: boolean;
      actions: { tool: string; ok: boolean; detail: string }[];
    };
    expect(body.ok).toBe(true);
    expect(body.actions).toEqual([
      {
        tool: "mytempo_create_calendar_event",
        label: "Create calendar event: Tempo run on 2026-12-22",
        ok: true,
        detail: 'Created "Tempo run" on 2026-12-22.',
      },
    ]);
  });

  it("applies settings in demo sessions and refuses demo calendar writes", async () => {
    const demoSession: SessionPayload = {
      v: 1,
      sid: "demo-route-session-123456",
      demo: true,
      iat: 1_700_000_000,
      exp: 1_800_000_000,
    };
    readSessionFromCookies.mockResolvedValue(demoSession);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const prefsResponse = await confirmPost(
      makeRequest({
        actions: [
          {
            tool: "mytempo_update_preferences",
            arguments: { theme: "light", hiddenNavItems: ["tools"] },
          },
        ],
      }),
    );
    expect(prefsResponse.status).toBe(200);
    const prefsBody = (await prefsResponse.json()) as {
      actions: {
        ok: boolean;
        preferences?: Record<string, unknown>;
        detail: string;
      }[];
    };
    expect(prefsBody.actions[0]).toEqual({
      tool: "mytempo_update_preferences",
      label: "Update settings: theme set to light, hide in sidebar: Tools",
      ok: true,
      detail: "Settings saved on this device.",
      preferences: { theme: "light", hiddenNavItems: ["tools"] },
    });

    const calendarResponse = await confirmPost(
      makeRequest({
        actions: [
          {
            tool: "mytempo_create_calendar_event",
            arguments: { name: "Tempo run", date: "2026-12-22" },
          },
        ],
      }),
    );
    expect(calendarResponse.status).toBe(200);
    const calendarBody = (await calendarResponse.json()) as {
      actions: { ok: boolean; detail: string }[];
    };
    expect(calendarBody.actions[0]?.ok).toBe(false);
    expect(calendarBody.actions[0]?.detail).toContain("Demo mode is read-only");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects unknown confirmed tools with a clear detail", async () => {
    readSessionFromCookies.mockResolvedValueOnce(
      makeSession({
        aiApiKey: "sk-test-123456",
        aiBaseUrl: "https://api.openai.test/v1",
      }),
    );
    const response = await confirmPost(
      makeRequest({ actions: [{ tool: "drop_everything", arguments: {} }] }),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      actions: { ok: boolean; detail: string }[];
    };
    expect(body.actions[0]).toMatchObject({
      ok: false,
      detail: "This action cannot be confirmed from the assistant.",
    });
  });
});

type ChatReply = unknown;

function toolCallReply(
  name: string,
  args: Record<string, unknown>,
  id = "call_1",
): ChatReply {
  return {
    choices: [
      {
        message: {
          role: "assistant",
          content: null,
          tool_calls: [
            {
              id,
              type: "function",
              function: { name, arguments: JSON.stringify(args) },
            },
          ],
        },
      },
    ],
  };
}

function textReply(content: string): ChatReply {
  return { choices: [{ message: { role: "assistant", content } }] };
}

function stubChatNetwork(options: {
  modelReplies: ChatReply[];
  intervalsHandler?: (url: string, init: RequestInit) => Response;
}) {
  vi.stubEnv("INTERVALS_API_BASE_URL", BASE);
  const modelRequests: Record<string, unknown>[] = [];
  const intervalsCalls: { url: string; init: RequestInit }[] = [];
  let modelCall = 0;
  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith("https://api.openai.test")) {
        const body = JSON.parse(String(init?.body ?? "{}")) as Record<
          string,
          unknown
        >;
        modelRequests.push(body);
        const reply = options.modelReplies[Math.min(modelCall, options.modelReplies.length - 1)];
        modelCall += 1;
        return json(reply);
      }
      if (url.startsWith(BASE)) {
        intervalsCalls.push({ url, init: init ?? {} });
        return options.intervalsHandler
          ? options.intervalsHandler(url, init ?? {})
          : json([]);
      }
      return json({ error: "unexpected fetch", url }, 500);
    },
  );
  vi.stubGlobal("fetch", fetchMock);
  return { modelRequests, intervalsCalls, fetchMock };
}

function chatSession(overrides: Partial<SessionPayload> = {}): SessionPayload {
  return makeSession({
    apiKey: API_KEY,
    athleteId: "i12345",
    aiApiKey: "sk-test-123456",
    aiBaseUrl: "https://api.openai.test/v1",
    aiModel: "test-model",
    ...overrides,
  });
}

describe("runAiChat with first-party app tools", () => {
  it("prepares calendar events as pending actions without calling intervals.icu", async () => {
    const { modelRequests, intervalsCalls } = stubChatNetwork({
      modelReplies: [
        toolCallReply("mytempo_create_calendar_event", {
          name: "Tempo run",
          date: "2026-12-22",
          durationMinutes: 40,
          category: "WORKOUT",
        }),
        textReply("I prepared the tempo run. Confirm it below."),
      ],
    });

    const result = await runAiChat({
      messages: [
        { role: "user", content: "Add a tempo run to my calendar on Tuesday." },
      ],
      today: TODAY,
      weekStartsOn: 1,
      units: "metric",
      session: chatSession(),
      preferences: DEFAULT_PREFERENCES,
    });

    expect(result.reply).toBe("I prepared the tempo run. Confirm it below.");
    expect(result.actions).toEqual([]);
    expect(result.pending).toEqual([
      {
        id: "pending-0-0",
        tool: "mytempo_create_calendar_event",
        label: "Create calendar event: Tempo run on 2026-12-22",
        arguments: {
          name: "Tempo run",
          date: "2026-12-22",
          category: "WORKOUT",
          durationMinutes: 40,
        },
      },
    ]);
    // Only the read-only snapshot is loaded; the write is never sent.
    expect(
      intervalsCalls.filter((call) => call.init.method !== "GET"),
    ).toEqual([]);

    const first = modelRequests[0] as {
      tools: { function: { name: string } }[];
      messages: { content: string }[];
    };
    expect(first.tools.map((entry) => entry.function.name)).toEqual(
      expect.arrayContaining([...APP_TOOL_NAMES]),
    );
    expect(first.messages[0]?.content).toContain("intervals.icu is connected.");
    expect(first.messages[0]?.content).toContain("hidden sidebar items: none");
    expect(first.messages[0]?.content).toContain("Never ask for API keys");

    const second = modelRequests[1] as {
      messages: { role: string; content: string }[];
    };
    const toolMessage = second.messages.find(
      (message) => message.role === "tool",
    );
    expect(toolMessage?.content).toContain("Waiting for athlete confirmation");
    expect(toolMessage?.content).toContain("Nothing has been changed yet");
  });

  it("prepares settings changes with only the requested keys", async () => {
    const { modelRequests, intervalsCalls } = stubChatNetwork({
      modelReplies: [
        toolCallReply("mytempo_update_preferences", {
          theme: "dark",
          hiddenNavItems: ["tools"],
        }),
        textReply("I prepared the settings change. Confirm it below."),
      ],
    });
    const preferences: Preferences = {
      ...DEFAULT_PREFERENCES,
      hiddenNavItems: ["tools", "planning"],
    };

    const result = await runAiChat({
      messages: [
        {
          role: "user",
          content: "Switch to dark theme and hide Planning in the sidebar.",
        },
      ],
      today: TODAY,
      weekStartsOn: 1,
      units: "metric",
      session: chatSession(),
      preferences,
    });

    expect(result.pending).toEqual([
      {
        id: "pending-0-0",
        tool: "mytempo_update_preferences",
        label: "Update settings: theme set to dark, hide in sidebar: Tools",
        arguments: { theme: "dark", hiddenNavItems: ["tools"] },
      },
    ]);
    expect(
      intervalsCalls.filter((call) => call.init.method !== "GET"),
    ).toEqual([]);
    const first = modelRequests[0] as { messages: { content: string }[] };
    expect(first.messages[0]?.content).toContain(
      "hidden sidebar items: tools, planning",
    );
  });

  it("executes calendar read tools inline and returns compact results to the model", async () => {
    const { modelRequests, intervalsCalls } = stubChatNetwork({
      modelReplies: [
        toolCallReply("mytempo_get_calendar_events", {
          oldest: "2026-12-19",
          newest: "2026-12-26",
        }),
        textReply("You have a tempo run on Tuesday."),
      ],
      intervalsHandler: () =>
        json([
          rawEvent({
            id: 901,
            start_date_local: "2026-12-22T07:00:00",
            name: "Tempo run",
          }),
        ]),
    });

    const result = await runAiChat({
      messages: [
        { role: "user", content: "What is on my calendar this week?" },
      ],
      today: TODAY,
      weekStartsOn: 1,
      units: "metric",
      session: chatSession(),
    });

    expect(result.reply).toBe("You have a tempo run on Tuesday.");
    expect(result.pending).toEqual([]);
    expect(result.actions).toEqual([]);
    const toolCalls = intervalsCalls.filter((call) =>
      call.url.includes("/events?oldest=2026-12-19&newest=2026-12-26"),
    );
    expect(toolCalls).toHaveLength(1);
    const second = modelRequests[1] as {
      messages: { role: string; content: string }[];
    };
    const toolMessage = second.messages.find(
      (message) => message.role === "tool",
    );
    expect(toolMessage?.content).toContain('"id":"901"');
    expect(toolMessage?.content).toContain("Tempo run");
  });

  it("reports invalid app tool arguments back to the model as errors", async () => {
    const { modelRequests } = stubChatNetwork({
      modelReplies: [
        toolCallReply("mytempo_update_preferences", { theme: "neon" }),
        textReply("That setting is not available."),
      ],
    });

    const result = await runAiChat({
      messages: [{ role: "user", content: "Make the theme neon." }],
      today: TODAY,
      weekStartsOn: 1,
      units: "metric",
      session: chatSession(),
    });

    expect(result.pending).toEqual([]);
    expect(result.actions).toHaveLength(1);
    expect(result.actions[0]).toMatchObject({
      tool: "mytempo_update_preferences",
      ok: false,
    });
    const second = modelRequests[1] as {
      messages: { role: string; content: string }[];
    };
    const toolMessage = second.messages.find(
      (message) => message.role === "tool",
    );
    expect(toolMessage?.content).toMatch(/^Error:/);
  });

  it("hides calendar tools and refuses them when intervals.icu is not connected", async () => {
    const { modelRequests, intervalsCalls } = stubChatNetwork({
      modelReplies: [
        toolCallReply("mytempo_create_calendar_event", {
          name: "Tempo run",
          date: "2026-12-22",
        }),
        textReply("Connect intervals.icu in Settings first."),
      ],
    });

    const result = await runAiChat({
      messages: [{ role: "user", content: "Add a tempo run on Tuesday." }],
      today: TODAY,
      weekStartsOn: 1,
      units: "metric",
      session: chatSession({ apiKey: undefined, athleteId: undefined }),
    });

    expect(result.pending).toEqual([]);
    expect(result.actions).toEqual([
      {
        tool: "mytempo_create_calendar_event",
        label: "Create calendar event: Tempo run on 2026-12-22",
        ok: false,
        detail:
          "intervals.icu is not connected. Ask the athlete to connect it in Settings.",
      },
    ]);
    expect(intervalsCalls).toEqual([]);
    const first = modelRequests[0] as {
      tools: { function: { name: string } }[];
      messages: { content: string }[];
    };
    expect(first.tools.map((entry) => entry.function.name)).toEqual([
      "mytempo_update_preferences",
      "mytempo_save_brain_entry",
      "mytempo_update_brain_entry",
    ]);
    expect(first.messages[0]?.content).toContain(
      "intervals.icu is not connected.",
    );
  });

  it("prepares Athlete Brain note edits and rejects activity facts or unknown ids", async () => {
    const brain = [
      {
        id: "note:1",
        title: "Marathon goal",
        detail: "Sub-3:30 in May",
        category: "goals" as const,
        source: "you" as const,
      },
      {
        id: "fact:volume",
        title: "Training volume",
        detail: "1,043 km across 78 activities.",
        category: "training" as const,
        source: "activity" as const,
      },
    ];
    const { modelRequests } = stubChatNetwork({
      modelReplies: [
        toolCallReply("mytempo_update_brain_entry", {
          id: "note:1",
          title: "Marathon goal",
          detail: "Sub-3:15 in May",
          category: "goals",
        }),
        textReply("I prepared the note update. Confirm it below."),
      ],
    });
    const result = await runAiChat({
      messages: [{ role: "user", content: "Change my marathon goal to 3:15." }],
      today: TODAY,
      weekStartsOn: 1,
      units: "metric",
      session: chatSession({ apiKey: undefined, athleteId: undefined }),
      brain,
    });
    expect(result.pending).toEqual([
      {
        id: "pending-0-0",
        tool: "mytempo_update_brain_entry",
        label: "Update Athlete Brain note: Marathon goal",
        arguments: {
          id: "note:1",
          title: "Marathon goal",
          detail: "Sub-3:15 in May",
          category: "goals",
        },
      },
    ]);
    const first = modelRequests[0] as {
      tools: { function: { name: string } }[];
      messages: { content: string }[];
    };
    expect(first.tools.map((entry) => entry.function.name)).toEqual([
      "mytempo_update_preferences",
      "mytempo_save_brain_entry",
      "mytempo_update_brain_entry",
    ]);
    expect(first.messages[0]?.content).toContain("[note:1]");
    expect(first.messages[0]?.content).toContain("[fact:volume]");
    expect(first.messages[0]?.content).toContain(
      "mytempo_update_brain_entry",
    );

    const rejected = stubChatNetwork({
      modelReplies: [
        {
          choices: [
            {
              message: {
                role: "assistant",
                content: null,
                tool_calls: [
                  {
                    id: "call_fact",
                    type: "function",
                    function: {
                      name: "mytempo_update_brain_entry",
                      arguments: JSON.stringify({
                        id: "fact:volume",
                        title: "Training volume",
                        detail: "Changed",
                      }),
                    },
                  },
                  {
                    id: "call_missing",
                    type: "function",
                    function: {
                      name: "mytempo_update_brain_entry",
                      arguments: JSON.stringify({
                        id: "note:missing",
                        title: "Missing",
                        detail: "Changed",
                      }),
                    },
                  },
                ],
              },
            },
          ],
        },
        textReply("I could not edit those notes."),
      ],
    });
    const blocked = await runAiChat({
      messages: [
        { role: "user", content: "Change my training volume note." },
      ],
      today: TODAY,
      weekStartsOn: 1,
      units: "metric",
      session: chatSession({ apiKey: undefined, athleteId: undefined }),
      brain,
    });
    expect(blocked.pending).toEqual([]);
    expect(blocked.actions).toHaveLength(2);
    expect(blocked.actions.every((action) => !action.ok)).toBe(true);
    expect(blocked.actions[0]?.detail).toContain("cannot be edited");
    expect(blocked.actions[1]?.detail).toContain(
      "not found, or it is an activity fact",
    );
    const followUp = rejected.modelRequests[1] as {
      messages: { role: string; content: string }[];
    };
    const toolMessages = followUp.messages.filter(
      (message) => message.role === "tool",
    );
    expect(toolMessages).toHaveLength(2);
    expect(toolMessages.every((message) => message.content.startsWith("Error:"))).toBe(
      true,
    );
  });
});

describe("demo chat advanced abilities", () => {
  function ask(content: string, preferences?: Preferences) {
    return buildDemoChatReply([{ role: "user", content }], {
      today: TODAY,
      ...(preferences ? { preferences } : {}),
    });
  }

  it("prepares calendar event creation with parsed dates and details", () => {
    const tempo = ask("Add a tempo run to my calendar on Friday");
    expect(tempo.pending).toEqual([
      {
        id: "demo-pending-1",
        tool: "mytempo_create_calendar_event",
        label: "Create calendar event: Tempo run on 2026-12-25",
        arguments: {
          name: "Tempo run",
          date: "2026-12-25",
          category: "WORKOUT",
          sport: "Run",
        },
      },
    ]);
    expect(tempo.reply).toContain("Demo mode is read-only");

    const note = ask('Add a note called "Call coach" for tomorrow');
    expect(note.pending[0]?.arguments).toEqual({
      name: "Call coach",
      date: "2026-12-20",
      category: "NOTE",
    });

    const race = ask("Schedule a 10 km race on 2026-12-27");
    expect(race.pending[0]?.arguments).toEqual({
      name: "Race",
      date: "2026-12-27",
      category: "RACE_A",
      sport: "Run",
      distanceKm: 10,
    });
  });

  it("asks for a date when a demo calendar event has none", () => {
    const reply = ask("Add a tempo run to my calendar");
    expect(reply.pending).toEqual([]);
    expect(reply.reply).toContain("What day should I add it to?");
  });

  it("prepares demo event updates and deletes or asks for an event id", () => {
    const moved = ask("move event 42 to Friday");
    expect(moved.pending[0]).toMatchObject({
      tool: "mytempo_update_calendar_event",
      label: "Update calendar event: Run on 2026-12-25",
      arguments: {
        eventId: "42",
        name: "Run",
        date: "2026-12-25",
        category: "WORKOUT",
        sport: "Run",
      },
    });

    const deleted = ask("delete event 123");
    expect(deleted.pending).toEqual([
      {
        id: "demo-pending-1",
        tool: "mytempo_delete_calendar_event",
        label: "Delete calendar event #123",
        arguments: { eventId: "123" },
      },
    ]);

    const missingId = ask("delete my note");
    expect(missingId.pending).toEqual([]);
    expect(missingId.reply).toContain("event id");
  });

  it("answers demo calendar questions and capability questions", () => {
    const schedule = ask("What events do I have this week?");
    expect(schedule.pending).toEqual([]);
    expect(schedule.reply).toContain("sample week");

    const capabilities = ask("What can you do?");
    expect(capabilities.reply).toContain("calendar events");
    expect(capabilities.reply).toContain("settings");
  });

  it("prepares settings changes including sidebar visibility", () => {
    const combined = ask(
      "Switch to dark theme and hide Tools in the sidebar",
      DEFAULT_PREFERENCES,
    );
    expect(combined.pending).toEqual([
      {
        id: "demo-pending-1",
        tool: "mytempo_update_preferences",
        label: "Update settings: theme set to dark, hide in sidebar: Tools",
        arguments: { theme: "dark", hiddenNavItems: ["tools"] },
      },
    ]);
    expect(combined.reply).toContain("Confirm it below");

    const show = ask("Show Tools in the sidebar", {
      ...DEFAULT_PREFERENCES,
      hiddenNavItems: ["tools", "planning"],
    });
    expect(show.pending[0]?.arguments).toEqual({
      hiddenNavItems: ["planning"],
    });

    const units = ask("Switch to imperial units and use the blue accent");
    expect(units.pending[0]?.arguments).toEqual({
      accent: "blue",
      units: "imperial",
    });

    const calendar = ask("Turn off calendar notes and daily metrics");
    expect(calendar.pending[0]?.arguments).toEqual({
      calendarShowNotes: false,
      calendarShowMetrics: false,
    });

    const summary = ask("What are my settings?", {
      ...DEFAULT_PREFERENCES,
      theme: "dark",
      hiddenNavItems: ["tools"],
    });
    expect(summary.pending).toEqual([]);
    expect(summary.reply).toContain("theme dark");
    expect(summary.reply).toContain("hidden sidebar items: tools");
  });

  it("keeps plain demo training and workout replies working", () => {
    const training = ask("How was my training this week?");
    expect(training.reply.toLowerCase()).toContain("sample");
    expect(training.pending).toEqual([]);

    const workout = ask("Create a workout");
    expect(workout.reply).toContain("Demo mode cannot create workouts");
    expect(workout.pending).toEqual([]);
  });
});
