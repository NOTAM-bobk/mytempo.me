import type { NextRequest } from "next/server";
import { noStoreJson, readJsonBody } from "@/lib/account/route-helpers";
import {
  COACH_NOT_CONFIGURED_MESSAGE,
  authorizeCoachRequest,
  coachErrorResponse,
  coachValidationFailure,
} from "@/lib/coach/route-helpers";
import { coachEventUpdateSchema } from "@/lib/coach/rules";
import {
  deleteCoachEvent,
  isCoachStoreConfigured,
  updateCoachEvent,
} from "@/lib/coach/supabase";
import { jsonError } from "@/lib/http";

type RouteContext = {
  params: Promise<{ eventId: string }>;
};

/**
 * PUT /api/coach/events/[eventId]
 * Update a planned activity the signed-in coach added.
 */
export async function PUT(request: NextRequest, context: RouteContext) {
  const auth = await authorizeCoachRequest(request, { write: true });
  if (!auth.ok) return auth.response;

  const { eventId } = await context.params;
  const parsedBody = await readJsonBody(request, 16_384);
  if (!parsedBody.ok) return parsedBody.response;
  const parsed = coachEventUpdateSchema.safeParse(parsedBody.body);
  if (!parsed.success) return coachValidationFailure(parsed.error);
  if (!isCoachStoreConfigured()) {
    return jsonError(503, "coach_not_configured", COACH_NOT_CONFIGURED_MESSAGE);
  }

  try {
    const event = await updateCoachEvent({
      coachAccountId: auth.session.account.id,
      eventId,
      event: parsed.data.event,
    });
    return noStoreJson({ ok: true, event });
  } catch (error) {
    return coachErrorResponse(error);
  }
}

/**
 * DELETE /api/coach/events/[eventId]
 * Remove a planned activity from the athlete's calendar.
 */
export async function DELETE(request: NextRequest, context: RouteContext) {
  const auth = await authorizeCoachRequest(request, { write: true });
  if (!auth.ok) return auth.response;

  const { eventId } = await context.params;
  if (!isCoachStoreConfigured()) {
    return jsonError(503, "coach_not_configured", COACH_NOT_CONFIGURED_MESSAGE);
  }

  try {
    await deleteCoachEvent({
      coachAccountId: auth.session.account.id,
      eventId,
    });
    return noStoreJson({ ok: true });
  } catch (error) {
    return coachErrorResponse(error);
  }
}
