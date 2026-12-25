import {
  COMMUNITY_GROUP_CREATOR,
  COMMUNITY_GROUP_ID,
  COMMUNITY_GROUP_NAME,
  cleanDisplayName,
  cleanMessageContent,
  groupIdSchema,
  groupNameSchema,
  messageAfterSchema,
} from "@/lib/messages/rules";
import type {
  ChatMember,
  ChatMessage,
  ChatSummary,
} from "@/lib/messages/types";

/**
 * Server-only storage adapter for Zone2 Group chats.
 *
 * Accounts live in the mytempo_accounts table; group chats reference account
 * public IDs or legacy athlete IDs. Training history still stays with the
 * providers. Group chats use a small Supabase Postgres schema through the
 * REST API. The service role key stays on the server and never reaches the
 * browser. Tables have RLS enabled with no public policies.
 */

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const REQUEST_TIMEOUT_MS = 10_000;

export class MytempoStoreError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "MytempoStoreError";
  }
}

export class MytempoForbiddenError extends Error {
  constructor(message = "You are not a member of this group.") {
    super(message);
    this.name = "MytempoForbiddenError";
  }
}

type StoreConfig = { url: string; key: string };

function storeConfig(): StoreConfig | null {
  const rawUrl = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!rawUrl || !key) return null;
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  return { url: rawUrl.replace(/\/+$/, ""), key };
}

export function isMyTempoChatConfigured(): boolean {
  return storeConfig() !== null;
}

type RestOptions = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  query?: Record<string, string | undefined>;
  body?: unknown;
  prefer?: string;
};

async function rest<T>(path: string, options: RestOptions = {}): Promise<T> {
  const config = storeConfig();
  if (!config) {
    throw new MytempoStoreError(
      503,
      "mytempo_not_configured",
      "Zone2 Group storage is not configured on this deployment.",
    );
  }

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined) params.set(key, value);
  }
  const query = params.toString();
  const url = `${config.url}/rest/v1/${path}${query ? `?${query}` : ""}`;
  const headers: Record<string, string> = {
    apikey: config.key,
    Authorization: `Bearer ${config.key}`,
    Accept: "application/json",
  };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (options.prefer) headers.Prefer = options.prefer;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? "GET",
      headers,
      body:
        options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store",
      signal: controller.signal,
    });
  } catch {
    throw new MytempoStoreError(
      502,
      "storage_unreachable",
      "Zone2 Group storage could not be reached. Try again.",
    );
  } finally {
    clearTimeout(timer);
  }

  const text = await response.text().catch(() => "");
  if (!response.ok) {
    if (
      response.status === 404 ||
      /PGRST205|42P01|does not exist/i.test(text)
    ) {
      throw new MytempoStoreError(
        503,
        "mytempo_not_ready",
        "Zone2 Group storage is not ready. Run the chat database migration, then try again.",
      );
    }
    if (response.status === 401 || response.status === 403) {
      throw new MytempoStoreError(
        503,
        "mytempo_not_ready",
        "Zone2 Group storage rejected the server key. Check the database settings.",
      );
    }
    if (response.status === 409) {
      throw new MytempoStoreError(
        409,
        "conflict",
        "That change conflicted with another update. Try again.",
      );
    }
    throw new MytempoStoreError(
      502,
      "storage_error",
      "Zone2 Group storage returned an error. Try again.",
    );
  }

  if (!text) return null as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new MytempoStoreError(
      502,
      "storage_error",
      "Zone2 Group storage returned an unreadable answer. Try again.",
    );
  }
}

type GroupRow = {
  id?: unknown;
  name?: unknown;
  created_by?: unknown;
  created_at?: unknown;
};

type MemberRow = {
  group_id?: unknown;
  athlete_id?: unknown;
  athlete_name?: unknown;
  joined_at?: unknown;
};

type MessageRow = {
  id?: unknown;
  group_id?: unknown;
  sender_id?: unknown;
  sender_name?: unknown;
  body?: unknown;
  created_at?: unknown;
};

