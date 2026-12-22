import type { NextRequest } from "next/server";
import { noStoreJson, readJsonBody } from "@/lib/account/route-helpers";
import {
  COACH_NOT_CONFIGURED_MESSAGE,
  authorizeCoachRequest,
  coachErrorResponse,
  coachValidationFailure,
} from "@/lib/coach/route-helpers";
import { coachWorkoutSaveSchema } from "@/lib/coach/rules";
import {
  isCoachStoreConfigured,
  listCoachWorkouts,
  saveCoachWorkout,
} from "@/lib/coach/supabase";
import { jsonError } from "@/lib/http";

/**
 * GET /api/coach/workouts
 * Saved workouts in the signed-in coach's library, newest first.
 */
export async function GET() {
  const auth = await authorizeCoachRequest(null);
  if (!auth.ok) return auth.response;

  if (!isCoachStoreConfigured()) {
    return noStoreJson({ ok: true, configured: false, workouts: [] });
  }
  try {
    const workouts = await listCoachWorkouts(auth.session.account.id);
    return noStoreJson({ ok: true, configured: true, workouts });
  } catch (error) {
    return coachErrorResponse(error);
  }
}

/**
 * POST /api/coach/workouts
 * Save a workout to the coach library, or update a saved one when `id` is sent.
 */
export async function POST(request: NextRequest) {
  const auth = await authorizeCoachRequest(request, { write: true });
  if (!auth.ok) return auth.response;

  const parsedBody = await readJsonBody(request, 32_768);
  if (!parsedBody.ok) return parsedBody.response;
  const parsed = coachWorkoutSaveSchema.safeParse(parsedBody.body);
  if (!parsed.success) return coachValidationFailure(parsed.error);
  if (!isCoachStoreConfigured()) {
    return jsonError(503, "coach_not_configured", COACH_NOT_CONFIGURED_MESSAGE);
  }

  try {
    const workout = await saveCoachWorkout({
      coachAccountId: auth.session.account.id,
      form: parsed.data.form,
      id: parsed.data.id,
    });
    return noStoreJson({ ok: true, workout });
  } catch (error) {
    return coachErrorResponse(error);
  }
}
