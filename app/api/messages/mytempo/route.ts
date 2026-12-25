import type { NextRequest } from "next/server";
import { isPublicId, normalizePublicId, publicDisplayName } from "@/lib/account/rules";
import { resolvePublicAccountByText } from "@/lib/account/supabase";
import {
  listDirectContacts,
  listDirectMessages,
  sendDirectMessage,
} from "@/lib/coach/supabase";
import { demoTodayKey } from "@/lib/demo/data";
import { jsonError } from "@/lib/http";
import {
  demoDirectMessages,
  demoMyTempoMessages,
  demoMyTempoOverview,
} from "@/lib/messages/demo";
import {
  directContactIdSchema,
  groupIdSchema,
  messageAfterSchema,
  mytempoActionSchema,
  toPublicIntervalsPeople,
} from "@/lib/messages/rules";
import {
  authorizeMessageRequest,
  messageErrorResponse,
  noStoreJson,
  readJsonBody,
  validationFailure,
} from "@/lib/messages/route-helpers";
import {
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
import type {
  ChatMember,
  DirectContact,
  MessagePerson,
  MessagesMe,
  MyTempoOverview,
} from "@/lib/messages/types";
import type { SessionPayload } from "@/lib/session";
import { toPublicAthlete } from "@/lib/intervals/sanitize";
import { intervalsGet } from "@/lib/intervals/server";

const NOT_CONFIGURED_MESSAGE =
  "Zone2 Group needs shared chat storage. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to this deployment, then run the chat database migration.";

/**
 * Resolve the signed-in member's Zone2 identity and display name. The signed
 * session cookie already carries the account profile, so chat polling needs
 * no account table read.
 */
async function resolveMe(session: SessionPayload): Promise<MessagesMe> {
  if (session.account) {
    return {
      id: session.account.publicId,
      name: publicDisplayName(session.account.displayName),
    };
  }
  if (!session.apiKey || !session.athleteId) {
    return { id: "account", name: "Athlete" };
  }
  try {
    const raw = await intervalsGet(
      `/athlete/${encodeURIComponent(session.athleteId)}`,
      session.apiKey,
    );
    const athlete = toPublicAthlete(raw);
    return {
      id: session.athleteId,
      name: athlete?.name ?? `Athlete ${session.athleteId}`,
    };
  } catch {
    return { id: session.athleteId, name: `Athlete ${session.athleteId}` };
  }
}

/**
 * Resolve people picked from search or typed as a public ID or public name.
 * Names only resolve for accounts that turned on name search.
 */
async function resolveAccountMembers(
  inputs: readonly { id: string; name?: string }[],
  me: MessagesMe,
): Promise<
  { ok: true; members: ChatMember[] } | { ok: false; message: string }
> {
  const members: ChatMember[] = [];
  const seen = new Set<string>();
  for (const input of inputs) {
    const text = (input.id || input.name || "").trim();
    const resolved = await resolvePublicAccountByText(text);
    if (!resolved.ok) {
      return {
        ok: false,
        message:
          resolved.reason === "ambiguous"
            ? "More than one public account uses this name. Use their public ID instead."
            : "No public Zone2 account matches that public ID or name. Check the ID, or ask them to turn on name search.",
      };
    }
    const { publicId, displayName } = resolved.account;
    if (publicId === me.id) {
      return { ok: false, message: "You are already in this group." };
    }
    if (seen.has(publicId)) continue;
    seen.add(publicId);
    members.push({ id: publicId, name: displayName });
  }
  return { ok: true, members };
}

/**
 * GET /api/messages/mytempo
 * Without `groupId` or `contact`: group overview, profile, people, and contacts.
 * With `groupId`: the latest messages in that group.
 * With `contact`: the latest direct messages with a coach or athlete.
 */
export async function GET(request: NextRequest) {
  const auth = await authorizeMessageRequest(request, {
    allowAccountOnly: true,
  });
  if (!auth.ok) return auth.response;

  const groupIdRaw = request.nextUrl.searchParams.get("groupId");
  const contactRaw = request.nextUrl.searchParams.get("contact");
  const afterRaw = request.nextUrl.searchParams.get("after");
  let after: string | undefined;
  if (afterRaw !== null) {
    const parsedAfter = messageAfterSchema.safeParse(afterRaw);
    if (!parsedAfter.success) return validationFailure(parsedAfter.error);
    after = parsedAfter.data;
  }

  if (auth.demo) {
    const today = auth.session.demoDate ?? demoTodayKey();
    if (groupIdRaw !== null) {
      const all = demoMyTempoMessages(groupIdRaw, today);
      if (!all) {
        return jsonError(404, "not_found", "This group was not found.");
      }
      const messages = after
        ? all.filter((message) => message.createdAt >= after)
        : all;
      return noStoreJson({ source: "mytempo", messages });
    }
    if (contactRaw !== null) {
      const messages = demoDirectMessages(contactRaw, today);
      if (!messages) {
        return jsonError(404, "not_found", "This contact was not found.");
      }
      return noStoreJson({ source: "mytempo", messages });
    }
    return noStoreJson(demoMyTempoOverview(today));
  }

  const { session } = auth;
  const configured = isMyTempoChatConfigured();

  if (contactRaw !== null) {
    const normalizedContact = normalizePublicId(contactRaw);
    if (!isPublicId(normalizedContact)) {
      return jsonError(400, "validation_error", "Choose a coach or athlete to message.");
    }
    if (!session.account) {
      return jsonError(
        403,
        "forbidden",
        "Sign in to your zone2 account to message coaches and athletes.",
      );
    }
    const parsedContact = directContactIdSchema.safeParse(normalizedContact);
    if (!parsedContact.success) return validationFailure(parsedContact.error);
    try {
      const messages = await listDirectMessages({
        accountId: session.account.id,
        contactPublicId: parsedContact.data,
      });
      return noStoreJson({ source: "mytempo", messages });
    } catch (error) {
      return messageErrorResponse(error);
    }
  }

  if (groupIdRaw !== null) {
    const parsedGroup = groupIdSchema.safeParse(groupIdRaw);
    if (!parsedGroup.success) return validationFailure(parsedGroup.error);
    if (!configured) {
      return jsonError(503, "mytempo_not_configured", NOT_CONFIGURED_MESSAGE);
    }
    try {
      const me = await resolveMe(session);
      const messages = await listMyTempoMessages(
        parsedGroup.data,
        me.id,
        after ? { after } : undefined,
      );
      return noStoreJson({ source: "mytempo", messages });
    } catch (error) {
      return messageErrorResponse(error);
    }
  }

  if (!configured) {
    const me: MessagesMe = session.account
      ? {
          id: session.account.publicId,
          name: publicDisplayName(session.account.displayName),
        }
      : { id: session.athleteId ?? "account", name: "Athlete" };
    const payload: MyTempoOverview = {
      source: "mytempo",
      configured: false,
      demo: false,
      me,
      groups: [],
      people: [],
      contacts: [],
    };
    return noStoreJson(payload);
  }

  try {
    const me = await resolveMe(session);
    // Every account has the default Zone2 Community group. A failure here
    // never blocks the rest of the inbox.
    await ensureCommunityGroup(me).catch(() => undefined);
    const groups = await listMyTempoGroups(me.id);
    let people: MessagePerson[] = [];
    // Legacy sessions without a zone2 account keep the intervals follow list.
    // Account sessions search Zone2 accounts through /people instead.
    if (!session.account && session.apiKey && session.athleteId) {
      const athletesRaw = await intervalsGet("/athletes", session.apiKey).catch(
        () => null,
      );
      people = toPublicIntervalsPeople(athletesRaw, me.id);
    }
    let contacts: DirectContact[] = [];
    if (session.account) {
      try {
        contacts = await listDirectContacts(session.account.id);
      } catch {
        // Coaching tables are optional for group chat, so a missing or broken
        // coaching store never blocks the group inbox.
        contacts = [];
      }
    }
    const payload: MyTempoOverview = {
      source: "mytempo",
      configured: true,
      demo: false,
      me,
      groups,
      people,
      contacts,
    };
    return noStoreJson(payload);
  } catch (error) {
    return messageErrorResponse(error);
  }
}

/**
 * POST /api/messages/mytempo
 * Actions: create_group, add_member, send, rename_group, delete_group.
 * All require membership checks; group settings require the creator.
 */
export async function POST(request: NextRequest) {
  const auth = await authorizeMessageRequest(request, {
    write: true,
    allowAccountOnly: true,
  });
  if (!auth.ok) return auth.response;

  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;
  const parsed = mytempoActionSchema.safeParse(parsedBody.body);
  if (!parsed.success) return validationFailure(parsed.error);

  if (!isMyTempoChatConfigured()) {
    return jsonError(503, "mytempo_not_configured", NOT_CONFIGURED_MESSAGE);
  }

  const { session } = auth;
  const action = parsed.data;

  try {
    const me = await resolveMe(session);

    if (action.action === "send_direct") {
      if (!session.account) {
        return jsonError(
          403,
          "forbidden",
          "Sign in to your zone2 account to message coaches and athletes.",
        );
      }
      if (action.to === me.id) {
        return jsonError(
          400,
          "validation_error",
          "Choose a coach or athlete to message.",
          { field: "to" },
        );
      }
      const message = await sendDirectMessage({
        sender: {
          accountId: session.account.id,
          publicId: me.id,
          name: me.name,
        },
        toPublicId: action.to,
        content: action.content,
      });
      return noStoreJson({ ok: true, message });
    }

    if (action.action === "create_group") {
      let members = action.members.map((member) => ({
        id: member.id,
        name: member.name,
      }));
      if (session.account) {
        const resolved = await resolveAccountMembers(action.members, me);
        if (!resolved.ok) {
          return jsonError(400, "validation_error", resolved.message, {
            field: "members",
          });
        }
        members = resolved.members;
      }
      const group = await createMyTempoGroup({
        name: action.name,
        creator: me,
        members,
      });
      return noStoreJson({ ok: true, group });
    }

    if (action.action === "add_member") {
      let member: ChatMember = action.member;
      if (session.account) {
        const resolved = await resolveAccountMembers([action.member], me);
        if (!resolved.ok) {
          return jsonError(400, "validation_error", resolved.message, {
            field: "member",
          });
        }
        member = resolved.members[0]!;
      }
      if (member.id === me.id) {
        return jsonError(
          400,
          "validation_error",
          "You are already in this group.",
          { field: "member" },
        );
      }
      const added = await addMyTempoMember({
        groupId: action.groupId,
        actorId: me.id,
        member,
      });
      return noStoreJson({ ok: true, member: added });
    }

    if (action.action === "rename_group") {
      const group = await renameMyTempoGroup({
        groupId: action.groupId,
        actorId: me.id,
        name: action.name,
      });
      return noStoreJson({ ok: true, group });
    }

    if (action.action === "delete_group") {
      await deleteMyTempoGroup({
        groupId: action.groupId,
        actorId: me.id,
      });
      return noStoreJson({ ok: true, deleted: true, groupId: action.groupId });
    }

    const message = await sendMyTempoMessage({
      groupId: action.groupId,
      sender: me,
      content: action.content,
    });
    return noStoreJson({ ok: true, message });
  } catch (error) {
    return messageErrorResponse(error);
  }
}
