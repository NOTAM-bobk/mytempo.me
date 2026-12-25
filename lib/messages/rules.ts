import { z } from "zod";
import { isPublicId, normalizePublicId } from "@/lib/account/rules";
import type {
  ChatKind,
  ChatMember,
  ChatMessage,
  ChatSummary,
} from "@/lib/messages/types";

export const MESSAGE_MAX_CHARS = 2000;
export const GROUP_NAME_MAX_CHARS = 60;

/** The default group every account joins when it opens Zone2 Group. */
export const COMMUNITY_GROUP_NAME = "Zone2 Community";
export const COMMUNITY_GROUP_ID = "3f6d1c2a-5b7e-4a90-8c21-9d4e6f7a8b90";
/** System creator, so no member owns the group or can rename or delete it. */
export const COMMUNITY_GROUP_CREATOR = "zone2";

export const GROUP_MEMBER_LIMIT = 40;
export const PEOPLE_LIMIT = 100;

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function asId(value: unknown): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed.slice(0, 80) : null;
  }
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

/** Plain display text: no control characters, no repeated whitespace. */
export function cleanDisplayName(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const cleaned = value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length > 0 ? cleaned.slice(0, 80) : fallback;
}

/** Keep line breaks but remove other control characters and trim the ends. */
export function cleanMessageContent(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .trim()
    .slice(0, MESSAGE_MAX_CHARS);
}

function asTimestamp(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 40) return null;
  return trimmed;
}

function asUnread(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(9_999, Math.trunc(value)));
}

function asPreview(value: unknown): {
  preview: string | null;
  lastSenderName: string | null;
} {
  if (typeof value === "string") {
    const content = cleanMessageContent(value);
    return {
      preview: content ? content.replace(/\s+/g, " ").slice(0, 160) : null,
      lastSenderName: null,
    };
  }
  if (!isRecord(value)) return { preview: null, lastSenderName: null };
  const content = cleanMessageContent(value.content);
  return {
    preview: content ? content.replace(/\s+/g, " ").slice(0, 160) : null,
    lastSenderName:
      typeof value.name === "string"
        ? cleanDisplayName(value.name, "Athlete")
        : typeof value.sender_name === "string"
          ? cleanDisplayName(value.sender_name, "Athlete")
          : null,
  };
}

const SIGNAL_TYPES = new Set([
  "TEXT",
  "FOLLOW_REQ",
  "COACH_REQ",
  "COACH_ME_REQ",
  "ACTIVITY",
  "NOTE",
  "JOIN_REQ",
  "ACCEPT_COACHING_GROUP",
]);

function cleanMembers(raw: unknown): ChatMember[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const members: ChatMember[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const id = asId(item.athlete_id ?? item.id);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    members.push({
      id,
      name:
        cleanDisplayName(item.name, "") ||
        cleanDisplayName(
          [item.firstname, item.lastname].filter(Boolean).join(" "),
          "Athlete",
        ),
    });
    if (members.length >= 100) break;
  }
  return members;
}

/**
 * Rebuild an intervals.icu chat from an explicit allowlist. Emails, profile
 * URLs, and any fields added upstream are dropped.
 */
export function toPublicIntervalsChat(
  raw: unknown,
  meId: string,
): ChatSummary | null {
  if (!isRecord(raw)) return null;
  const id = asId(raw.id);
  if (!id) return null;

  const rawType =
    typeof raw.type === "string" ? raw.type.trim().toUpperCase() : "";
  const kind: ChatKind =
    rawType === "GROUP"
      ? "group"
      : rawType === "ACTIVITY"
        ? "activity"
        : "private";
  const members = cleanMembers(raw.members);
  const memberNames = members
    .filter((member) => member.id !== meId)
    .map((member) => member.name)
    .filter(Boolean);
  const fallbackName =
    kind === "group"
      ? memberNames.length > 0
        ? memberNames.slice(0, 3).join(", ")
        : "Group chat"
      : kind === "activity"
        ? "Activity chat"
        : "Private chat";
  const name =
    cleanDisplayName(raw.name, "") ||
    (kind === "group" ? fallbackName : (memberNames[0] ?? fallbackName));
  const last = asPreview(raw.last_message);

  return {
    id,
    kind,
    name,
    preview: last.preview,
    lastSenderName: last.lastSenderName,
    updatedAt: asTimestamp(raw.updated) ?? asTimestamp(raw.created),
    unreadCount: asUnread(raw.new_message_count ?? raw.unread_count),
    otherAthleteId: asId(raw.other_athlete_id),
    members,
    createdBy: asId(raw.created_by_id),
  };
}

