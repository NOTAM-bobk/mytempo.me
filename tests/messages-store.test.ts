import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COMMUNITY_GROUP_ID } from "@/lib/messages/rules";
import {
  MytempoForbiddenError,
  MytempoStoreError,
  addMyTempoMember,
  createMyTempoGroup,
  deleteMyTempoGroup,
  ensureCommunityGroup,
  isMyTempoChatConfigured,
  listMyTempoGroups,
  listMyTempoMessages,
  renameMyTempoGroup,
  sendMyTempoMessage,
} from "@/lib/messages/supabase";

const SUPABASE_URL = "https://db.example.test";
const SERVICE_KEY = "service-role-test-key";
const GROUP_ID = "7c1f5e4a-2b1d-4f0a-9d63-6a1b2c3d4e5f";
const ME = "i12345";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

type FetchCall = [string, RequestInit];

beforeEach(() => {
  vi.stubEnv("SUPABASE_URL", SUPABASE_URL);
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", SERVICE_KEY);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Mytempo chat store", () => {
  it("needs both the Supabase URL and the service role key", () => {
    vi.stubEnv("SUPABASE_URL", "");
    expect(isMyTempoChatConfigured()).toBe(false);
    vi.stubEnv("SUPABASE_URL", SUPABASE_URL);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    expect(isMyTempoChatConfigured()).toBe(false);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", SERVICE_KEY);
    expect(isMyTempoChatConfigured()).toBe(true);
  });

  it("reports not configured instead of calling the network", async () => {
    vi.stubEnv("SUPABASE_URL", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(listMyTempoGroups(ME)).rejects.toMatchObject({
      status: 503,
      code: "mytempo_not_configured",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("lists only the athlete's groups with the newest message as preview", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      const table = url.pathname.split("/").pop();
      const query = url.searchParams;
      if (table === "mytempo_chat_members" && query.get("select") === "group_id") {
        expect(query.get("athlete_id")).toBe(`eq.${ME}`);
        return json([{ group_id: GROUP_ID }]);
      }
      if (table === "mytempo_chat_groups") {
        expect(query.get("id")).toBe(`in.(${GROUP_ID})`);
        return json([
          {
            id: GROUP_ID,
            name: "Weekend crew",
            created_by: ME,
            created_at: "2026-12-18T10:00:00Z",
            secret: "not copied",
          },
        ]);
      }
      if (table === "mytempo_chat_members") {
        return json([
          {
            group_id: GROUP_ID,
            athlete_id: ME,
            athlete_name: "Alex Morgan",
            joined_at: "2026-12-18T10:00:00Z",
          },
          {
            group_id: GROUP_ID,
            athlete_id: "i40021",
            athlete_name: "Maya Chen",
            joined_at: "2026-12-18T10:01:00Z",
          },
        ]);
      }
      if (table === "mytempo_chat_messages") {
        expect(query.get("order")).toBe("created_at.desc");
        return json([
          {
            id: "m2",
            group_id: GROUP_ID,
            sender_id: "i40021",
            sender_name: "Maya Chen",
            body: "  See you at 8.\nBring lights. ",
            created_at: "2026-12-20T08:30:00Z",
          },
          {
            id: "m1",
            group_id: GROUP_ID,
            sender_id: ME,
            sender_name: "Alex Morgan",
            body: "Older message",
            created_at: "2026-12-19T08:30:00Z",
          },
        ]);
      }
      throw new Error(`Unexpected request: ${String(input)}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const groups = await listMyTempoGroups(ME);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toEqual({
      id: GROUP_ID,
      kind: "group",
      name: "Weekend crew",
      preview: "See you at 8. Bring lights.",
      lastSenderName: "Maya Chen",
      updatedAt: "2026-12-20T08:30:00Z",
      unreadCount: 0,
      otherAthleteId: null,
      members: [
        { id: ME, name: "Alex Morgan" },
        { id: "i40021", name: "Maya Chen" },
      ],
      createdBy: ME,
    });
    expect(JSON.stringify(groups)).not.toContain("not copied");

    const [url, init] = fetchMock.mock.calls[0] as unknown as FetchCall;
    expect(url.startsWith(`${SUPABASE_URL}/rest/v1/`)).toBe(true);
    const headers = new Headers(init.headers);
    expect(headers.get("apikey")).toBe(SERVICE_KEY);
    expect(headers.get("authorization")).toBe(`Bearer ${SERVICE_KEY}`);
  });

  it("joins the default Zone2 Community group once and then skips writes", async () => {
    const posts: Array<{
      table: string;
      body: unknown;
      onConflict: string | null;
    }> = [];
    let joined = false;
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(String(input));
        const method = (init?.method ?? "GET").toUpperCase();
        const table = url.pathname.split("/").pop() ?? "";
        if (table === "mytempo_chat_members" && method === "GET") {
          expect(url.searchParams.get("group_id")).toBe(
            `eq.${COMMUNITY_GROUP_ID}`,
          );
          expect(url.searchParams.get("athlete_id")).toBe(`eq.${ME}`);
          return json(joined ? [{ athlete_id: ME }] : []);
        }
        if (method === "POST") {
          posts.push({
            table,
            body: JSON.parse(String(init?.body)),
            onConflict: url.searchParams.get("on_conflict"),
          });
          if (table === "mytempo_chat_members") joined = true;
          return new Response(null, { status: 201 });
        }
        throw new Error(`Unexpected request: ${method} ${url}`);
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    await ensureCommunityGroup({ id: ME, name: "Alex Morgan" });
    await ensureCommunityGroup({ id: ME, name: "Alex Morgan" });

    expect(posts).toEqual([
      {
        table: "mytempo_chat_groups",
        body: {
          id: COMMUNITY_GROUP_ID,
          name: "Zone2 Community",
          created_by: "zone2",
        },
        onConflict: "id",
      },
      {
        table: "mytempo_chat_members",
        body: {
          group_id: COMMUNITY_GROUP_ID,
          athlete_id: ME,
          athlete_name: "Alex Morgan",
        },
        onConflict: "group_id,athlete_id",
      },
    ]);
  });

  it("pins Zone2 Community first and protects it from rename and delete", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      const table = url.pathname.split("/").pop();
      const query = url.searchParams;
      if (
        table === "mytempo_chat_members" &&
        query.get("select") === "group_id"
      ) {
        return json([
          { group_id: GROUP_ID },
          { group_id: COMMUNITY_GROUP_ID },
        ]);
      }
      if (table === "mytempo_chat_groups") {
        return json([
          {
            id: GROUP_ID,
            name: "Weekend crew",
            created_by: ME,
            created_at: "2026-12-18T10:00:00Z",
          },
          {
            id: COMMUNITY_GROUP_ID,
            name: "Zone2 Community",
            created_by: "zone2",
            created_at: "2026-01-01T00:00:00Z",
          },
        ]);
      }
      if (table === "mytempo_chat_members") return json([]);
      if (table === "mytempo_chat_messages") return json([]);
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const groups = await listMyTempoGroups(ME);
    expect(groups.map((group) => group.name)).toEqual([
      "Zone2 Community",
      "Weekend crew",
    ]);

    fetchMock.mockClear();
    await expect(
      renameMyTempoGroup({
        groupId: COMMUNITY_GROUP_ID,
        actorId: ME,
        name: "New name",
      }),
    ).rejects.toMatchObject({
      message: "The Zone2 Community group cannot be renamed.",
    });
    await expect(
      deleteMyTempoGroup({ groupId: COMMUNITY_GROUP_ID, actorId: ME }),
    ).rejects.toMatchObject({
      message: "The Zone2 Community group cannot be deleted.",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns no groups without extra queries when the athlete has none", async () => {
    const fetchMock = vi.fn(async () => json([]));
    vi.stubGlobal("fetch", fetchMock);
    await expect(listMyTempoGroups(ME)).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("refuses to send when the athlete is not a member", async () => {
    const fetchMock = vi.fn(async () => json([]));
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      sendMyTempoMessage({
        groupId: GROUP_ID,
        sender: { id: ME, name: "Alex" },
        content: "Hello",
      }),
    ).rejects.toBeInstanceOf(MytempoForbiddenError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as FetchCall;
    expect(url).toContain("athlete_id=eq.i12345");
    expect(init.method ?? "GET").toBe("GET");
  });

  it("posts a message after the membership check and returns the saved row", async () => {
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(String(input));
        if ((init?.method ?? "GET") === "GET") {
          return json([{ athlete_id: ME }]);
        }
        expect(url.pathname.endsWith("/mytempo_chat_messages")).toBe(true);
        expect(init?.method).toBe("POST");
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        expect(body).toEqual({
          group_id: GROUP_ID,
          sender_id: ME,
          sender_name: "Alex Morgan",
          body: "Hello team",
        });
        return json(
          [
            {
              id: "msg-1",
              ...body,
              created_at: "2026-12-20T09:00:00Z",
            },
          ],
          201,
        );
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    const message = await sendMyTempoMessage({
      groupId: GROUP_ID,
      sender: { id: ME, name: "Alex Morgan" },
      content: "  Hello team  ",
    });
    expect(message).toEqual({
      id: "msg-1",
      senderId: ME,
      senderName: "Alex Morgan",
      content: "Hello team",
      createdAt: "2026-12-20T09:00:00Z",
      mine: true,
      type: "TEXT",
    });
  });

  it("creates a group with the creator first and removes duplicate members", async () => {
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(String(input));
        if (url.pathname.endsWith("/mytempo_chat_groups")) {
          return json(
            [
              {
                id: GROUP_ID,
                name: "Run crew",
                created_by: ME,
                created_at: "2026-12-20T09:00:00Z",
              },
            ],
            201,
          );
        }
        expect(url.pathname.endsWith("/mytempo_chat_members")).toBe(true);
        const rows = JSON.parse(String(init?.body)) as Array<
          Record<string, string>
        >;
        expect(rows).toEqual([
          { group_id: GROUP_ID, athlete_id: ME, athlete_name: "Alex Morgan" },
          { group_id: GROUP_ID, athlete_id: "i40021", athlete_name: "Maya Chen" },
        ]);
        return new Response(null, { status: 201 });
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    const group = await createMyTempoGroup({
      name: "Run crew",
      creator: { id: ME, name: "Alex Morgan" },
      members: [
        { id: ME, name: "Alex Morgan" },
        { id: "i40021", name: "Maya Chen" },
        { id: "i40021", name: "Maya Chen" },
      ],
    });
    expect(group.name).toBe("Run crew");
    expect(group.members.map((member) => member.id)).toEqual([ME, "i40021"]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("adds a member with an upsert after checking the actor is a member", async () => {
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(String(input));
        if ((init?.method ?? "GET") === "GET") return json([{ athlete_id: ME }]);
        expect(url.searchParams.get("on_conflict")).toBe("group_id,athlete_id");
        expect(new Headers(init?.headers).get("prefer")).toContain(
          "resolution=merge-duplicates",
        );
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        expect(body).toEqual({
          group_id: GROUP_ID,
          athlete_id: "i40021",
          athlete_name: "Maya Chen",
        });
        return new Response(null, { status: 201 });
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    const member = await addMyTempoMember({
      groupId: GROUP_ID,
      actorId: ME,
      member: { id: "i40021", name: "Maya Chen" },
    });
    expect(member).toEqual({ id: "i40021", name: "Maya Chen" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("loads messages oldest first and rejects unsafe group ids before fetch", async () => {
    const fetchMock = vi.fn(async () =>
      json([
        { id: "m2", sender_id: "i40021", sender_name: "Maya", body: "New", created_at: "2026-12-20T09:01:00Z" },
        { id: "m1", sender_id: ME, sender_name: "Alex", body: "Old", created_at: "2026-12-20T09:00:00Z" },
      ]),
    );
    vi.stubGlobal("fetch", fetchMock);

    const messages = await listMyTempoMessages(GROUP_ID, ME);
    expect(messages.map((message) => message.content)).toEqual(["Old", "New"]);
    expect(messages[1]?.mine).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    fetchMock.mockClear();
    await expect(
      listMyTempoMessages("1);drop", ME),
    ).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("polls a thread from the newest shown message instead of refetching history", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/mytempo_chat_members")) {
        return json([{ athlete_id: ME }]);
      }
      expect(url.searchParams.get("created_at")).toBe(
        "gte.2026-12-20T09:00:00.000Z",
      );
      expect(url.searchParams.get("limit")).toBe("100");
      return json([
        {
          id: "m2",
          sender_id: "i40021",
          sender_name: "Maya",
          body: "New",
          created_at: "2026-12-20T09:01:00.000Z",
        },
        {
          id: "m1",
          sender_id: ME,
          sender_name: "Alex",
          body: "Already shown",
          created_at: "2026-12-20T09:00:00.000Z",
        },
      ]);
    });
    vi.stubGlobal("fetch", fetchMock);

    const messages = await listMyTempoMessages(GROUP_ID, ME, {
      after: "2026-12-20T09:00:00.000Z",
    });
    expect(messages.map((message) => message.id)).toEqual(["m1", "m2"]);

    fetchMock.mockClear();
    await expect(
      listMyTempoMessages(GROUP_ID, ME, {
        after: "2026-12-20T09:00:00Z)or(1.eq.1",
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("maps missing tables and rejected keys to a helpful setup error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        json({ code: "PGRST205", message: "relation does not exist" }, 404),
      ),
    );
    await expect(listMyTempoGroups(ME)).rejects.toMatchObject({
      status: 503,
      code: "mytempo_not_ready",
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({ message: "bad key" }, 401)),
    );
    await expect(listMyTempoGroups(ME)).rejects.toMatchObject({
      status: 503,
      code: "mytempo_not_ready",
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("offline");
      }),
    );
    await expect(listMyTempoGroups(ME)).rejects.toBeInstanceOf(
      MytempoStoreError,
    );
  });
});
