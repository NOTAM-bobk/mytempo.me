import type { NextRequest } from "next/server";
import { noStoreJson, readJsonBody } from "@/lib/account/route-helpers";
import {
  COACH_NOT_CONFIGURED_MESSAGE,
  authorizeCoachRequest,
  coachErrorResponse,
  coachValidationFailure,
} from "@/lib/coach/route-helpers";
import {
  coachEventCreateSchema,
  coachPublicIdSchema,
} from "@/lib/coach/rules";
import {
  CoachStoreError,
  createCoachEvents,
  isCoachStoreConfigured,
  listCoachCalendarPlan,
  listCoachEventsForAthlete,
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
 * GET /api/coach/events?athlete=<publicId>
 * Planned activities the signed-in coach added for one accepted athlete.
 *
 * GET /api/coach/events?oldest=YYYY-MM-DD&newest=YYYY-MM-DD
 * Planned activities for every accepted athlete in a date range, for the
 * coach calendar.
 */
export async function GET(request: NextRequest) {
  const auth = await authorizeCoachRequest(request);
  if (!auth.ok) return auth.response;

  const params = request.nextUrl.searchParams;
  if (params.has("oldest") || params.has("newest")) {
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
      return noStoreJson({ ok: true, events: [] });
    }
    try {
      const events = await listCoachCalendarPlan({
        coachAccountId: auth.session.account.id,
        from,
        to,
      });
      return noStoreJson({ ok: true, events });
    } catch (error) {
      if (
        error instanceof CoachStoreError &&
        error.code === "coach_not_ready"
      ) {
        return noStoreJson({ ok: true, events: [] });
      }
      return coachErrorResponse(error);
    }
  }

  const parsedAthlete = coachPublicIdSchema.safeParse(
    params.get("athlete") ?? "",
  );
  if (!parsedAthlete.success) {
    return jsonError(400, "validation_error", "Choose an athlete from the list.", {
      field: "athlete",
    });
  }
  if (!isCoachStoreConfigured()) {
    return jsonError(503, "coach_not_configured", COACH_NOT_CONFIGURED_MESSAGE);
  }

  try {
    const events = await listCoachEventsForAthlete({
      coachAccountId: auth.session.account.id,
      athletePublicId: parsedAthlete.data,
    });
    return noStoreJson({ ok: true, events });
  } catch (error) {
    return coachErrorResponse(error);
  }
}

/**
 * POST /api/coach/events
 * Add a planned activity for one accepted athlete (`athlete`) or several
 * accepted athletes at once (`athletes`). Each athlete sees it on their own
 * calendar with the coach's name.
 */
export async function POST(request: NextRequest) {
  const auth = await authorizeCoachRequest(request, { write: true });
  if (!auth.ok) return auth.response;

  const parsedBody = await readJsonBody(request, 16_384);
  if (!parsedBody.ok) return parsedBody.response;
  const parsed = coachEventCreateSchema.safeParse(parsedBody.body);
  if (!parsed.success) return coachValidationFailure(parsed.error);
  if (!isCoachStoreConfigured()) {
    return jsonError(503, "coach_not_configured", COACH_NOT_CONFIGURED_MESSAGE);
  }

  const athletePublicIds =
    parsed.data.athletes ??
    (parsed.data.athlete ? [parsed.data.athlete] : []);
  try {
    const events = await createCoachEvents({
      coachAccountId: auth.session.account.id,
      athletePublicIds,
      event: parsed.data.event,
    });
    return noStoreJson({ ok: true, event: events[0], events });
  } catch (error) {
    return coachErrorResponse(error);
  }
}
