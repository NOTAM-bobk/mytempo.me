import type { NextRequest } from "next/server";
import { noStoreJson } from "@/lib/account/route-helpers";
import {
  COACH_NOT_CONFIGURED_MESSAGE,
  authorizeCoachRequest,
  coachErrorResponse,
} from "@/lib/coach/route-helpers";
import {
  deleteCoachWorkout,
  isCoachStoreConfigured,
} from "@/lib/coach/supabase";
import { jsonError } from "@/lib/http";

type RouteContext = {
  params: Promise<{ workoutId: string }>;
};

/**
 * DELETE /api/coach/workouts/[workoutId]
 * Remove a workout from the signed-in coach's library.
 */
export async function DELETE(request: NextRequest, context: RouteContext) {
  const auth = await authorizeCoachRequest(request, { write: true });
  if (!auth.ok) return auth.response;

  const { workoutId } = await context.params;
  if (!isCoachStoreConfigured()) {
    return jsonError(503, "coach_not_configured", COACH_NOT_CONFIGURED_MESSAGE);
  }

  try {
    await deleteCoachWorkout({
      coachAccountId: auth.session.account.id,
      workoutId,
    });
    return noStoreJson({ ok: true });
  } catch (error) {
    return coachErrorResponse(error);
  }
}
