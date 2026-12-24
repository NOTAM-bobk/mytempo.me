import type { NextRequest } from "next/server";
import { noStoreJson, readJsonBody } from "@/lib/account/route-helpers";
import {
  authorizeCoachRequest,
  coachErrorResponse,
  coachValidationFailure,
} from "@/lib/coach/route-helpers";
import { coachActivityShareSchema } from "@/lib/coach/rules";
import {
  CoachStoreError,
  hasAcceptedCoach,
  isCoachStoreConfigured,
  listCoachCalendarActivities,
  saveCoachAthleteActivities,
} from "@/lib/coach/supabase";
import type { DateKey } from "@/lib/date-keys";
import { jsonError } from "@/lib/http";

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function readDateKey(value: string | null): DateKey | null {
  if (!value || !DATE_KEY_PATTERN.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10) === value ? value : null;
}

/**
 * GET /api/coach/activities?oldest=YYYY-MM-DD&newest=YYYY-MM-DD
 * Completed activities that accepted athletes shared with the signed-in
 * coach, for the coach calendar. Returns an empty list when coaching storage
 * is not set up.
 */
export async function GET(request: NextRequest) {
  const auth = await authorizeCoachRequest(request);
  if (!auth.ok) return auth.response;

  const params = request.nextUrl.searchParams;
  const from = readDateKey(params.get("oldest"));
  const to = readDateKey(params.get("newest"));
  if (!from || !to) {
    return jsonError(
      400,
      "validation_error",
      "Send a valid oldest and newest date.",
    );
  }
  if (to < from) {
    return jsonError(400, "validation_error", "The date range is not valid.");
  }
  if (!isCoachStoreConfigured()) {
    return noStoreJson({ ok: true, activities: [] });
  }

  try {
    const activities = await listCoachCalendarActivities({
      coachAccountId: auth.session.account.id,
      from,
      to,
    });
    return noStoreJson({ ok: true, activities });
  } catch (error) {
    if (error instanceof CoachStoreError && error.code === "coach_not_ready") {
      return noStoreJson({ ok: true, activities: [] });
    }
    return coachErrorResponse(error);
  }
}

/**
 * POST /api/coach/activities
 * The signed-in athlete shares recent activity summaries with their accepted
 * coaches. Stays quiet when no coach accepted the athlete yet or when the
 * coaching table migration has not run.
 */
export async function POST(request: NextRequest) {
  const auth = await authorizeCoachRequest(request, { write: true });
  if (!auth.ok) return auth.response;

  const parsedBody = await readJsonBody(request, 65_536);
  if (!parsedBody.ok) return parsedBody.response;
  const parsed = coachActivityShareSchema.safeParse(parsedBody.body);
  if (!parsed.success) return coachValidationFailure(parsed.error);
  if (!isCoachStoreConfigured() || parsed.data.activities.length === 0) {
    return noStoreJson({ ok: true, saved: 0 });
  }

  try {
    const coached = await hasAcceptedCoach(auth.session.account.id);
    if (!coached) return noStoreJson({ ok: true, saved: 0 });
    const saved = await saveCoachAthleteActivities({
      athleteAccountId: auth.session.account.id,
      activities: parsed.data.activities,
    });
    return noStoreJson({ ok: true, saved });
  } catch (error) {
    if (error instanceof CoachStoreError && error.code === "coach_not_ready") {
      return noStoreJson({ ok: true, saved: 0 });
    }
    return coachErrorResponse(error);
  }
}