const MESSAGE_COLUMNS =
  "id,group_id,sender_id,sender_name,body,created_at";

function asString(value: unknown, maxLength: number): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function asTimestamp(value: unknown): string | null {
  const text = asString(value, 40);
  return text.length > 0 ? text : null;
}

function toMember(row: MemberRow): ChatMember | null {
  const id = asString(row.athlete_id, 80);
  if (!id) return null;
  return {
    id,
    name: cleanDisplayName(row.athlete_name, `Athlete ${id}`),
  };
}

function toMessage(row: MessageRow, meId: string): ChatMessage | null {
  const id = asString(row.id, 80);
  const content = cleanMessageContent(row.body);
  if (!id || !content) return null;
  const senderId = asString(row.sender_id, 80);
  return {
    id,
    senderId,
    senderName: cleanDisplayName(row.sender_name, "Athlete"),
    content,
    createdAt: asTimestamp(row.created_at) ?? "",
    mine: senderId !== "" && senderId === meId,
    type: "TEXT",
  };
}

function toSummary(
  group: GroupRow,
  members: readonly MemberRow[],
  latest: MessageRow | undefined,
): ChatSummary | null {
  const id = asString(group.id, 80);
  if (!UUID_PATTERN.test(id)) return null;
  const groupMembers = members
    .filter((member) => asString(member.group_id, 80) === id)
    .map(toMember)
    .filter((member): member is ChatMember => member !== null);
  const lastBody = latest ? cleanMessageContent(latest.body) : "";
  return {
    id,
    kind: "group",
    name: cleanDisplayName(group.name, "Group chat"),
    preview: lastBody
      ? lastBody.replace(/\s+/g, " ").slice(0, 160)
      : null,
    lastSenderName: latest
      ? cleanDisplayName(latest.sender_name, "Athlete")
      : null,
    updatedAt:
      asTimestamp(latest?.created_at) ?? asTimestamp(group.created_at),
    unreadCount: 0,
    otherAthleteId: null,
    members: groupMembers,
    createdBy: asString(group.created_by, 80) || null,
  };
}

async function isMember(groupId: string, athleteId: string): Promise<boolean> {
  const rows = await rest<MemberRow[]>("mytempo_chat_members", {
    query: {
      select: "athlete_id",
      group_id: `eq.${groupId}`,
      athlete_id: `eq.${athleteId}`,
      limit: "1",
    },
  });
  return Array.isArray(rows) && rows.length > 0;
}

async function requireMember(groupId: string, athleteId: string): Promise<void> {
  if (!(await isMember(groupId, athleteId))) {
    throw new MytempoForbiddenError();
  }
}

/** True for the default Zone2 Community group every account belongs to. */
export function isCommunityGroupId(groupId: string): boolean {
  return groupId === COMMUNITY_GROUP_ID;
}

/**
 * Make sure the default Zone2 Community group exists and the member is in it.
 * One membership read on the normal path; the group and membership rows are
 * created only when they are missing. Safe when two accounts load at once
 * because both writes are idempotent upserts on the primary key.
 */
export async function ensureCommunityGroup(member: {
  id: string;
  name: string;
}): Promise<void> {
  const athleteId = member.id.trim().slice(0, 40);
  if (!athleteId) return;
  const existing = await rest<MemberRow[]>("mytempo_chat_members", {
    query: {
      select: "athlete_id",
      group_id: `eq.${COMMUNITY_GROUP_ID}`,
      athlete_id: `eq.${athleteId}`,
      limit: "1",
    },
  });
  if (Array.isArray(existing) && existing.length > 0) return;
  await rest<null>("mytempo_chat_groups", {
    method: "POST",
    query: { on_conflict: "id" },
    prefer: "resolution=merge-duplicates,return=minimal",
    body: {
      id: COMMUNITY_GROUP_ID,
      name: COMMUNITY_GROUP_NAME,
      created_by: COMMUNITY_GROUP_CREATOR,
    },
  });
  await rest<null>("mytempo_chat_members", {
    method: "POST",
    query: { on_conflict: "group_id,athlete_id" },
    prefer: "resolution=merge-duplicates,return=minimal",
    body: {
      group_id: COMMUNITY_GROUP_ID,
      athlete_id: athleteId,
      athlete_name: cleanDisplayName(member.name, `Athlete ${athleteId}`),
    },
  });
}

