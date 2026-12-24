import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET as getCoach, POST as postCoach } from "@/app/api/coach/route";
import {
  GET as getCoachEvents,
  POST as postCoachEvent,
} from "@/app/api/coach/events/route";
import { GET as getCoachCalendar } from "@/app/api/coach/calendar/route";
import {
  GET as getMytempo,
  POST as postMytempo,
} from "@/app/api/messages/mytempo/route";
import {
  coachActionSchema,
  coachActivityShareSchema,
  coachEventCreateSchema,
  coachWorkoutSaveSchema,
} from "@/lib/coach/rules";
import {
  listCoachCalendarEvents,
  listCoachCalendarPlan,
  listDirectContacts,
  respondCoachRequest,
  sendDirectMessage,
  CoachStoreError,
} from "@/lib/coach/supabase";
import {
  buildCoachDayRoster,
  filterCoachActivitiesByAthlete,
  filterCoachEventsByAthlete,
  groupCoachActivitiesByDay,
  groupCoachEventsByDay,
} from "@/lib/coach/agenda";
import type {
  CoachCalendarActivity,
  CoachCalendarEvent,
} from "@/lib/coach/types";
import type { AccountInfo } from "@/lib/account/rules";
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  readSessionToken,
  type SessionPayload,
} from "@/lib/session";

const ORIGIN = "http://localhost:3000";
const SUPABASE_URL = "https://db.example.test";
const COACH_ID = "11111111-1111-4111-8111-111111111111";
const ATHLETE_ID = "22222222-2222-4222-8222-222222222222";
const COACH_PUBLIC = "Z2-CACH2345";
const ATHLETE_PUBLIC = "Z2-ME234567";
const CONTACT_PUBLIC = "Z2-MAYA2345";
const SECOND_ATHLETE_ID = "33333333-3333-4333-8333-333333333333";
const SECOND_ATHLETE_PUBLIC = "Z2-SAM23456";
const LINK_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const EVENT_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const SECOND_EVENT_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const NOW_ISO = "2026-12-22T09:00:00.000Z";

const COACH_ACCOUNT = {
  id: COACH_ID,
  email: "coach@example.com",
  publicId: COACH_PUBLIC,
  displayName: "Coach Casey",
  namePublic: true,
};

const ATHLETE_ACCOUNT = {
  id: ATHLETE_ID,
  email: "athlete@example.com",
  publicId: ATHLETE_PUBLIC,
  displayName: "Avery Stone",
  namePublic: true,
};

const EVENT_INPUT = {
  category: "WORKOUT" as const,
  type: "Run",
  name: "Easy zone 2",
  description: "Keep it relaxed.",
  startDateLocal: "2026-12-24T07:00:00",
  endDateLocal: null,
  plannedTimeSeconds: 3600,
  plannedDistanceMeters: 8000,
  plannedLoad: 45,
};

let mockSession: SessionPayload | null = null;

vi.mock("@/lib/session-server", () => ({
  readSessionFromCookies: vi.fn(async () => mockSession),
  requireSession: vi.fn(async () => mockSession),
}));

type FetchCall = {
  url: URL;
  method: string;
  body: unknown;
  headers: Record<string, string>;
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function installFetch(
  handler: (call: FetchCall) => Response | Promise<Response>,
) {
  const calls: FetchCall[] = [];
  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url,
      );
      const headers: Record<string, string> = {};
      if (init?.headers instanceof Headers) {
        init.headers.forEach((value, key) => {
          headers[key.toLowerCase()] = value;
        });
      } else if (init?.headers) {
        for (const [key, value] of Object.entries(
          init.headers as Record<string, string>,
        )) {
          headers[key.toLowerCase()] = value;
        }
      }
      const bodyText = typeof init?.body === "string" ? init.body : null;
      const call: FetchCall = {
        url,
        method: (init?.method ?? "GET").toUpperCase(),
        body: bodyText ? JSON.parse(bodyText) : null,
        headers,
      };
      calls.push(call);
      return handler(call);
    },
  );
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock, calls };
}

function tableOf(url: URL): string {
  return url.pathname.split("/").pop() ?? "";
}

