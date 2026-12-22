import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MytempoForbiddenError,
  MytempoStoreError,
  deleteMyTempoGroup,
  renameMyTempoGroup,
} from "@/lib/messages/supabase";
import { mytempoActionSchema } from "@/lib/messages/rules";

const SUPABASE_URL = "https://db.example.test";
const SERVICE_KEY = "service-role-test-key";
const GROUP_ID = "7c1f5e4a-2b1d-4f0a-9d63-6a1b2c3d4e5f";
const ME = "Z2-ABCDEFGH";
const OTHER = "Z2-JKLMNPQR";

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

describe("Zone2 Group settings actions", () => {
  it("accepts rename and delete actions and validates names", () => {
    expect(
      mytempoActionSchema.parse({
        action: "rename_group",
        groupId: GROUP_ID,
        name: "  Track   club  ",
      }),
    ).toEqual({
      action: "rename_group",
      groupId: GROUP_ID,
      name: "Track club",
    });
    expect(
      mytempoActionSchema.safeParse({
        action: "rename_group",
        groupId: GROUP_ID,
        name: "A",
      }).success,
    ).toBe(false);
    expect(
      mytempoActionSchema.safeParse({
        action: "rename_group",
        groupId: "not-a-group",
        name: "Valid name",
      }).success,
    ).toBe(false);
    expect(
      mytempoActionSchema.safeParse({
        action: "delete_group",
        groupId: GROUP_ID,
      }).success,
    ).toBe(true);
    expect(
      mytempoActionSchema.safeParse({ action: "delete_group" }).success,
    ).toBe(false);
  });

  it("lets the creator rename a group and returns the updated summary", async () => {
    const calls: FetchCall[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      const method = init?.method ?? "GET";
      calls.push([`${method} ${url.pathname}?${url.searchParams.toString()}`, init ?? {}]);
      const table = url.pathname.split("/").pop();
      const query = url.searchParams;
      if (table === "mytempo_chat_groups" && method === "GET") {
        expect(query.get("id")).toBe(`eq.${GROUP_ID}`);
        return json([
          {
            id: GROUP_ID,
            name: "Old name",
            created_by: ME,
            created_at: "2026-12-18T10:00:00Z",
          },
        ]);
      }
      if (table === "mytempo_chat_groups" && method === "PATCH") {
        expect(query.get("id")).toBe(`eq.${GROUP_ID}`);
        return json([
          {
            id: GROUP_ID,
            name: "Weekend crew",
            created_by: ME,
            created_at: "2026-12-18T10:00:00Z",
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
            athlete_id: OTHER,
            athlete_name: "Maya Chen",
            joined_at: "2026-12-18T10:01:00Z",
          },
        ]);
      }
      if (table === "mytempo_chat_messages") {
        return json([
          {
            id: "m2",
            group_id: GROUP_ID,
            sender_id: OTHER,
            sender_name: "Maya Chen",
            body: "See you at 8.",
            created_at: "2026-12-20T08:30:00Z",
          },
        ]);
      }
      throw new Error(`Unexpected request: ${method} ${String(input)}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const summary = await renameMyTempoGroup({
      groupId: GROUP_ID,
      actorId: ME,
      name: "  Weekend   crew ",
    });

    expect(summary).toMatchObject({
      id: GROUP_ID,
      name: "Weekend crew",
      createdBy: ME,
      preview: "See you at 8.",
      members: [
        { id: ME, name: "Alex Morgan" },
        { id: OTHER, name: "Maya Chen" },
      ],
    });
    const patchCall = calls.find(([key]) => key.startsWith("PATCH "));
    expect(patchCall).toBeDefined();
    expect(JSON.parse(String(patchCall?.[1]?.body))).toEqual({
      name: "Weekend crew",
    });
  });

  it("rejects a rename from someone who is not the creator", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      const table = url.pathname.split("/").pop();
      if (table === "mytempo_chat_groups" && (init?.method ?? "GET") === "GET") {
        return json([
          {
            id: GROUP_ID,
            name: "Weekend crew",
            created_by: OTHER,
            created_at: "2026-12-18T10:00:00Z",
          },
        ]);
      }
      throw new Error(`Unexpected request: ${String(input)}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      renameMyTempoGroup({ groupId: GROUP_ID, actorId: ME, name: "New name" }),
    ).rejects.toMatchObject({
      name: "MytempoForbiddenError",
      message: "Only the group creator can change this group.",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("lets the creator delete a group with its messages and members", async () => {
    const deletes: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      const method = init?.method ?? "GET";
      const table = url.pathname.split("/").pop();
      if (table === "mytempo_chat_groups" && method === "GET") {
        return json([
          {
            id: GROUP_ID,
            name: "Weekend crew",
            created_by: ME,
            created_at: "2026-12-18T10:00:00Z",
          },
        ]);
      }
      if (method === "DELETE") {
        deletes.push(`${table}?${url.searchParams.toString()}`);
        return new Response(null, { status: 204 });
      }
      throw new Error(`Unexpected request: ${method} ${String(input)}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    await deleteMyTempoGroup({ groupId: GROUP_ID, actorId: ME });

    expect(deletes).toEqual([
      `mytempo_chat_messages?group_id=eq.${GROUP_ID}`,
      `mytempo_chat_members?group_id=eq.${GROUP_ID}`,
      `mytempo_chat_groups?id=eq.${GROUP_ID}`,
    ]);
  });

  it("rejects a delete from someone who is not the creator", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      const table = url.pathname.split("/").pop();
      if (
        table === "mytempo_chat_groups" &&
        (init?.method ?? "GET") === "GET"
      ) {
        return json([
          {
            id: GROUP_ID,
            name: "Weekend crew",
            created_by: OTHER,
            created_at: "2026-12-18T10:00:00Z",
          },
        ]);
      }
      throw new Error(`Unexpected request: ${String(input)}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      deleteMyTempoGroup({ groupId: GROUP_ID, actorId: ME }),
    ).rejects.toBeInstanceOf(MytempoForbiddenError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("reports a missing group instead of renaming or deleting it", async () => {
    const fetchMock = vi.fn(async () => json([]));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      renameMyTempoGroup({ groupId: GROUP_ID, actorId: ME, name: "New name" }),
    ).rejects.toMatchObject({ status: 404, code: "not_found" });
    await expect(
      deleteMyTempoGroup({ groupId: GROUP_ID, actorId: ME }),
    ).rejects.toBeInstanceOf(MytempoStoreError);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