/** Groups the athlete belongs to, newest activity first. */
export async function listMyTempoGroups(
  athleteId: string,
): Promise<ChatSummary[]> {
  const memberships = await rest<MemberRow[]>("mytempo_chat_members", {
    query: { select: "group_id", athlete_id: `eq.${athleteId}` },
  });
  const groupIds = Array.from(
    new Set(
      (Array.isArray(memberships) ? memberships : [])
        .map((row) => asString(row.group_id, 80))
        .filter((id) => UUID_PATTERN.test(id)),
    ),
  ).slice(0, 200);
  if (groupIds.length === 0) return [];
  const inList = `in.(${groupIds.join(",")})`;

  const [groups, members, latestRows] = await Promise.all([
    rest<GroupRow[]>("mytempo_chat_groups", {
      query: {
        select: "id,name,created_by,created_at",
        id: inList,
        order: "created_at.desc",
      },
    }),
    rest<MemberRow[]>("mytempo_chat_members", {
      query: {
        select: "group_id,athlete_id,athlete_name,joined_at",
        group_id: inList,
        order: "joined_at.asc",
        limit: "800",
      },
    }),
    // One latest message per group instead of up to 400 rows of history.
    Promise.all(
      groupIds.map(async (groupId) => {
        const rows = await rest<MessageRow[]>("mytempo_chat_messages", {
          query: {
            select: MESSAGE_COLUMNS,
            group_id: `eq.${groupId}`,
            order: "created_at.desc",
            limit: "1",
          },
        });
        return Array.isArray(rows) ? rows[0] : undefined;
      }),
    ),
  ]);

  const memberRows = Array.isArray(members) ? members : [];
  const latestByGroup = new Map<string, MessageRow>();
  for (const row of latestRows) {
    if (!row) continue;
    const groupId = asString(row.group_id, 80);
    if (!groupId) continue;
    latestByGroup.set(groupId, row);
  }

  return (Array.isArray(groups) ? groups : [])
    .map((group) =>
      toSummary(
        group,
        memberRows,
        latestByGroup.get(asString(group.id, 80)),
      ),
    )
    .filter((chat): chat is ChatSummary => chat !== null)
    .sort((a, b) => {
      // The default community group stays at the top of the list.
      const pinned =
        Number(b.id === COMMUNITY_GROUP_ID) -
        Number(a.id === COMMUNITY_GROUP_ID);
      if (pinned !== 0) return pinned;
      return (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "");
    });
}

/**
 * Latest 100 messages in one group, oldest first. With `after`, only messages
 * at or after that timestamp are loaded, so a poll with no new messages reads
 * the newest row only. The lower bound keeps ties (same timestamp) from being
 * skipped, and the client removes duplicates by id.
 */
export async function listMyTempoMessages(
  groupIdRaw: string,
  athleteId: string,
  options: { after?: string } = {},
): Promise<ChatMessage[]> {
  const groupId = groupIdSchema.parse(groupIdRaw);
  const query: Record<string, string> = {
    select: MESSAGE_COLUMNS,
    group_id: `eq.${groupId}`,
    order: "created_at.desc",
    limit: "100",
  };
  if (options.after !== undefined) {
    const after = messageAfterSchema.safeParse(options.after);
    if (!after.success) {
      throw new MytempoStoreError(
        400,
        "validation_error",
        "Refresh the group and try again.",
      );
    }
    query.created_at = `gte.${after.data}`;
  }
  await requireMember(groupId, athleteId);
  const rows = await rest<MessageRow[]>("mytempo_chat_messages", { query });
  return (Array.isArray(rows) ? rows : [])
    .map((row) => toMessage(row, athleteId))
    .filter((message): message is ChatMessage => message !== null)
    .reverse();
}

