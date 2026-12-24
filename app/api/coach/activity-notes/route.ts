import type { NextRequest } from "next/server";
import { noStoreJson, readJsonBody } from "@/lib/account/route-helpers";
import {
  COACH_NOT_CONFIGURED_MESSAGE,
  authorizeCoachRequest,
  coachErrorResponse,
  coachValidationFailure,
} from "@/lib/coach/route-helpers";
import {
  coachActivityNoteSchema,
  coachPublicIdSchema,
} from "@/lib/coach/rules";
import {
  CoachStoreError,
  isCoachStoreConfigured,
  listCoachSharedActivityNotes,
  saveCoachActivityNote,
} from "@/lib/coach/supabase";
import { jsonError } from "@/lib/http";

/**
 * GET /api/coach/activity-notes?athlete=<publicId>
 * Activity notes an accepted athlete chose to share with their coach.
 */
export async function GET(request: NextRequest) {
  const auth = await authorizeCoachRequest(request);
  if (!auth.ok) return auth.response;

  const parsedAthlete = coachPublicIdSchema.safeParse(
    request.nextUrl.searchParams.get("athlete") ?? "",
  );
  if (!parsedAthlete.success) {
    return coachValidationFailure(parsedAthlete.error);
  }
  if (!isCoachStoreConfigured()) {
    return noStoreJson({ ok: true, notes: [] });
  }

  try {
    const notes = await listCoachSharedActivityNotes({
      coachAccountId: auth.session.account.id,
      athletePublicId: parsedAthlete.data,
    });
    return noStoreJson({ ok: true, notes });
  } catch (error) {
    if (error instanceof CoachStoreError && error.code === "coach_not_ready") {
      return noStoreJson({ ok: true, notes: [] });
    }
    return coachErrorResponse(error);
  }
}

/**
 * POST /api/coach/activity-notes
 * Save this coach's note on one activity an accepted athlete shared. The
 * athlete sees it on the activity page and gets an unread badge until they
 * open the activity's Notes panel.
 */
export async function POST(request: NextRequest) {
  const auth = await authorizeCoachRequest(request, { write: true });
  if (!auth.ok) return auth.response;

  const parsedBody = await readJsonBody(request, 16_384);
  if (!parsedBody.ok) return parsedBody.response;
  const parsed = coachActivityNoteSchema.safeParse(parsedBody.body);
  if (!parsed.success) return coachValidationFailure(parsed.error);
  if (!isCoachStoreConfigured()) {
    return jsonError(503, "coach_not_configured", COACH_NOT_CONFIGURED_MESSAGE);
  }

  try {
    const note = await saveCoachActivityNote({
      coachAccountId: auth.session.account.id,
      athletePublicId: parsed.data.athlete,
      activityId: parsed.data.activityId,
      note: parsed.data.note,
      activityName: parsed.data.activityName ?? "",
      activityDate: parsed.data.activityDate ?? "",
    });
    return noStoreJson({ ok: true, note });
  } catch (error) {
    return coachErrorResponse(error);
  }
}

