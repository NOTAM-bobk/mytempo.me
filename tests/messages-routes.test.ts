import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  GET as getIntervalsOverview,
  POST as startIntervalsChat,
} from "@/app/api/messages/intervals/route";
import {
  GET as getIntervalsChat,
  POST as replyIntervalsChat,
  PUT as seenIntervalsChat,
} from "@/app/api/messages/intervals/[chatId]/route";
import {
  GET as getMytempo,
  POST as postMytempo,
} from "@/app/api/messages/mytempo/route";
import { COMMUNITY_GROUP_ID } from "@/lib/messages/rules";
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
} from "@/lib/session";

const ORIGIN = "http://localhost:3000";
const BASE = "https://intervals.test/api/v1";
const SUPABASE_URL = "https://db.example.test";
const API_KEY = "test-api-key-123456";
const ME = "i12345";
const TODAY = "2026-12-20";
const GROUP_ID = "7c1f5e4a-2b1d-4f0a-9d63-6a1b2c3d4e5f";

const PROFILE = {
  id: ME,
  name: "Alex Morgan",
  email: "me@secret.test",
  profile_medium: "https://secret.test/me.jpg",
};

const RAW_CHAT = {
  id: 91001,
  type: "PRIVATE",
  name: "Maya Chen",
  other_athlete_id: "i40021",
  new_message_count: 2,
  updated: "2026-12-20T09:05:00Z",
  members: [
    {
      athlete_id: "i40021",
      name: "Maya Chen",
      email: "maya@secret.test",
      profile_medium: "https://secret.test/maya.jpg",
    },
  ],
  last_message: { content: "See you at 8.", name: "Maya Chen" },
  email: "chat@secret.test",
};

const RAW_PEOPLE = [
  {
    id: "i40021",
    name: "Maya Chen",
    city: "Boulder",
    country: "United States",
    email: "maya@secret.test",
    profile_medium: "https://secret.test/maya.jpg",
  },
];

let intervalsCookie = "";
let demoCookie = "";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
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

function chatContext(chatId: string) {
  return { params: Promise.resolve({ chatId }) };
}