export async function createMyTempoGroup(input: {
  name: string;
  creator: { id: string; name: string };
  members: readonly { id: string; name: string }[];
}): Promise<ChatSummary> {
  const inserted = await rest<GroupRow[]>("mytempo_chat_groups", {
    method: "POST",
    prefer: "return=representation",
    body: { name: input.name, created_by: input.creator.id },
  });
  const group = Array.isArray(inserted) ? inserted[0] : null;
  const groupId = group ? asString(group.id, 80) : "";
  if (!group || !UUID_PATTERN.test(groupId)) {
    throw new MytempoStoreError(
      502,
      "storage_error",
      "Zone2 Group storage did not create the group. Try again.",
    );
  }

  const unique = new Map<string, ChatMember>();
  unique.set(input.creator.id, {
    id: input.creator.id,
    name: cleanDisplayName(input.creator.name, `Athlete ${input.creator.id}`),
  });
  for (const member of input.members) {
    if (!unique.has(member.id)) {
      unique.set(member.id, {
        id: member.id,
        name: cleanDisplayName(member.name, `Athlete ${member.id}`),
      });
    }
  }
  const memberRows = Array.from(unique.values()).slice(0, 41);
  await rest<null>("mytempo_chat_members", {
    method: "POST",
    prefer: "return=minimal",
    body: memberRows.map((member) => ({
      group_id: groupId,
      athlete_id: member.id,
      athlete_name: member.name,
    })),
  });

  const summary = toSummary(group, [], undefined);
  if (!summary) {
    throw new MytempoStoreError(
      502,
      "storage_error",
      "Zone2 Group storage returned an unexpected group. Try again.",
    );
  }
  return { ...summary, members: memberRows };
}

/**
 * Load a group and verify the caller created it. Group settings (rename and
 * delete) belong to the creator only.
 */
async function requireGroupCreator(
  groupId: string,
  actorId: string,
): Promise<GroupRow> {
  const rows = await rest<GroupRow[]>("mytempo_chat_groups", {
    query: {
      select: "id,name,created_by,created_at",
      id: `eq.${groupId}`,
      limit: "1",
    },
  });
  const group = Array.isArray(rows) ? rows[0] : undefined;
  if (!group) {
    throw new MytempoStoreError(
      404,
      "not_found",
      "This group was not found. It may have been deleted.",
    );
  }
  if (asString(group.created_by, 80) !== actorId) {
    throw new MytempoForbiddenError(
      "Only the group creator can change this group.",
    );
  }
  return group;
}

/** Rename a group. Only the group creator can rename it. */
export async function renameMyTempoGroup(input: {
  groupId: string;
  actorId: string;
  name: string;
}): Promise<ChatSummary> {
  const groupId = groupIdSchema.parse(input.groupId);
  if (isCommunityGroupId(groupId)) {
    throw new MytempoForbiddenError(
      "The Zone2 Community group cannot be renamed.",
    );
  }
  const name = groupNameSchema.parse(input.name);
  const existing = await requireGroupCreator(groupId, input.actorId);
  const updated = await rest<GroupRow[]>("mytempo_chat_groups", {
    method: "PATCH",
    query: { id: `eq.${groupId}`, select: "id,name,created_by,created_at" },
    prefer: "return=representation",
    body: { name },
  });
  const group = Array.isArray(updated) && updated[0] ? updated[0] : existing;
  const [members, latest] = await Promise.all([
    rest<MemberRow[]>("mytempo_chat_members", {
      query: {
        select: "group_id,athlete_id,athlete_name,joined_at",
        group_id: `eq.${groupId}`,
        order: "joined_at.asc",
        limit: "800",
      },
    }),
    rest<MessageRow[]>("mytempo_chat_messages", {
      query: {
        select: "id,group_id,sender_id,sender_name,body,created_at",
        group_id: `eq.${groupId}`,
        order: "created_at.desc",
        limit: "1",
      },
    }),
  ]);
  const summary = toSummary(
    { ...group, id: groupId, name },
    Array.isArray(members) ? members : [],
    Array.isArray(latest) ? latest[0] : undefined,
  );
  if (!summary) {
    throw new MytempoStoreError(
      502,
      "storage_error",
      "Zone2 Group storage returned an unexpected group. Try again.",
    );
  }
  return summary;
}

