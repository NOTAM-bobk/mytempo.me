import type { NextRequest } from "next/server";
import { demoTodayKey } from "@/lib/demo/data";
import { jsonError } from "@/lib/http";
import {
  demoMyTempoMessages,
  demoMyTempoOverview,
} from "@/lib/messages/demo";
import {
  groupIdSchema,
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
  isMyTempoChatConfigured,
  listMyTempoGroups,
  listMyTempoMessages,
  sendMyTempoMessage,
} from "@/lib/messages/supabase";
import type { MessagesMe, MyTempoOverview } from "@/lib/messages/types";
import { toPublicAthlete } from "@/lib/intervals/sanitize";
import { intervalsGet } from "@/lib/intervals/server";

const NOT_CONFIGURED_MESSAGE =
  "Mytempo Group needs shared chat storage. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to this deployment, then run the chat database migration.";

/**
 * GET /api/messages/mytempo
 * Without `groupId`: group overview, profile, and people suggestions.
 * With `groupId`: the latest messages in that group.
 */
export async function GET(request: NextRequest) {
  const auth = await authorizeMessageRequest(request);
  if (!auth.ok) return auth.response;

  const groupIdRaw = request.nextUrl.searchParams.get("groupId");

  if (auth.demo) {
    const today = auth.session.demoDate ?? demoTodayKey();
    if (groupIdRaw !== null) {
      const messages = demoMyTempoMessages(groupIdRaw, today);
      if (!messages) {
        return jsonError(404, "not_found", "This group was not found.");
      }
      return noStoreJson({ source: "mytempo", messages });
    }
    return noStoreJson(demoMyTempoOverview(today));
  }

  const { session } = auth;
  const configured = isMyTempoChatConfigured();

  if (groupIdRaw !== null) {
    const parsedGroup = groupIdSchema.safeParse(groupIdRaw);
    if (!parsedGroup.success) return validationFailure(parsedGroup.error);
    if (!configured) {
      return jsonError(503, "mytempo_not_configured", NOT_CONFIGURED_MESSAGE);
    }
    try {
      const messages = await listMyTempoMessages(
        parsedGroup.data,
        session.athleteId,
      );
      return noStoreJson({ source: "mytempo", messages });
    } catch (error) {
      return messageErrorResponse(error);
    }
  }

  if (!configured) {
    const payload: MyTempoOverview = {
      source: "mytempo",
      configured: false,
      demo: false,
      me: { id: session.athleteId, name: "Athlete" },
      groups: [],
      people: [],
    };
    return noStoreJson(payload);
  }

  try {
    const [profileRaw, groups, athletesRaw] = await Promise.all([
      intervalsGet(
        `/athlete/${encodeURIComponent(session.athleteId)}`,
        session.apiKey,
      ).catch(() => null),
      listMyTempoGroups(session.athleteId),
      intervalsGet("/athletes", session.apiKey).catch(() => null),
    ]);
    const athlete = profileRaw ? toPublicAthlete(profileRaw) : null;
    const me: MessagesMe = {
      id: session.athleteId,
      name: athlete?.name ?? `Athlete ${session.athleteId}`,
    };
    const payload: MyTempoOverview = {
      source: "mytempo",
      configured: true,
      demo: false,
      me,
      groups,
      people: toPublicIntervalsPeople(athletesRaw, session.athleteId),
    };
    return noStoreJson(payload);
  } catch (error) {
    return messageErrorResponse(error);
  }
}

/** Resolve the signed-in athlete's display name for new messages. */
async function resolveMe(
  session: { apiKey: string; athleteId: string },
): Promise<MessagesMe> {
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
 * POST /api/messages/mytempo
 * Actions: create_group, add_member, send. All require membership checks.
 */
export async function POST(request: NextRequest) {
  const auth = await authorizeMessageRequest(request, { write: true });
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
    if (action.action === "create_group") {
      const me = await resolveMe(session);
      const group = await createMyTempoGroup({
        name: action.name,
        creator: me,
        members: action.members,
      });
      return noStoreJson({ ok: true, group });
    }

    if (action.action === "add_member") {
      if (action.member.id === session.athleteId) {
        return jsonError(
          400,
          "validation_error",
          "You are already in this group.",
          { field: "member" },
        );
      }
      const member = await addMyTempoMember({
        groupId: action.groupId,
        actorId: session.athleteId,
        member: action.member,
      });
      return noStoreJson({ ok: true, member });
    }

    const me = await resolveMe(session);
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