beforeEach(async () => {
  vi.stubEnv("INTERVALS_API_BASE_URL", BASE);
  vi.stubEnv("SUPABASE_URL", "");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  intervalsCookie = `${SESSION_COOKIE_NAME}=${await createSessionToken({
    apiKey: API_KEY,
    athleteId: ME,
  })}`;
  demoCookie = `${SESSION_COOKIE_NAME}=${await createSessionToken({
    demo: true,
    demoDate: TODAY,
  })}`;
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("intervals.icu messaging routes", () => {
  it("lists sanitized chats, profile, and people", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === `${BASE}/athlete/${ME}`) return json(PROFILE);
      if (url === `${BASE}/athlete/${ME}/chats`) return json([RAW_CHAT]);
      if (url === `${BASE}/athletes`) return json(RAW_PEOPLE);
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await getIntervalsOverview(
      makeRequest("/api/messages/intervals", { cookie: intervalsCookie }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("vary")).toBe("Cookie");
    const payload = await response.json();
    expect(payload).toMatchObject({
      source: "intervals",
      demo: false,
      me: { id: ME, name: "Alex Morgan" },
      people: [
        { id: "i40021", name: "Maya Chen", detail: "Boulder, United States" },
      ],
    });
    expect(payload.chats).toEqual([
      {
        id: "91001",
        kind: "private",
        name: "Maya Chen",
        preview: "See you at 8.",
        lastSenderName: "Maya Chen",
        updatedAt: "2026-12-20T09:05:00Z",
        unreadCount: 2,
        otherAthleteId: "i40021",
        members: [{ id: "i40021", name: "Maya Chen" }],
        createdBy: null,
      },
    ]);
    const text = JSON.stringify(payload);
    expect(text).not.toContain("secret.test");
    expect(text).not.toContain("@");
  });

  it("sends replies with the numeric chat id and returns a clean message", async () => {
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        expect(String(input)).toBe(`${BASE}/chats/send-message`);
        expect(init?.method).toBe("POST");
        expect(JSON.parse(String(init?.body))).toEqual({
          chat_id: 91001,
          content: "Hello Maya",
          type: "TEXT",
        });
        return json({
          id: 500,
          message: {
            id: 500,
            athlete_id: ME,
            name: "Alex Morgan",
            content: "Hello Maya",
            created: "2026-12-20T09:10:00Z",
            type: "TEXT",
            email: "me@secret.test",
          },
          new_chat: null,
        });
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    const response = await replyIntervalsChat(
      makeRequest("/api/messages/intervals/91001", {
        method: "POST",
        cookie: intervalsCookie,
        body: { content: "  Hello Maya  " },
      }),
      chatContext("91001"),
    );

    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload.message).toEqual({
      id: "91001:500",
      senderId: ME,
      senderName: "Alex Morgan",
      content: "Hello Maya",
      createdAt: "2026-12-20T09:10:00Z",
      mine: true,
      type: "TEXT",
    });
    expect(JSON.stringify(payload)).not.toContain("secret.test");
  });

  it("starts a new chat and returns the sanitized chat and message", async () => {
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = (init?.method ?? "GET").toUpperCase();
        if (method === "GET" && url === `${BASE}/athlete/${ME}`) {
          return json(PROFILE);
        }
        if (method === "POST" && url === `${BASE}/chats/send-message`) {
          expect(JSON.parse(String(init?.body))).toEqual({
            to_athlete_id: "i40021",
            content: "Hi Maya",
            type: "TEXT",
          });
          return json({
            id: 600,
            message: {
              id: 600,
              athlete_id: ME,
              name: "Alex Morgan",
              content: "Hi Maya",
              created: "2026-12-20T09:20:00Z",
            },
            new_chat: {
              ...RAW_CHAT,
              id: 91005,
              new_message_count: 0,
              updated: "2026-12-20T09:20:00Z",
            },
          });
        }
        throw new Error(`Unexpected ${method} ${url}`);
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    const response = await startIntervalsChat(
      makeRequest("/api/messages/intervals", {
        method: "POST",
        cookie: intervalsCookie,
        body: { toAthleteId: "i40021", content: "  Hi Maya " },
      }),
    );

    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload.ok).toBe(true);
    expect(payload.chat).toMatchObject({
      id: "91005",
      name: "Maya Chen",
      otherAthleteId: "i40021",
    });
    expect(payload.message).toMatchObject({
      id: "91005:600",
      content: "Hi Maya",
      mine: true,
    });
    expect(JSON.stringify(payload)).not.toContain("secret.test");
  });

  it("rejects self chats and blank messages before calling intervals.icu", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const self = await startIntervalsChat(
      makeRequest("/api/messages/intervals", {
        method: "POST",
        cookie: intervalsCookie,
        body: { toAthleteId: ME, content: "Hello me" },
      }),
    );
    expect(self.status).toBe(400);
    expect(await self.json()).toMatchObject({
      error: { code: "validation_error", field: "toAthleteId" },
    });

    const blank = await replyIntervalsChat(
      makeRequest("/api/messages/intervals/91001", {
        method: "POST",
        cookie: intervalsCookie,
        body: { content: "   " },
      }),
      chatContext("91001"),
    );
    expect(blank.status).toBe(400);
    expect(await blank.json()).toMatchObject({
      error: { code: "validation_error", field: "content" },
    });

    const badChat = await replyIntervalsChat(
      makeRequest("/api/messages/intervals/abc", {
        method: "POST",
        cookie: intervalsCookie,
        body: { content: "Hello" },
      }),
      chatContext("abc"),
    );
    expect(badChat.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("loads a thread oldest first and drops deleted messages", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === `${BASE}/chats/91001`) return json(RAW_CHAT);
      if (url === `${BASE}/chats/91001/messages?limit=60`) {
        return json([
          {
            id: 102,
            athlete_id: "i40021",
            name: "Maya Chen",
            content: "Newest",
            created: "2026-12-20T09:05:00Z",
            deleted: false,
          },
          {
            id: 103,
            athlete_id: "i40021",
            name: "Maya Chen",
            content: "Deleted",
            created: "2026-12-20T09:02:00Z",
            deleted: true,
          },
          {
            id: 101,
            athlete_id: ME,
            name: "Alex Morgan",
            content: "Oldest",
            created: "2026-12-20T09:00:00Z",
          },
        ]);
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await getIntervalsChat(
      makeRequest("/api/messages/intervals/91001", { cookie: intervalsCookie }),
      chatContext("91001"),
    );
    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload.chat.id).toBe("91001");
    expect(payload.chat.unreadCount).toBe(2);
    expect(payload.messages.map((message: { id: string }) => message.id)).toEqual([
      "91001:101",
      "91001:102",
    ]);
    expect(payload.messages[0].mine).toBe(true);
    expect(payload.messages[1].mine).toBe(false);
  });

  it("accepts an empty mark-seen response from intervals.icu", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toBe(`${BASE}/chats/91001/messages/102/seen`);
      expect(init?.method).toBe("PUT");
      return new Response(null, { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await seenIntervalsChat(
      makeRequest("/api/messages/intervals/91001", {
        method: "PUT",
        cookie: intervalsCookie,
        body: { messageId: "102" },
      }),
      chatContext("91001"),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("serves sample intervals.icu chats in demo mode and blocks writes", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const overview = await getIntervalsOverview(
      makeRequest("/api/messages/intervals", { cookie: demoCookie }),
    );
    expect(overview.status).toBe(200);
    const payload = await overview.json();
    expect(payload.demo).toBe(true);
    expect(payload.chats.length).toBeGreaterThan(0);

    const write = await startIntervalsChat(
      makeRequest("/api/messages/intervals", {
        method: "POST",
        cookie: demoCookie,
        body: { toAthleteId: "i40021", content: "Hello" },
      }),
    );
    expect(write.status).toBe(403);
    expect(await write.json()).toMatchObject({
      error: { code: "demo_read_only" },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("Mytempo Group messaging routes", () => {
  it("reports setup needed when Supabase env vars are missing", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await getMytempo(
      makeRequest("/api/messages/mytempo", { cookie: intervalsCookie }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      source: "mytempo",
      configured: false,
      demo: false,
      me: { id: ME, name: "Athlete" },
      groups: [],
      people: [],
      contacts: [],
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("serves demo groups and messages, and blocks demo writes", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const overview = await getMytempo(
      makeRequest("/api/messages/mytempo", { cookie: demoCookie }),
    );
    expect(overview.status).toBe(200);
    const payload = await overview.json();
    expect(payload).toMatchObject({
      source: "mytempo",
      configured: true,
      demo: true,
    });
    expect(payload.groups.length).toBeGreaterThan(0);

    const groupId = payload.groups[0].id as string;
    const thread = await getMytempo(
      makeRequest(`/api/messages/mytempo?groupId=${groupId}`, {
        cookie: demoCookie,
      }),
    );
    expect(thread.status).toBe(200);
    expect((await thread.json()).messages.length).toBeGreaterThan(0);

    const missing = await getMytempo(
      makeRequest("/api/messages/mytempo?groupId=missing", {
        cookie: demoCookie,
      }),
    );
    expect(missing.status).toBe(404);

    const write = await postMytempo(
      makeRequest("/api/messages/mytempo", {
        method: "POST",
        cookie: demoCookie,
        body: { action: "send", groupId, content: "Hello" },
      }),
    );
    expect(write.status).toBe(403);
    expect(await write.json()).toMatchObject({
      error: { code: "demo_read_only" },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("loads configured overview data from Supabase and intervals.icu", async () => {
    vi.stubEnv("SUPABASE_URL", SUPABASE_URL);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test-key");
    let joinedCommunity = false;
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(String(input));
        const method = (init?.method ?? "GET").toUpperCase();
        if (url.hostname === "intervals.test") {
          if (url.pathname.endsWith(`/athlete/${ME}`)) return json(PROFILE);
          if (url.pathname.endsWith("/athletes")) return json(RAW_PEOPLE);
          throw new Error(`Unexpected intervals request: ${url}`);
        }
        if (url.hostname === "db.example.test") {
          const table = url.pathname.split("/").pop();
          if (table === "mytempo_chat_members" && method === "GET") {
            if (url.searchParams.get("athlete_id") === `eq.${ME}`) {
              if (url.searchParams.get("group_id") === `eq.${COMMUNITY_GROUP_ID}`) {
                return json(joinedCommunity ? [{ athlete_id: ME }] : []);
              }
              return json(joinedCommunity ? [{ group_id: COMMUNITY_GROUP_ID }] : []);
            }
            return json(
              joinedCommunity
                ? [
                    {
                      group_id: COMMUNITY_GROUP_ID,
                      athlete_id: ME,
                      athlete_name: "Alex Morgan",
                      joined_at: "2026-12-20T09:00:00Z",
                    },
                  ]
                : [],
            );
          }
          if (table === "mytempo_chat_groups" && method === "POST") {
            const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
            expect(body).toEqual({
              id: COMMUNITY_GROUP_ID,
              name: "Zone2 Community",
              created_by: "zone2",
            });
            return new Response(null, { status: 201 });
          }
          if (table === "mytempo_chat_members" && method === "POST") {
            const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
            expect(body).toEqual({
              group_id: COMMUNITY_GROUP_ID,
              athlete_id: ME,
              athlete_name: "Alex Morgan",
            });
            joinedCommunity = true;
            return new Response(null, { status: 201 });
          }
          if (table === "mytempo_chat_groups") {
            expect(url.searchParams.get("id")).toBe(
              `in.(${COMMUNITY_GROUP_ID})`,
            );
            return json([
              {
                id: COMMUNITY_GROUP_ID,
                name: "Zone2 Community",
                created_by: "zone2",
                created_at: "2026-12-20T09:00:00Z",
              },
            ]);
          }
          if (table === "mytempo_chat_messages") return json([]);
        }
        throw new Error(`Unexpected request: ${method} ${url}`);
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    const response = await getMytempo(
      makeRequest("/api/messages/mytempo", { cookie: intervalsCookie }),
    );
    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload).toMatchObject({
      source: "mytempo",
      configured: true,
      demo: false,
      me: { id: ME, name: "Alex Morgan" },
      people: [
        { id: "i40021", name: "Maya Chen", detail: "Boulder, United States" },
      ],
    });
    expect(payload.groups).toHaveLength(1);
    expect(payload.groups[0]).toMatchObject({
      id: COMMUNITY_GROUP_ID,
      name: "Zone2 Community",
      createdBy: "zone2",
      members: [{ id: ME, name: "Alex Morgan" }],
    });
    expect(joinedCommunity).toBe(true);
    expect(JSON.stringify(payload)).not.toContain("secret.test");
  });

  it("sends a group message after the membership check", async () => {
    vi.stubEnv("SUPABASE_URL", SUPABASE_URL);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test-key");
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(String(input));
        const method = (init?.method ?? "GET").toUpperCase();
        if (url.hostname === "intervals.test") {
          if (url.pathname.endsWith(`/athlete/${ME}`)) return json(PROFILE);
          throw new Error(`Unexpected intervals request: ${url}`);
        }
        if (url.pathname.endsWith("/mytempo_chat_members") && method === "GET") {
          return json([{ athlete_id: ME }]);
        }
        if (url.pathname.endsWith("/mytempo_chat_messages") && method === "POST") {
          const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
          expect(body).toEqual({
            group_id: GROUP_ID,
            sender_id: ME,
            sender_name: "Alex Morgan",
            body: "Hello crew",
          });
          return json(
            [
              {
                id: "msg-1",
                ...body,
                created_at: "2026-12-20T10:00:00Z",
              },
            ],
            201,
          );
        }
        throw new Error(`Unexpected request: ${method} ${url}`);
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    const response = await postMytempo(
      makeRequest("/api/messages/mytempo", {
        method: "POST",
        cookie: intervalsCookie,
        body: { action: "send", groupId: GROUP_ID, content: "  Hello crew " },
      }),
    );
    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload.message).toMatchObject({
      id: "msg-1",
      content: "Hello crew",
      senderName: "Alex Morgan",
      mine: true,
    });
  });

  it("rejects a malformed poll cursor before loading messages", async () => {
    vi.stubEnv("SUPABASE_URL", SUPABASE_URL);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-test-key");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = await getMytempo(
      makeRequest(
        `/api/messages/mytempo?groupId=${GROUP_ID}&after=${encodeURIComponent("yesterday")}`,
        { cookie: intervalsCookie },
      ),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: { code: "validation_error" },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("requires a session and same-origin writes", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const noSession = await getMytempo(
      makeRequest("/api/messages/mytempo", { cookie: null }),
    );
    expect(noSession.status).toBe(401);
    expect(await noSession.json()).toMatchObject({
      error: { code: "reauth_required" },
    });

    const crossSite = await postMytempo(
      makeRequest("/api/messages/mytempo", {
        method: "POST",
        cookie: intervalsCookie,
        origin: "https://evil.example",
        body: { action: "send", groupId: GROUP_ID, content: "Hello" },
      }),
    );
    expect(crossSite.status).toBe(403);
    expect(await crossSite.json()).toMatchObject({
      error: { code: "forbidden" },
    });

    const noContentType = await postMytempo(
      new NextRequest(`${ORIGIN}/api/messages/mytempo`, {
        method: "POST",
        headers: {
          host: "localhost:3000",
          origin: ORIGIN,
          cookie: intervalsCookie,
        },
        body: "hello",
      }),
    );
    expect(noContentType.status).toBe(415);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