/** Returns null when the provider payload is not a list of chats. */
export function toPublicIntervalsChats(
  raw: unknown,
  meId: string,
): ChatSummary[] | null {
  if (!Array.isArray(raw)) return null;
  const chats: ChatSummary[] = [];
  for (const item of raw) {
    const chat = toPublicIntervalsChat(item, meId);
    if (chat) chats.push(chat);
  }
  return chats.sort((a, b) =>
    (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""),
  );
}

/**
 * Rebuild intervals.icu messages from an allowlist. Deleted messages and
 * empty system signals without text are skipped.
 */
export function toPublicIntervalsMessages(
  raw: unknown,
  meId: string,
  chatId: string,
): ChatMessage[] | null {
  if (!Array.isArray(raw)) return null;
  const messages: ChatMessage[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    if (item.deleted) continue;
    const id = asId(item.id);
    const content = cleanMessageContent(item.content);
    if (!id || !content) continue;
    const senderId = asId(item.athlete_id) ?? "";
    const typeRaw =
      typeof item.type === "string" ? item.type.trim().toUpperCase() : "TEXT";
    messages.push({
      id: `${chatId}:${id}`,
      senderId,
      senderName: cleanDisplayName(
        item.name ?? item.athlete_name,
        "Athlete",
      ),
      content,
      createdAt: asTimestamp(item.created) ?? "",
      mine: senderId !== "" && senderId === meId,
      type: SIGNAL_TYPES.has(typeRaw) ? typeRaw : "TEXT",
    });
  }
  return messages;
}

/**
 * Public people list from intervals.icu `/athletes` (athletes the caller
 * follows or coaches). Emails and other private fields are never copied.
 */
export function toPublicIntervalsPeople(
  raw: unknown,
  selfId: string,
): Array<{ id: string; name: string; detail: string | null }> {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const people: Array<{ id: string; name: string; detail: string | null }> = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const id = asId(item.id);
    if (!id || id === selfId || seen.has(id)) continue;
    const combined = [item.firstname, item.lastname]
      .filter((part): part is string => typeof part === "string" && part.trim().length > 0)
      .join(" ");
    const name =
      cleanDisplayName(item.name, "") ||
      cleanDisplayName(combined, "") ||
      `Athlete ${id}`;
    const location = [item.city, item.state, item.country]
      .filter(
        (part): part is string =>
          typeof part === "string" && part.trim().length > 0,
      )
      .map((part) => part.trim().slice(0, 40))
      .join(", ");
    seen.add(id);
    people.push({ id, name, detail: location || null });
    if (people.length >= PEOPLE_LIMIT) break;
  }
  return people.sort((a, b) => a.name.localeCompare(b.name));
}

export function toPublicIntervalsSendResult(
  raw: unknown,
  meId: string,
): { message: ChatMessage | null; chat: ChatSummary | null } {
  if (!isRecord(raw)) return { message: null, chat: null };
  const newChat = toPublicIntervalsChat(raw.new_chat, meId);
  const chatId = newChat?.id ?? "new";
  const rawMessage = isRecord(raw.message) ? raw.message : raw;
  const messages = toPublicIntervalsMessages(
    rawMessage.id !== undefined ||
      rawMessage.content !== undefined ||
      rawMessage.athlete_id !== undefined
      ? [rawMessage]
      : [],
    meId,
    chatId,
  );
  return { message: messages?.[0] ?? null, chat: newChat };
}

/* ------------------------------------------------------------------ */
/* Request validation                                                  */
/* ------------------------------------------------------------------ */

