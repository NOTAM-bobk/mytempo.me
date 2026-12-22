import type { NextRequest } from "next/server";
import { noStoreJson } from "@/lib/account/route-helpers";
import {
  authorizeCoachRequest,
  coachErrorResponse,
} from "@/lib/coach/route-helpers";
import {
  CoachStoreError,
  isCoachStoreConfigured,
  listCoachCalendarEvents,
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
 * GET /api/coach/calendar?oldest=YYYY-MM-DD&newest=YYYY-MM-DD
 * Read-only planned activities from accepted coaches for the signed-in
 * athlete. Each item carries `fromCoach` so the calendar shows the coach name.
 * Returns an empty list when coaching storage is not set up.
 */
export async function GET(request: NextRequest) {
  const auth = await authorizeCoachRequest(request);
  if (!auth.ok) return auth.response;

  const params = request.nextUrl.searchParams;
  const from = readDateKey(params.get("oldest"));
  const to = readDateKey(params.get("newest"));
  if (!from || !to) {
    return jsonError(400, "validation_error", "Send a valid oldest and newest date.");
  }
  if (to < from) {
    return jsonError(400, "validation_error", "The date range is not valid.");
  }
  if (!isCoachStoreConfigured()) {
    return noStoreJson({ ok: true, events: [] });
  }

  try {
    const events = await listCoachCalendarEvents({
      athleteAccountId: auth.session.account.id,
      from,
      to,
    });
    return noStoreJson({ ok: true, events });
  } catch (error) {
    if (error instanceof CoachStoreError && error.code === "coach_not_ready") {
      return noStoreJson({ ok: true, events: [] });
    }
    return coachErrorResponse(error);
  }
}
