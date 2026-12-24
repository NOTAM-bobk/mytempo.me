import { NextResponse, type NextRequest } from "next/server";
import { isValidActivityId } from "@/lib/activity-id";
import type {
  ActivityCoachNote,
  ActivityNoteResponse,
} from "@/lib/activity-notes";
import { activityNotePutSchema } from "@/lib/activity-notes";
import {
  accountErrorResponse,
  noStoreJson,
  rateLimitResponse,
  readJsonBody,
} from "@/lib/account/route-helpers";
import { coachErrorResponse } from "@/lib/coach/route-helpers";
import {
  CoachStoreError,
  isCoachStoreConfigured,
  listCoachNotesForAthlete,
  markCoachActivityNotesRead,
} from "@/lib/coach/supabase";
import {
  AccountStoreError,
  getActivityNote,
  isAccountStoreConfigured,
  saveActivityNote,
} from "@/lib/account/supabase";
import { jsonError } from "@/lib/http";
import { accountSyncLimiter } from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import { readSessionFromCookies } from "@/lib/session-server";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const NO_ACCOUNT_MESSAGE =
  "Notes need a zone2 account. Sign in to your account to keep notes.";

/**
 * GET /api/activities/[id]/notes
 * The signed-in athlete's note and visibility for one activity.
 */
export async function GET(_request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  if (!isValidActivityId(id)) {
    return jsonError(404, "not_found", "This activity was not found.");
  }

  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(
      401,
      "reauth_required",
      "Connect your account to read activity notes.",
    );
  }

  const empty = (message?: string): NextResponse =>
    noStoreJson({
      ok: true,
      available: false,
      note: null,
      coachNotes: [],
      ...(message ? { message } : {}),
    } satisfies ActivityNoteResponse);

  if (session.demo || !session.account) return empty(NO_ACCOUNT_MESSAGE);
  if (!isAccountStoreConfigured()) return empty(NO_ACCOUNT_MESSAGE);

  try {
    const note = await getActivityNote(session.account.id, id);
    // Coach notes are optional: a missing table never blocks the athlete's
    // own note, so a failure here returns an empty list.
    let coachNotes: ActivityCoachNote[] = [];
    if (isCoachStoreConfigured()) {
      try {
        coachNotes = await listCoachNotesForAthlete({
          athleteAccountId: session.account.id,
          activityId: id,
        });
      } catch {
        coachNotes = [];
      }
    }
    return noStoreJson({
      ok: true,
      available: true,
      note: note && note.note.length > 0 ? note : null,
      coachNotes,
    } satisfies ActivityNoteResponse);
  } catch (error) {
    if (
      error instanceof AccountStoreError &&
      (error.code === "account_store_not_configured" ||
        error.code === "account_store_not_ready")
    ) {
      return empty(NO_ACCOUNT_MESSAGE);
    }
    return accountErrorResponse(error);
  }
}

/**
 * PUT /api/activities/[id]/notes
 * Save the note and who can see it: only the athlete, or their coach.
 */
export async function PUT(request: NextRequest, context: RouteContext) {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "This request came from another site.");
  }
  const { id } = await context.params;
  if (!isValidActivityId(id)) {
    return jsonError(404, "not_found", "This activity was not found.");
  }

  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(
      401,
      "reauth_required",
      "Connect your account to save activity notes.",
    );
  }
  if (session.demo) {
    return jsonError(
      403,
      "demo_read_only",
      "Demo mode is read-only. Connect your account to save notes.",
    );
  }
  if (!session.account) {
    return jsonError(401, "account_required", NO_ACCOUNT_MESSAGE);
  }
  if (!isAccountStoreConfigured()) {
    return jsonError(503, "account_store_not_configured", NO_ACCOUNT_MESSAGE);
  }

  const limit = accountSyncLimiter.check(session.account.id);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);

  const parsedBody = await readJsonBody(request, 16_384);
  if (!parsedBody.ok) return parsedBody.response;
  const parsed = activityNotePutSchema.safeParse(parsedBody.body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = typeof issue?.path[0] === "string" ? issue.path[0] : undefined;
    return jsonError(
      400,
      "validation_error",
      issue?.message ?? "Check the note and try again.",
      field ? { field } : undefined,
    );
  }

  try {
    const note = await saveActivityNote({
      accountId: session.account.id,
      activityId: id,
      note: parsed.data.note,
      visibility: parsed.data.visibility,
      activityName: parsed.data.activityName.trim().slice(0, 160),
      activityDate: parsed.data.activityDate.trim().slice(0, 40),
    });
    return noStoreJson({
      ok: true,
      available: true,
      note: note.note.length > 0 ? note : null,
    } satisfies ActivityNoteResponse);
  } catch (error) {
    return accountErrorResponse(error);
  }
}

/**
 * PATCH /api/activities/[id]/notes
 * Mark coach notes on this activity as read. Called when the athlete opens
 * the Notes panel on an activity with an unread coach note.
 */
export async function PATCH(request: NextRequest, context: RouteContext) {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "This request came from another site.");
  }
  const { id } = await context.params;
  if (!isValidActivityId(id)) {
    return jsonError(404, "not_found", "This activity was not found.");
  }

  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(
      401,
      "reauth_required",
      "Connect your account to read activity notes.",
    );
  }
  if (session.demo) {
    return jsonError(
      403,
      "demo_read_only",
      "Demo mode is read-only. Connect your account to save notes.",
    );
  }
  if (!session.account) {
    return jsonError(401, "account_required", NO_ACCOUNT_MESSAGE);
  }

  const limit = accountSyncLimiter.check(session.account.id);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);
  if (!isCoachStoreConfigured()) {
    return noStoreJson({ ok: true, marked: false });
  }

  try {
    await markCoachActivityNotesRead({
      athleteAccountId: session.account.id,
      activityId: id,
    });
    return noStoreJson({ ok: true, marked: true });
  } catch (error) {
    if (
      error instanceof CoachStoreError &&
      (error.code === "coach_not_ready" || error.code === "coach_not_configured")
    ) {
      return noStoreJson({ ok: true, marked: false });
    }
    return coachErrorResponse(error);
  }
}