export const athleteRefSchema = z
  .string()
  .trim()
  .regex(
    /^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/,
    "Enter a valid athlete ID, like i12345.",
  );

export const messageContentSchema = z
  .string()
  .transform(cleanMessageContent)
  .pipe(
    z
      .string()
      .min(1, "Write a message first.")
      .max(
        MESSAGE_MAX_CHARS,
        `Keep messages to ${MESSAGE_MAX_CHARS.toLocaleString("en-US")} characters or fewer.`,
      ),
  );

export const chatIdSchema = z
  .string()
  .regex(/^[1-9]\d{0,15}$/, "Choose a chat to open.");

export const messageIdSchema = z
  .string()
  .regex(/^[1-9]\d{0,18}$/, "Choose a message.");

export const groupIdSchema = z
  .string()
  .regex(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    "Choose a group.",
  );

/**
 * ISO timestamp sent while polling a thread: return messages at or after the
 * newest one already on screen instead of the whole history again.
 */
export const messageAfterSchema = z
  .string()
  .max(40)
  .regex(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/,
    "Refresh the group and try again.",
  );

export const groupNameSchema = z
  .string()
  .transform((value) => value.replace(/\s+/g, " ").trim())
  .pipe(
    z
      .string()
      .min(2, "Give the group a name with at least 2 characters.")
      .max(
        GROUP_NAME_MAX_CHARS,
        `Keep the group name to ${GROUP_NAME_MAX_CHARS} characters or fewer.`,
      ),
  );

export const memberSchema = z.object({
  id: athleteRefSchema,
  name: z
    .string()
    .trim()
    .max(80, "Keep the name to 80 characters or fewer.")
    .optional()
    .default(""),
});

/** Zone2 Group members can be typed as a public ID or a public name. */
export const mytempoMemberRefSchema = z
  .string()
  .transform((value) =>
    value
      .replace(/[\u0000-\u001f\u007f]/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
  )
  .pipe(
    z
      .string()
      .min(1, "Enter a public ID or a public name.")
      .max(80, "Keep the public ID or name to 80 characters or fewer."),
  );

export const mytempoMemberSchema = z.object({
  id: mytempoMemberRefSchema,
  name: z
    .string()
    .trim()
    .max(80, "Keep the name to 80 characters or fewer.")
    .optional()
    .default(""),
});

export const intervalsSendSchema = z.object({
  content: messageContentSchema,
});

export const intervalsNewChatSchema = z.object({
  toAthleteId: athleteRefSchema,
  content: messageContentSchema,
});

export const intervalsSeenSchema = z.object({
  messageId: messageIdSchema,
});

export const mytempoCreateGroupSchema = z.object({
  action: z.literal("create_group"),
  name: groupNameSchema,
  members: z
    .array(mytempoMemberSchema)
    .max(GROUP_MEMBER_LIMIT)
    .optional()
    .default([]),
});

export const mytempoAddMemberSchema = z.object({
  action: z.literal("add_member"),
  groupId: groupIdSchema,
  member: mytempoMemberSchema,
});

export const mytempoSendSchema = z.object({
  action: z.literal("send"),
  groupId: groupIdSchema,
  content: messageContentSchema,
});

/** Direct chat partner: a coach or athlete Zone2 public ID. */
export const directContactIdSchema = z
  .string()
  .transform(normalizePublicId)
  .pipe(z.string().refine(isPublicId, "Choose a coach or athlete to message."));

export const mytempoSendDirectSchema = z.object({
  action: z.literal("send_direct"),
  to: directContactIdSchema,
  content: messageContentSchema,
});

export const mytempoRenameGroupSchema = z.object({
  action: z.literal("rename_group"),
  groupId: groupIdSchema,
  name: groupNameSchema,
});

export const mytempoDeleteGroupSchema = z.object({
  action: z.literal("delete_group"),
  groupId: groupIdSchema,
});

export const mytempoActionSchema = z.discriminatedUnion("action", [
  mytempoCreateGroupSchema,
  mytempoAddMemberSchema,
  mytempoSendSchema,
  mytempoSendDirectSchema,
  mytempoRenameGroupSchema,
  mytempoDeleteGroupSchema,
]);
