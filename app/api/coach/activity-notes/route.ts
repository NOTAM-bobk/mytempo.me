import type { NextRequest } from "next/server";
import { noStoreJson } from "@/lib/account/route-helpers";
import {
  authorizeCoachRequest,
  coachErrorResponse,
  coachValidationFailure,
} from "@/lib/coach/route-helpers";
import { coachPublicIdSchema } from "@/lib/coach/rules";
import {
  CoachStoreError,
  isCoachStoreConfigured,
  listCoachSharedActivityNotes,
} from "@/lib/coach/supabase";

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