/**
 * Delete a group and its messages and members. Only the group creator can
 * delete it. Members and messages are removed explicitly so deletion does
 * not depend on database cascade settings.
 */
export async function deleteMyTempoGroup(input: {
  groupId: string;
  actorId: string;
}): Promise<void> {
  const groupId = groupIdSchema.parse(input.groupId);
  if (isCommunityGroupId(groupId)) {
    throw new MytempoForbiddenError(
      "The Zone2 Community group cannot be deleted.",
    );
  }
  await requireGroupCreator(groupId, input.actorId);
  await rest<null>("mytempo_chat_messages", {
    method: "DELETE",
    query: { group_id: `eq.${groupId}` },
    prefer: "return=minimal",
  });
  await rest<null>("mytempo_chat_members", {
    method: "DELETE",
    query: { group_id: `eq.${groupId}` },
    prefer: "return=minimal",
  });
  await rest<null>("mytempo_chat_groups", {
    method: "DELETE",
    query: { id: `eq.${groupId}` },
    prefer: "return=minimal",
  });
}

export async function addMyTempoMember(input: {
  groupId: string;
  actorId: string;
  member: { id: string; name: string };
}): Promise<ChatMember> {
  const groupId = groupIdSchema.parse(input.groupId);
  await requireMember(groupId, input.actorId);
  const member: ChatMember = {
    id: input.member.id,
    name: cleanDisplayName(input.member.name, `Athlete ${input.member.id}`),
  };
  await rest<null>("mytempo_chat_members", {
    method: "POST",
    query: { on_conflict: "group_id,athlete_id" },
    prefer: "resolution=merge-duplicates,return=minimal",
    body: {
      group_id: groupId,
      athlete_id: member.id,
      athlete_name: member.name,
    },
  });
  return member;
}

export async function sendMyTempoMessage(input: {
  groupId: string;
  sender: { id: string; name: string };
  content: string;
}): Promise<ChatMessage> {
  const groupId = groupIdSchema.parse(input.groupId);
  await requireMember(groupId, input.sender.id);
  const content = cleanMessageContent(input.content);
  const inserted = await rest<MessageRow[]>("mytempo_chat_messages", {
    method: "POST",
    prefer: "return=representation",
    body: {
      group_id: groupId,
      sender_id: input.sender.id,
      sender_name: cleanDisplayName(
        input.sender.name,
        `Athlete ${input.sender.id}`,
      ),
      body: content,
    },
  });
  const row = Array.isArray(inserted) ? inserted[0] : null;
  const message = row ? toMessage(row, input.sender.id) : null;
  if (!message) {
    throw new MytempoStoreError(
      502,
      "storage_error",
      "Zone2 Group storage did not save the message. Try again.",
    );
  }
  return message;
}


/**
 * Remove an account's Zone2 Group footprint when the account is deleted:
 * groups it created, its memberships, and the messages it sent.
 */
export async function deleteMyTempoAccountData(athleteId: string): Promise<void> {
  const id = athleteId.trim().slice(0, 40);
  if (!id) return;
  // Messages first (they do not cascade from members), then memberships, then
  // groups the person created (members and remaining messages cascade).
  await rest<null>("mytempo_chat_messages", {
    method: "DELETE",
    query: { sender_id: `eq.${id}` },
    prefer: "return=minimal",
  });
  await rest<null>("mytempo_chat_members", {
    method: "DELETE",
    query: { athlete_id: `eq.${id}` },
    prefer: "return=minimal",
  });
  await rest<null>("mytempo_chat_groups", {
    method: "DELETE",
    query: { created_by: `eq.${id}` },
    prefer: "return=minimal",
  });
}
