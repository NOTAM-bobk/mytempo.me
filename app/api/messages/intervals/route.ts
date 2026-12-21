import type { NextRequest } from "next/server";
import { demoTodayKey } from "@/lib/demo/data";
import { jsonError } from "@/lib/http";
import { demoIntervalsOverview } from "@/lib/messages/demo";
import {
  intervalsNewChatSchema,
  toPublicIntervalsChats,
  toPublicIntervalsPeople,
  toPublicIntervalsSendResult,
} from "@/lib/messages/rules";
import {
  authorizeMessageRequest,
  messageErrorResponse,
  noStoreJson,
  readJsonBody,
  validationFailure,
  upstreamErrorResponse,
} from "@/lib/messages/route-helpers";
import type { IntervalsOverview, MessagesMe } from "@/lib/messages/types";
import { toPublicAthlete } from "@/lib/intervals/sanitize";
import { intervalsGet, intervalsWrite, IntervalsRequestError } from "@/lib/intervals/server";

/**
 * GET /api/messages/intervals
 * Lists the athlete's intervals.icu chats, public profile, and people they
 * follow or coach. Raw intervals.icu objects are never forwarded.
 */
export async function GET(request: NextRequest) {
  const auth = await authorizeMessageRequest(request);
  if (!auth.ok) return auth.response;

  if (auth.demo) {
    return noStoreJson(
      demoIntervalsOverview(auth.session.demoDate ?? demoTodayKey()),
    );
  }

  const { session } = auth;
  try {
    const [profileRaw, chatsRaw, athletesRaw] = await Promise.all([
      intervalsGet(
        `/athlete/${encodeURIComponent(session.athleteId)}`,
        session.apiKey,
      ),
      intervalsGet(
        `/athlete/${encodeURIComponent(session.athleteId)}/chats`,
        session.apiKey,
      ),
      // Not every key can list followed athletes. Suggestions are optional.
      intervalsGet("/athletes", session.apiKey).catch(() => null),
    ]);

    const athlete = toPublicAthlete(profileRaw);
    if (!athlete) throw new IntervalsRequestError("invalid_response");
    const chats = toPublicIntervalsChats(chatsRaw, session.athleteId);
    if (!chats) throw new IntervalsRequestError("invalid_response");

    const payload: IntervalsOverview = {
      source: "intervals",
      demo: false,
      me: { id: session.athleteId, name: athlete.name },
      chats,
      people: toPublicIntervalsPeople(athletesRaw, session.athleteId),
    };
    return noStoreJson(payload);
  } catch (error) {
    return upstreamErrorResponse(error);
  }
}

/**
 * POST /api/messages/intervals
 * Starts (or continues) a private intervals.icu chat with an athlete ID.
 */
export async function POST(request: NextRequest) {
  const auth = await authorizeMessageRequest(request, { write: true });
  if (!auth.ok) return auth.response;

  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;
  const parsed = intervalsNewChatSchema.safeParse(parsedBody.body);
  if (!parsed.success) return validationFailure(parsed.error);

  const { session } = auth;
  if (parsed.data.toAthleteId === session.athleteId) {
    return jsonError(400, "validation_error", "Choose another athlete to message.", {
      field: "toAthleteId",
    });
  }

  try {
    const profileRaw = await intervalsGet(
      `/athlete/${encodeURIComponent(session.athleteId)}`,
      session.apiKey,
    );
    const athlete = toPublicAthlete(profileRaw);
    if (!athlete) throw new IntervalsRequestError("invalid_response");
    const me: MessagesMe = { id: session.athleteId, name: athlete.name };

    const raw = await intervalsWrite(
      "POST",
      "/chats/send-message",
      session.apiKey,
      {
        signal: request.signal,
        body: {
          to_athlete_id: parsed.data.toAthleteId,
          content: parsed.data.content,
          type: "TEXT",
        },
      },
    );
    const result = toPublicIntervalsSendResult(raw, me.id);
    if (!result.message && !result.chat) {
      // Some responses only carry the new message id. The browser refreshes
      // the list and thread, so an id-only answer is still a success.
      const maybeId =
        raw && typeof raw === "object" && "id" in raw
          ? (raw as { id?: unknown }).id
          : null;
      if (maybeId === undefined || maybeId === null) {
        throw new IntervalsRequestError("invalid_response");
      }
    }
    return noStoreJson({ ok: true, ...result });
  } catch (error) {
    return messageErrorResponse(error);
  }
}