function makeRequest(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    cookie?: string | null;
    origin?: string;
  } = {},
): NextRequest {
  const method = options.method ?? "GET";
  const headers = new Headers({ host: "localhost:3000" });
  if (options.cookie !== null && options.cookie !== undefined) {
    headers.set("cookie", options.cookie);
  }
  if (method !== "GET") headers.set("origin", options.origin ?? ORIGIN);
  if (options.body !== undefined) {
    headers.set("content-type", "application/json");
  }
  return new NextRequest(`${ORIGIN}${path}`, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
}

async function signIn(account: AccountInfo | null) {
  mockSession = account
    ? await readSessionToken(await createSessionToken({ account }))
    : null;
}

beforeEach(() => {
  vi.stubEnv("SUPABASE_URL", SUPABASE_URL);
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test-key");
  mockSession = null;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  mockSession = null;
});

describe("coaching rules", () => {
  it("accepts coach actions and cleans the athlete reference", () => {
    const request = coachActionSchema.safeParse({
      action: "request",
      athlete: "  Z2-maya2345  ",
    });
    expect(request.success).toBe(true);
    if (request.success && request.data.action === "request") {
      expect(request.data.athlete).toBe("Z2-maya2345");
    }
    expect(
      coachActionSchema.safeParse({ action: "accept", id: LINK_ID }).success,
    ).toBe(true);
    expect(
      coachActionSchema.safeParse({ action: "decline", id: LINK_ID }).success,
    ).toBe(true);
    expect(
      coachActionSchema.safeParse({ action: "remove_athlete", id: LINK_ID })
        .success,
    ).toBe(true);
    expect(
      coachActionSchema.safeParse({ action: "accept", id: "not-a-uuid" })
        .success,
    ).toBe(false);
    expect(
      coachActionSchema.safeParse({ action: "delete_everything" }).success,
    ).toBe(false);
    expect(
      coachActionSchema.safeParse({ action: "request", athlete: "   " })
        .success,
    ).toBe(false);
  });

  it("validates planned activities for athletes", () => {
    const parsed = coachEventCreateSchema.safeParse({
      athlete: "z2-me234567",
      event: EVENT_INPUT,
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.athlete).toBe(ATHLETE_PUBLIC);
      expect(parsed.data.event.name).toBe("Easy zone 2");
    }
    expect(
      coachEventCreateSchema.safeParse({
        athlete: ATHLETE_PUBLIC,
        event: { ...EVENT_INPUT, name: "  " },
      }).success,
    ).toBe(false);
    expect(
      coachEventCreateSchema.safeParse({
        athlete: ATHLETE_PUBLIC,
        event: {
          ...EVENT_INPUT,
          category: "NOTE",
          type: "Run",
          plannedTimeSeconds: null,
          plannedDistanceMeters: null,
          plannedLoad: null,
        },
      }).success,
    ).toBe(false);
    expect(
      coachEventCreateSchema.safeParse({
        athlete: "not-an-id",
        event: EVENT_INPUT,
      }).success,
    ).toBe(false);
  });

  it("accepts one planned activity for a list of athletes", () => {
    const many = coachEventCreateSchema.safeParse({
      athletes: ["z2-me234567", CONTACT_PUBLIC],
      event: EVENT_INPUT,
    });
    expect(many.success).toBe(true);
    if (many.success) {
      expect(many.data.athletes).toEqual([ATHLETE_PUBLIC, CONTACT_PUBLIC]);
    }
    expect(
      coachEventCreateSchema.safeParse({ athletes: [], event: EVENT_INPUT })
        .success,
    ).toBe(false);
    expect(
      coachEventCreateSchema.safeParse({ event: EVENT_INPUT }).success,
    ).toBe(false);
    expect(
      coachEventCreateSchema.safeParse({
        athlete: ATHLETE_PUBLIC,
        athletes: [CONTACT_PUBLIC],
        event: EVENT_INPUT,
      }).success,
    ).toBe(false);
  });

  it("validates saved coach workouts", () => {
    const parsed = coachWorkoutSaveSchema.safeParse({
      form: { name: "Threshold 5 x 5", sport: "running" },
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.form.intervalTarget).toBeDefined();
    }
    expect(
      coachWorkoutSaveSchema.safeParse({
        id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        form: { name: "Tempo" },
      }).success,
    ).toBe(true);
    expect(
      coachWorkoutSaveSchema.safeParse({ id: "workout-1", form: {} }).success,
    ).toBe(false);
  });
});

describe("coach storage", () => {
  it("maps accepted coach events to read-only calendar items with the coach name", async () => {
    installFetch(({ url, method }) => {
      if (tableOf(url) === "mytempo_coach_athletes" && method === "GET") {
        return json([
          {
            coach_account_id: COACH_ID,
            athlete_account_id: ATHLETE_ID,
            status: "accepted",
          },
        ]);
      }
      if (tableOf(url) === "mytempo_coach_events" && method === "GET") {
        return json([
          {
            id: EVENT_ID,
            coach_account_id: COACH_ID,
            athlete_account_id: ATHLETE_ID,
            payload: EVENT_INPUT,
            created_at: NOW_ISO,
            updated_at: NOW_ISO,
          },
          {
            id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
            coach_account_id: COACH_ID,
            athlete_account_id: ATHLETE_ID,
            payload: { ...EVENT_INPUT, name: "Far future", startDateLocal: "2027-03-01T07:00:00" },
            created_at: NOW_ISO,
            updated_at: NOW_ISO,
          },
          {
            id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
            coach_account_id: COACH_ID,
            athlete_account_id: ATHLETE_ID,
            payload: { broken: true },
            created_at: NOW_ISO,
            updated_at: NOW_ISO,
          },
        ]);
      }
      if (tableOf(url) === "mytempo_accounts" && method === "GET") {
        return json([
          {
            id: COACH_ID,
            public_id: COACH_PUBLIC,
            display_name: "Coach Casey",
            email: "coach@example.com",
          },
        ]);
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    const events = await listCoachCalendarEvents({
      athleteAccountId: ATHLETE_ID,
      from: "2026-12-21",
      to: "2026-12-27",
    });

    expect(events).toEqual([
      {
        id: `coach:${EVENT_ID}`,
        startDateLocal: "2026-12-24T07:00:00",
        endDateLocal: null,
        category: "WORKOUT",
        type: "Run",
        name: "Easy zone 2",
        description: "Keep it relaxed.",
        plannedTimeSeconds: 3600,
        plannedDistanceMeters: 8000,
        plannedLoad: 45,
        canEdit: false,
        fromCoach: { name: "Coach Casey", publicId: COACH_PUBLIC },
      },
    ]);
    const text = JSON.stringify(events);
    expect(text).not.toContain(COACH_ID);
    expect(text).not.toContain(ATHLETE_ID);
    expect(text).not.toContain("coach@example.com");
  });

  it("lists planned activities for every accepted athlete in a range", async () => {
    installFetch(({ url, method }) => {
      if (tableOf(url) === "mytempo_coach_athletes" && method === "GET") {
        return json([{ athlete_account_id: ATHLETE_ID }]);
      }
      if (tableOf(url) === "mytempo_coach_events" && method === "GET") {
        return json([
          {
            id: EVENT_ID,
            coach_account_id: COACH_ID,
            athlete_account_id: ATHLETE_ID,
            payload: EVENT_INPUT,
            created_at: NOW_ISO,
            updated_at: NOW_ISO,
          },
          {
            id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
            coach_account_id: COACH_ID,
            athlete_account_id: ATHLETE_ID,
            payload: {
              ...EVENT_INPUT,
              name: "Far future",
              startDateLocal: "2027-03-01T07:00:00",
            },
            created_at: NOW_ISO,
            updated_at: NOW_ISO,
          },
          {
            id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
            coach_account_id: COACH_ID,
            athlete_account_id: ATHLETE_ID,
            payload: { broken: true },
            created_at: NOW_ISO,
            updated_at: NOW_ISO,
          },
        ]);
      }
      if (tableOf(url) === "mytempo_accounts" && method === "GET") {
        return json([
          {
            id: ATHLETE_ID,
            public_id: ATHLETE_PUBLIC,
            display_name: "Avery Stone",
            email: "athlete@example.com",
          },
        ]);
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    const events = await listCoachCalendarPlan({
      coachAccountId: COACH_ID,
      from: "2026-12-21",
      to: "2026-12-27",
    });
    expect(events).toEqual([
      {
        id: EVENT_ID,
        event: EVENT_INPUT,
        createdAt: NOW_ISO,
        updatedAt: NOW_ISO,
        athlete: { publicId: ATHLETE_PUBLIC, name: "Avery Stone" },
      },
    ]);
    const text = JSON.stringify(events);
    expect(text).not.toContain(COACH_ID);
    expect(text).not.toContain(ATHLETE_ID);
    expect(text).not.toContain("athlete@example.com");
  });

  it("groups the same activity across athletes into one day card", () => {
    const entries: CoachCalendarEvent[] = [
      {
        id: SECOND_EVENT_ID,
        event: EVENT_INPUT,
        createdAt: NOW_ISO,
        updatedAt: NOW_ISO,
        athlete: { publicId: SECOND_ATHLETE_PUBLIC, name: "Sam Riley" },
      },
      {
        id: EVENT_ID,
        event: EVENT_INPUT,
        createdAt: NOW_ISO,
        updatedAt: NOW_ISO,
        athlete: { publicId: ATHLETE_PUBLIC, name: "Avery Stone" },
      },
    ];
    const byDay = groupCoachEventsByDay(entries, "2026-12-21", "2026-12-27");
    const groups = byDay.get("2026-12-24") ?? [];
    expect(groups).toHaveLength(1);
    expect(groups[0]?.event.name).toBe("Easy zone 2");
    expect(groups[0]?.entries.map((entry) => entry.athlete.name)).toEqual([
      "Avery Stone",
      "Sam Riley",
    ]);
    expect(byDay.get("2026-12-27")).toBeUndefined();

    expect(
      filterCoachEventsByAthlete(entries, ATHLETE_PUBLIC).map(
        (entry) => entry.athlete.name,
      ),
    ).toEqual(["Avery Stone"]);
    expect(filterCoachEventsByAthlete(entries, null)).toHaveLength(2);
  });

  it("splits accepted athletes into today's sessions and nothing planned yet", () => {
    const today = "2026-12-24";
    const entries: CoachCalendarEvent[] = [
      {
        id: EVENT_ID,
        event: {
          ...EVENT_INPUT,
          name: "Evening spin",
          startDateLocal: "2026-12-24T18:00:00",
          endDateLocal: null,
        },
        createdAt: NOW_ISO,
        updatedAt: NOW_ISO,
        athlete: { publicId: ATHLETE_PUBLIC, name: "Avery Stone" },
      },
      {
        id: SECOND_EVENT_ID,
        event: {
          ...EVENT_INPUT,
          name: "Morning run",
          startDateLocal: "2026-12-24T06:30:00",
          endDateLocal: null,
        },
        createdAt: NOW_ISO,
        updatedAt: NOW_ISO,
        athlete: { publicId: ATHLETE_PUBLIC, name: "Avery Stone" },
      },
      {
        id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
        event: {
          ...EVENT_INPUT,
          name: "Yesterday only",
          startDateLocal: "2026-12-23T07:00:00",
          endDateLocal: null,
        },
        createdAt: NOW_ISO,
        updatedAt: NOW_ISO,
        athlete: { publicId: SECOND_ATHLETE_PUBLIC, name: "Sam Riley" },
      },
      {
        id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
        event: {
          ...EVENT_INPUT,
          name: "Training camp",
          startDateLocal: "2026-12-23T00:00:00",
          endDateLocal: "2026-12-25T00:00:00",
        },
        createdAt: NOW_ISO,
        updatedAt: NOW_ISO,
        athlete: { publicId: CONTACT_PUBLIC, name: "Maya Chen" },
      },
    ];
    const roster = buildCoachDayRoster(
      [
        { publicId: SECOND_ATHLETE_PUBLIC, name: "Sam Riley" },
        { publicId: ATHLETE_PUBLIC, name: "Avery Stone" },
        { publicId: CONTACT_PUBLIC, name: "Maya Chen" },
      ],
      entries,
      today,
    );

    expect(roster.withSessions.map((plan) => plan.athlete.name)).toEqual([
      "Avery Stone",
      "Maya Chen",
    ]);
    expect(
      roster.withSessions[0]?.sessions.map((entry) => entry.event.name),
    ).toEqual(["Morning run", "Evening spin"]);
    expect(
      roster.withSessions[1]?.sessions.map((entry) => entry.event.name),
    ).toEqual(["Training camp"]);
    expect(roster.withoutSessions.map((athlete) => athlete.name)).toEqual([
      "Sam Riley",
    ]);
  });

  it("lists accepted coaching contacts with the latest message preview", async () => {
    installFetch(({ url, method }) => {
      if (tableOf(url) === "mytempo_coach_athletes" && method === "GET") {
        if (url.searchParams.get("coach_account_id") === `eq.${COACH_ID}`) {
          return json([
            {
              coach_account_id: COACH_ID,
              athlete_account_id: ATHLETE_ID,
              status: "accepted",
              accepted_at: NOW_ISO,
              created_at: NOW_ISO,
            },
          ]);
        }
        return json([]);
      }
      if (tableOf(url) === "mytempo_direct_messages" && method === "GET") {
        return json([
          {
            id: "ffffffff-ffff-4fff-8fff-ffffffffffff",
            coach_account_id: COACH_ID,
            athlete_account_id: ATHLETE_ID,
            sender_account_id: ATHLETE_ID,
            sender_public_id: ATHLETE_PUBLIC,
            sender_name: "Avery Stone",
            body: "Nice   run!",
            created_at: "2026-12-22T10:00:00.000Z",
          },
          {
            id: "99999999-9999-4999-8999-999999999999",
            coach_account_id: COACH_ID,
            athlete_account_id: ATHLETE_ID,
            sender_account_id: COACH_ID,
            sender_public_id: COACH_PUBLIC,
            sender_name: "Coach Casey",
            body: "Old message",
            created_at: "2026-12-21T10:00:00.000Z",
          },
        ]);
      }
      if (tableOf(url) === "mytempo_accounts" && method === "GET") {
        return json([
          {
            id: ATHLETE_ID,
            public_id: ATHLETE_PUBLIC,
            display_name: "Avery Stone",
          },
        ]);
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    const contacts = await listDirectContacts(COACH_ID);
    expect(contacts).toEqual([
      {
        id: ATHLETE_PUBLIC,
        name: "Avery Stone",
        role: "athlete",
        preview: "Nice run!",
        lastSenderName: "Avery Stone",
        updatedAt: "2026-12-22T10:00:00.000Z",
      },
    ]);
  });

  it("refuses direct messages when no accepted link exists", async () => {
    const { calls } = installFetch(({ url }) => {
      if (tableOf(url) === "mytempo_accounts") {
        return json([
          {
            id: ATHLETE_ID,
            public_id: CONTACT_PUBLIC,
            display_name: "Maya Chen",
          },
        ]);
      }
      return json([]);
    });

    await expect(
      sendDirectMessage({
        sender: {
          accountId: COACH_ID,
          publicId: COACH_PUBLIC,
          name: "Coach Casey",
        },
        toPublicId: CONTACT_PUBLIC,
        content: "Hello there",
      }),
    ).rejects.toMatchObject({ status: 403, code: "forbidden" });
    expect(
      calls.some((call) => tableOf(call.url) === "mytempo_direct_messages"),
    ).toBe(false);
  });

  it("accepts and declines pending coach requests as the athlete", async () => {
    const { calls } = installFetch(({ url, method }) => {
      if (method === "GET") {
        return json([{ id: LINK_ID, status: "pending" }]);
      }
      if (method === "PATCH") {
        return json([{ id: LINK_ID, status: "accepted" }]);
      }
      if (method === "DELETE") return new Response(null, { status: 204 });
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    await expect(
      respondCoachRequest({
        athleteAccountId: ATHLETE_ID,
        requestId: LINK_ID,
        action: "accept",
      }),
    ).resolves.toEqual({ status: "accepted" });
    const patch = calls.find((call) => call.method === "PATCH");
    expect(patch?.body).toMatchObject({ status: "accepted" });
    expect(patch?.url.searchParams.get("status")).toBe("eq.pending");

    await expect(
      respondCoachRequest({
        athleteAccountId: ATHLETE_ID,
        requestId: LINK_ID,
        action: "decline",
      }),
    ).resolves.toEqual({ status: "declined" });
    expect(
      calls.some(
        (call) =>
          call.method === "DELETE" &&
          call.url.searchParams.get("id") === `eq.${LINK_ID}`,
      ),
    ).toBe(true);

    await expect(
      respondCoachRequest({
        athleteAccountId: ATHLETE_ID,
        requestId: "bad-id",
        action: "accept",
      }),
    ).rejects.toBeInstanceOf(CoachStoreError);
  });
});

describe("coach API routes", () => {
  it("requires a zone2 account session", async () => {
    const { fetchMock } = installFetch(() => {
      throw new Error("Storage should not be called");
    });
    const anonymous = await getCoach();
    expect(anonymous.status).toBe(401);
    expect(await anonymous.json()).toMatchObject({
      error: { code: "account_required" },
    });

    await signIn(null);
    mockSession = await readSessionToken(await createSessionToken({ demo: true }));
    const demo = await getCoach();
    expect(demo.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports coaching storage as not configured", async () => {
    vi.stubEnv("SUPABASE_URL", "");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    await signIn(COACH_ACCOUNT);
    const { fetchMock } = installFetch(() => {
      throw new Error("Storage should not be called");
    });

    const response = await getCoach();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({
      source: "coach",
      configured: false,
      athletes: [],
      incomingRequests: [],
      coaches: [],
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("lists athletes without leaking account ids or emails", async () => {
    await signIn(COACH_ACCOUNT);
    installFetch(({ url, method }) => {
      if (tableOf(url) === "mytempo_coach_athletes" && method === "GET") {
        if (url.searchParams.get("coach_account_id") === `eq.${COACH_ID}`) {
          return json([
            {
              id: LINK_ID,
              coach_account_id: COACH_ID,
              athlete_account_id: ATHLETE_ID,
              status: "pending",
              created_at: NOW_ISO,
              accepted_at: null,
            },
          ]);
        }
        return json([]);
      }
      if (tableOf(url) === "mytempo_accounts" && method === "GET") {
        return json([
          {
            id: ATHLETE_ID,
            public_id: ATHLETE_PUBLIC,
            display_name: "Avery Stone",
            email: "athlete@example.com",
          },
        ]);
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    const response = await getCoach();
    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload).toEqual({
      source: "coach",
      configured: true,
      athletes: [
        {
          id: LINK_ID,
          publicId: ATHLETE_PUBLIC,
          name: "Avery Stone",
          status: "pending",
          createdAt: NOW_ISO,
          acceptedAt: null,
        },
      ],
      incomingRequests: [],
      coaches: [],
    });
    const text = JSON.stringify(payload);
    expect(text).not.toContain(ATHLETE_ID);
    expect(text).not.toContain(COACH_ID);
    expect(text).not.toContain("athlete@example.com");
  });

  it("sends a pending coach request by public ID", async () => {
    await signIn(COACH_ACCOUNT);
    const { calls } = installFetch(({ url, method }) => {
      if (tableOf(url) === "mytempo_accounts" && method === "GET") {
        return json([
          {
            id: ATHLETE_ID,
            public_id: CONTACT_PUBLIC,
            display_name: "Maya Chen",
            name_is_public: true,
          },
        ]);
      }
      if (tableOf(url) === "mytempo_coach_athletes" && method === "POST") {
        return json([{ id: LINK_ID, status: "pending" }], 201);
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    const response = await postCoach(
      makeRequest("/api/coach", {
        method: "POST",
        body: { action: "request", athlete: "z2-maya2345" },
      }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      status: "pending",
      created: true,
      athlete: { publicId: CONTACT_PUBLIC, name: "Maya Chen" },
    });
    const insert = calls.find((call) => call.method === "POST");
    expect(insert?.body).toEqual({
      coach_account_id: COACH_ID,
      athlete_account_id: ATHLETE_ID,
      status: "pending",
    });
  });

  it("guards coach writes with same-origin and validation", async () => {
    await signIn(COACH_ACCOUNT);
    const { fetchMock } = installFetch(() => {
      throw new Error("Storage should not be called");
    });

    const crossSite = await postCoach(
      makeRequest("/api/coach", {
        method: "POST",
        origin: "https://evil.example",
        body: { action: "request", athlete: CONTACT_PUBLIC },
      }),
    );
    expect(crossSite.status).toBe(403);
    expect(await crossSite.json()).toMatchObject({
      error: { code: "forbidden" },
    });

    const invalid = await postCoach(
      makeRequest("/api/coach", {
        method: "POST",
        body: { action: "accept", id: "nope" },
      }),
    );
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toMatchObject({
      error: { code: "validation_error", field: "id" },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("maps coach calendar events for the athlete and tolerates missing storage", async () => {
    await signIn(ATHLETE_ACCOUNT);
    installFetch(({ url, method }) => {
      if (tableOf(url) === "mytempo_coach_athletes") {
        return json([
          {
            coach_account_id: COACH_ID,
            athlete_account_id: ATHLETE_ID,
            status: "accepted",
          },
        ]);
      }
      if (tableOf(url) === "mytempo_coach_events") {
        return json([
          {
            id: EVENT_ID,
            coach_account_id: COACH_ID,
            athlete_account_id: ATHLETE_ID,
            payload: EVENT_INPUT,
            created_at: NOW_ISO,
            updated_at: NOW_ISO,
          },
        ]);
      }
      if (tableOf(url) === "mytempo_accounts") {
        return json([
          {
            id: COACH_ID,
            public_id: COACH_PUBLIC,
            display_name: "Coach Casey",
          },
        ]);
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    const invalid = await getCoachCalendar(
      makeRequest("/api/coach/calendar?oldest=2026-12-27&newest=2026-12-21"),
    );
    expect(invalid.status).toBe(400);

    const response = await getCoachCalendar(
      makeRequest("/api/coach/calendar?oldest=2026-12-21&newest=2026-12-27"),
    );
    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload.ok).toBe(true);
    expect(payload.events).toHaveLength(1);
    expect(payload.events[0]).toMatchObject({
      id: `coach:${EVENT_ID}`,
      name: "Easy zone 2",
      canEdit: false,
      fromCoach: { name: "Coach Casey", publicId: COACH_PUBLIC },
    });

    installFetch(() => new Response("PGRST205", { status: 404 }));
    const notReady = await getCoachCalendar(
      makeRequest("/api/coach/calendar?oldest=2026-12-21&newest=2026-12-27"),
    );
    expect(notReady.status).toBe(200);
    expect(await notReady.json()).toEqual({ ok: true, events: [] });
  });

  it("blocks planned activities until the athlete accepts the request", async () => {
    await signIn(COACH_ACCOUNT);
    installFetch(({ url, method }) => {
      if (tableOf(url) === "mytempo_accounts" && method === "GET") {
        return json([
          {
            id: ATHLETE_ID,
            public_id: ATHLETE_PUBLIC,
            display_name: "Avery Stone",
          },
        ]);
      }
      if (tableOf(url) === "mytempo_coach_athletes" && method === "GET") {
        return json([]);
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    const response = await postCoachEvent(
      makeRequest("/api/coach/events", {
        method: "POST",
        body: { athlete: ATHLETE_PUBLIC, event: EVENT_INPUT },
      }),
    );
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      error: {
        code: "forbidden",
        message: "This athlete has not accepted your coach request yet.",
      },
    });

    const missingAthlete = await getCoachEvents(
      makeRequest("/api/coach/events?athlete=bad"),
    );
    expect(missingAthlete.status).toBe(400);
  });

  it("reads the coach calendar plan for a date range", async () => {
    await signIn(COACH_ACCOUNT);
    installFetch(({ url, method }) => {
      if (tableOf(url) === "mytempo_coach_athletes" && method === "GET") {
        return json([{ athlete_account_id: ATHLETE_ID }]);
      }
      if (tableOf(url) === "mytempo_coach_events" && method === "GET") {
        return json([
          {
            id: EVENT_ID,
            coach_account_id: COACH_ID,
            athlete_account_id: ATHLETE_ID,
            payload: EVENT_INPUT,
            created_at: NOW_ISO,
            updated_at: NOW_ISO,
          },
        ]);
      }
      if (tableOf(url) === "mytempo_accounts" && method === "GET") {
        return json([
          {
            id: ATHLETE_ID,
            public_id: ATHLETE_PUBLIC,
            display_name: "Avery Stone",
          },
        ]);
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    const invalid = await getCoachEvents(
      makeRequest("/api/coach/events?oldest=2026-12-27&newest=2026-12-21"),
    );
    expect(invalid.status).toBe(400);

    const response = await getCoachEvents(
      makeRequest("/api/coach/events?oldest=2026-12-21&newest=2026-12-27"),
    );
    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload.events).toHaveLength(1);
    expect(payload.events[0]).toMatchObject({
      id: EVENT_ID,
      event: { name: "Easy zone 2", startDateLocal: "2026-12-24T07:00:00" },
      athlete: { publicId: ATHLETE_PUBLIC, name: "Avery Stone" },
    });
  });

  it("adds one planned activity for several accepted athletes", async () => {
    await signIn(COACH_ACCOUNT);
    const { calls } = installFetch(({ url, method, body }) => {
      if (tableOf(url) === "mytempo_accounts" && method === "GET") {
        const publicId = url.searchParams.get("public_id");
        if (publicId === `eq.${ATHLETE_PUBLIC}`) {
          return json([
            {
              id: ATHLETE_ID,
              public_id: ATHLETE_PUBLIC,
              display_name: "Avery Stone",
            },
          ]);
        }
        if (publicId === `eq.${SECOND_ATHLETE_PUBLIC}`) {
          return json([
            {
              id: SECOND_ATHLETE_ID,
              public_id: SECOND_ATHLETE_PUBLIC,
              display_name: "Sam Riley",
            },
          ]);
        }
        return json([]);
      }
      if (tableOf(url) === "mytempo_coach_athletes" && method === "GET") {
        const athlete = url.searchParams.get("athlete_account_id");
        return json(
          athlete === `eq.${ATHLETE_ID}` || athlete === `eq.${SECOND_ATHLETE_ID}`
            ? [{ id: LINK_ID }]
            : [],
        );
      }
      if (tableOf(url) === "mytempo_coach_events" && method === "POST") {
        const rows = Array.isArray(body)
          ? (body as Array<{ athlete_account_id: string; payload: unknown }>)
          : [];
        return json(
          rows.map((row, index) => ({
            id:
              index === 0
                ? EVENT_ID
                : `${SECOND_EVENT_ID.slice(0, 35)}${index}`,
            coach_account_id: COACH_ID,
            athlete_account_id: row.athlete_account_id,
            payload: row.payload,
            created_at: NOW_ISO,
            updated_at: NOW_ISO,
          })),
          201,
        );
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    const response = await postCoachEvent(
      makeRequest("/api/coach/events", {
        method: "POST",
        body: {
          athletes: [ATHLETE_PUBLIC, SECOND_ATHLETE_PUBLIC],
          event: EVENT_INPUT,
        },
      }),
    );
    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload.events).toHaveLength(2);
    expect(payload.events.map((item: { id: string }) => item.id)).toEqual([
      EVENT_ID,
      `${SECOND_EVENT_ID.slice(0, 35)}1`,
    ]);
    const inserted = calls.find(
      (call) =>
        call.method === "POST" && tableOf(call.url) === "mytempo_coach_events",
    );
    expect(inserted?.body).toEqual([
      {
        coach_account_id: COACH_ID,
        athlete_account_id: ATHLETE_ID,
        payload: EVENT_INPUT,
      },
      {
        coach_account_id: COACH_ID,
        athlete_account_id: SECOND_ATHLETE_ID,
        payload: EVENT_INPUT,
      },
    ]);
  });
});

describe("coach direct messages through the messaging route", () => {
  async function cookieFor(account: AccountInfo) {
    const token = await createSessionToken({ account });
    return `${SESSION_COOKIE_NAME}=${token}`;
  }

  it("reads and sends direct messages between accepted contacts", async () => {
    const cookie = await cookieFor(ATHLETE_ACCOUNT);
    const { calls } = installFetch(({ url, method }) => {
      const table = tableOf(url);
      if (table === "mytempo_accounts" && method === "GET") {
        if (url.searchParams.get("id") === `eq.${ATHLETE_ID}`) {
          return json([
            {
              id: ATHLETE_ID,
              email: "athlete@example.com",
              password_hash: "scrypt$x",
              public_id: ATHLETE_PUBLIC,
              display_name: "Avery Stone",
              name_is_public: true,
              created_at: NOW_ISO,
              updated_at: NOW_ISO,
            },
          ]);
        }
        return json([
          {
            id: COACH_ID,
            public_id: COACH_PUBLIC,
            display_name: "Coach Casey",
            name_is_public: true,
          },
        ]);
      }
      if (table === "mytempo_coach_athletes" && method === "GET") {
        if (
          url.searchParams.get("coach_account_id") === `eq.${COACH_ID}` &&
          url.searchParams.get("athlete_account_id") === `eq.${ATHLETE_ID}`
        ) {
          return json([{ id: LINK_ID }]);
        }
        return json([]);
      }
      if (table === "mytempo_direct_messages" && method === "GET") {
        return json([
          {
            id: "ffffffff-ffff-4fff-8fff-ffffffffffff",
            coach_account_id: COACH_ID,
            athlete_account_id: ATHLETE_ID,
            sender_account_id: COACH_ID,
            sender_public_id: COACH_PUBLIC,
            sender_name: "Coach Casey",
            body: "Easy spin tomorrow.",
            created_at: "2026-12-22T09:30:00.000Z",
          },
        ]);
      }
      if (table === "mytempo_direct_messages" && method === "POST") {
        return json(
          [
            {
              id: "88888888-8888-4888-8888-888888888888",
              coach_account_id: COACH_ID,
              athlete_account_id: ATHLETE_ID,
              sender_account_id: ATHLETE_ID,
              sender_public_id: ATHLETE_PUBLIC,
              sender_name: "Avery Stone",
              body: "Thanks coach!",
              created_at: "2026-12-22T09:40:00.000Z",
            },
          ],
          201,
        );
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    const read = await getMytempo(
      makeRequest(`/api/messages/mytempo?contact=${COACH_PUBLIC}`, { cookie }),
    );
    expect(read.status).toBe(200);
    const readPayload = await read.json();
    expect(readPayload).toEqual({
      source: "mytempo",
      messages: [
        {
          id: "ffffffff-ffff-4fff-8fff-ffffffffffff",
          senderId: COACH_PUBLIC,
          senderName: "Coach Casey",
          content: "Easy spin tomorrow.",
          createdAt: "2026-12-22T09:30:00.000Z",
          mine: false,
          type: "TEXT",
        },
      ],
    });

    const write = await postMytempo(
      makeRequest("/api/messages/mytempo", {
        method: "POST",
        cookie,
        body: {
          action: "send_direct",
          to: COACH_PUBLIC,
          content: "  Thanks coach!  ",
        },
      }),
    );
    expect(write.status).toBe(200);
    expect(await write.json()).toMatchObject({
      ok: true,
      message: {
        senderId: ATHLETE_PUBLIC,
        content: "Thanks coach!",
        mine: true,
      },
    });
    const inserted = calls.find(
      (call) =>
        call.method === "POST" &&
        tableOf(call.url) === "mytempo_direct_messages",
    );
    expect(inserted?.body).toMatchObject({
      coach_account_id: COACH_ID,
      athlete_account_id: ATHLETE_ID,
      sender_account_id: ATHLETE_ID,
      sender_public_id: ATHLETE_PUBLIC,
      sender_name: "Avery Stone",
      body: "Thanks coach!",
    });
  });

  it("refuses to message someone who is not an accepted contact", async () => {
    const cookie = await cookieFor(ATHLETE_ACCOUNT);
    installFetch(({ url, method }) => {
      if (tableOf(url) === "mytempo_accounts") {
        return json([
          {
            id: COACH_ID,
            public_id: COACH_PUBLIC,
            display_name: "Coach Casey",
          },
        ]);
      }
      if (tableOf(url) === "mytempo_coach_athletes") return json([]);
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    const response = await getMytempo(
      makeRequest(`/api/messages/mytempo?contact=${COACH_PUBLIC}`, { cookie }),
    );
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      error: {
        code: "forbidden",
        message:
          "You can message a coach or athlete after they accept the coaching link.",
      },
    });
  });
});

describe("coach calendar athlete activities", () => {
  const activity = (
    overrides: Partial<CoachCalendarActivity> & {
      athletePublicId?: string;
      athleteName?: string;
    } = {},
  ): CoachCalendarActivity => {
    const { athletePublicId, athleteName, ...rest } = overrides;
    return {
      id: `${athletePublicId ?? ATHLETE_PUBLIC}:act-1`,
      activityId: "act-1",
      name: "Morning Run",
      type: "Run",
      startDateLocal: "2026-12-22T07:00:00",
      day: "2026-12-22",
      distanceMeters: 8000,
      movingTimeSeconds: 2400,
      averageHeartRate: 148,
      trainingLoad: 62,
      athlete: {
        publicId: athletePublicId ?? ATHLETE_PUBLIC,
        name: athleteName ?? "Avery Stone",
      },
      ...rest,
    };
  };

  it("keeps every athlete for null and filters to one athlete otherwise", () => {
    const rows = [
      activity(),
      activity({ athletePublicId: SECOND_ATHLETE_PUBLIC, athleteName: "Sam Lee" }),
    ];
    expect(filterCoachActivitiesByAthlete(rows, null)).toHaveLength(2);
    expect(
      filterCoachActivitiesByAthlete(rows, SECOND_ATHLETE_PUBLIC).map(
        (entry) => entry.id,
      ),
    ).toEqual([`${SECOND_ATHLETE_PUBLIC}:act-1`]);
  });

  it("groups activities by day inside the range, sorted by time then name", () => {
    const rows = [
      activity({ id: "a", activityId: "a", startDateLocal: "2026-12-22T18:00:00" }),
      activity({
        id: "b",
        activityId: "b",
        startDateLocal: "2026-12-22T06:00:00",
        athletePublicId: SECOND_ATHLETE_PUBLIC,
        athleteName: "Sam Lee",
      }),
      activity({
        id: "c",
        activityId: "c",
        day: "2026-12-01",
        startDateLocal: "2026-12-01T06:00:00",
      }),
      activity({
        id: "d",
        activityId: "d",
        day: "2026-12-30",
        startDateLocal: "2026-12-30T06:00:00",
      }),
    ];
    const grouped = groupCoachActivitiesByDay(rows, "2026-12-15", "2026-12-25");
    expect(Array.from(grouped.keys())).toEqual(["2026-12-22"]);
    expect(grouped.get("2026-12-22")?.map((entry) => entry.id)).toEqual([
      "b",
      "a",
    ]);
  });

  it("validates shared activity summaries", () => {
    const valid = coachActivityShareSchema.safeParse({
      activities: [
        {
          activityId: "i123",
          name: "Tempo Run",
          type: "Run",
          startDateLocal: "2026-12-22T07:00:00",
          distanceMeters: 10000,
          movingTimeSeconds: 2700,
          averageHeartRate: 160,
          trainingLoad: 85,
        },
      ],
    });
    expect(valid.success).toBe(true);

    const badDate = coachActivityShareSchema.safeParse({
      activities: [
        {
          activityId: "i123",
          name: "Tempo Run",
          startDateLocal: "22-12-2026",
        },
      ],
    });
    expect(badDate.success).toBe(false);

    const negative = coachActivityShareSchema.safeParse({
      activities: [
        {
          activityId: "i123",
          name: "Tempo Run",
          startDateLocal: "2026-12-22T07:00:00",
          distanceMeters: -5,
        },
      ],
    });
    expect(negative.success).toBe(false);

    const tooMany = coachActivityShareSchema.safeParse({
      activities: Array.from({ length: 121 }, (_, index) => ({
        activityId: `i${index}`,
        name: "Run",
        startDateLocal: "2026-12-22T07:00:00",
      })),
    });
    expect(tooMany.success).toBe(false);
  });
});
