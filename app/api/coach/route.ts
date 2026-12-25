import type { NextRequest } from "next/server";
import { publicDisplayName } from "@/lib/account/rules";
import { noStoreJson, readJsonBody } from "@/lib/account/route-helpers";
import { resolvePublicAccountByText } from "@/lib/account/supabase";
import {
  COACH_NOT_CONFIGURED_MESSAGE,
  authorizeCoachRequest,
  coachErrorResponse,
  coachValidationFailure,
} from "@/lib/coach/route-helpers";
import { coachActionSchema } from "@/lib/coach/rules";
import {
  CoachStoreError,
  isCoachStoreConfigured,
  listAcceptedCoaches,
  listCoachAthletes,
  listIncomingCoachRequests,
  removeCoachAthlete,
  removeCoachFromAthlete,
  requestCoachAthlete,
  respondCoachRequest,
} from "@/lib/coach/supabase";
import type { CoachOverview } from "@/lib/coach/types";
import { jsonError } from "@/lib/http";

/**
 * GET /api/coach
 * Coaching overview for the signed-in account: the athletes this account
 * coaches, pending coach requests sent to this account, and accepted coaches.
 */
export async function GET() {
  const auth = await authorizeCoachRequest(null);
  if (!auth.ok) return auth.response;

  const account = auth.session.account;
  if (!isCoachStoreConfigured()) {
    const payload: CoachOverview = {
      source: "coach",
      configured: false,
      athletes: [],
      incomingRequests: [],
      coaches: [],
    };
    return noStoreJson(payload);
  }

  try {
    const [athletes, incomingRequests, coaches] = await Promise.all([
      listCoachAthletes(account.id),
      listIncomingCoachRequests(account.id),
      listAcceptedCoaches(account.id),
    ]);
    const payload: CoachOverview = {
      source: "coach",
      configured: true,
      athletes,
      incomingRequests,
      coaches,
    };
    return noStoreJson(payload);
  } catch (error) {
    return coachErrorResponse(error);
  }
}

/**
 * POST /api/coach
 * Actions:
 * - request: add an athlete by public ID or public name (creates a pending link)
 * - accept / decline: answer a pending coach request on the athlete's side
 * - remove_athlete: remove an athlete link (and planned activities) as the coach
 * - remove_coach: remove an accepted coach (and their planned activities) as the athlete
 */
export async function POST(request: NextRequest) {
  const auth = await authorizeCoachRequest(request, { write: true });
  if (!auth.ok) return auth.response;

  const parsedBody = await readJsonBody(request, 4_096);
  if (!parsedBody.ok) return parsedBody.response;
  const parsed = coachActionSchema.safeParse(parsedBody.body);
  if (!parsed.success) return coachValidationFailure(parsed.error);
  if (!isCoachStoreConfigured()) {
    return jsonError(503, "coach_not_configured", COACH_NOT_CONFIGURED_MESSAGE);
  }

  const account = auth.session.account;
  const action = parsed.data;

  try {
    if (action.action === "request") {
      const resolved = await resolvePublicAccountByText(action.athlete);
      if (!resolved.ok) {
        return jsonError(
          400,
          "validation_error",
          resolved.reason === "ambiguous"
            ? "More than one Zone2 account uses this name. Use their public ID instead."
            : "No public Zone2 account matches that public ID or name. Check the ID, or ask them to make their name searchable.",
          { field: "athlete" },
        );
      }
      if (resolved.account.publicId === account.publicId) {
        return jsonError(
          400,
          "validation_error",
          "You cannot add your own account as an athlete.",
          { field: "athlete" },
        );
      }
      const result = await requestCoachAthlete({
        coachAccountId: account.id,
        athletePublicId: resolved.account.publicId,
      });
      return noStoreJson({
        ok: true,
        status: result.status,
        created: result.created,
        athlete: {
          publicId: resolved.account.publicId,
          name: publicDisplayName(resolved.account.displayName),
        },
      });
    }

    if (action.action === "accept" || action.action === "decline") {
      const result = await respondCoachRequest({
        athleteAccountId: account.id,
        requestId: action.id,
        action: action.action,
      });
      return noStoreJson({ ok: true, status: result.status, id: action.id });
    }

    if (action.action === "remove_coach") {
      await removeCoachFromAthlete({
        athleteAccountId: account.id,
        linkId: action.id,
      });
      return noStoreJson({ ok: true });
    }

    await removeCoachAthlete({
      coachAccountId: account.id,
      linkId: action.id,
    });
    return noStoreJson({ ok: true });
  } catch (error) {
    if (error instanceof CoachStoreError) return coachErrorResponse(error);
    return coachErrorResponse(error);
  }
}
