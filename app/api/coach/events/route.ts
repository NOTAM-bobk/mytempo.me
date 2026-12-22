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
  createCoachEvent,
  isCoachStoreConfigured,
  listCoachEventsForAthlete,
} from "@/lib/coach/supabase";
import { jsonError } from "@/lib/http";

/**
 * GET /api/coach/events?athlete=<publicId>
 * Planned activities the signed-in coach added for one accepted athlete.
 */
export async function GET(request: NextRequest) {
  const auth = await authorizeCoachRequest(request);
  if (!auth.ok) return auth.response;

  const parsedAthlete = coachPublicIdSchema.safeParse(
    request.nextUrl.searchParams.get("athlete") ?? "",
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
 * Add a planned activity for an accepted athlete. The athlete sees it on
 * their calendar with the coach's name.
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

  try {
    const event = await createCoachEvent({
      coachAccountId: auth.session.account.id,
      athletePublicId: parsed.data.athlete,
      event: parsed.data.event,
    });
    return noStoreJson({ ok: true, event });
  } catch (error) {
    return coachErrorResponse(error);
  }
}
