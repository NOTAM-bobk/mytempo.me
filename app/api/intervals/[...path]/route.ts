import { NextResponse, type NextRequest } from "next/server";
import type { ZodError } from "zod";
import { jsonError } from "@/lib/http";
import { proxyFailure } from "@/lib/intervals/errors";
import {
  resolveEventMutationTarget,
  resolveProxyTarget,
} from "@/lib/intervals/proxy-policy";
import {
  toPublicActivities,
  toPublicActivityDetail,
  toPublicActivityStreams,
  toPublicActivityZoneSummaries,
  toPublicAthlete,
  toPublicAthleteCurves,
  toPublicEvent,
  toPublicEvents,
  toPublicIntervals,
  toPublicSportSettings,
  toPublicWellness,
  toPublicWellnessList,
} from "@/lib/intervals/sanitize";
import {
  IntervalsRequestError,
  intervalsGet,
  intervalsWrite,
} from "@/lib/intervals/server";
import {
  eventRescheduleSchema,
  eventWriteSchema,
  toUpstreamEventPayload,
  toUpstreamReschedulePayload,
  type EventRescheduleInput,
  type EventWriteInput,
} from "@/lib/planning";
import {
  eventWriteRateLimiter,
  proxyRateLimiter,
} from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import {
  SESSION_COOKIE_NAME,
  clearSessionCookieOptions,
  readSessionToken,
  type SessionPayload,
} from "@/lib/session";

type RouteContext = {
  params: Promise<{ path: string[] }>;
};

type RouteSession = SessionPayload & { apiKey: string; athleteId: string };

type AuthResult =
  | { ok: true; session: RouteSession }
  | { ok: false; response: NextResponse };

const MAX_WRITE_BODY_LENGTH = 16_384;

async function authenticate(request: NextRequest): Promise<AuthResult> {
  let session: SessionPayload | null;

  try {
    const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    session = await readSessionToken(token);
  } catch (error) {
    const failure = proxyFailure(error);
    return {
      ok: false,
      response: jsonError(failure.status, failure.code, failure.message),
    };
  }

  if (!session) {
    return {
      ok: false,
      response: jsonError(
        401,
        "reauth_required",
        "Connect your intervals.icu account to continue.",
      ),
    };
  }

  if (!session.apiKey || !session.athleteId) {
    return {
      ok: false,
      response: jsonError(
        409,
        "intervals_not_connected",
        "Connect intervals.icu to use this page.",
      ),
    };
  }

  return { ok: true, session: session as RouteSession };
}

function proxyErrorResponse(error: unknown): NextResponse {
  const failure = proxyFailure(error);
  const response = jsonError(failure.status, failure.code, failure.message, {
    headers:
      failure.code === "rate_limited" ? { "Retry-After": "60" } : undefined,
  });
  if (failure.clearSession) {
    response.cookies.set(
      SESSION_COOKIE_NAME,
      "",
      clearSessionCookieOptions(),
    );
  }
  return response;
}

function rateLimitResponse(retryAfterSeconds: number): NextResponse {
  return jsonError(
    429,
    "rate_limited",
    "Too many requests. Wait a few seconds, then try again.",
    { headers: { "Retry-After": String(retryAfterSeconds) } },
  );
}

function validationFailure(error: ZodError): NextResponse {
  const issue = error.issues[0];
  const field = typeof issue?.path[0] === "string" ? issue.path[0] : undefined;
  return jsonError(
    400,
    "validation_error",
    issue?.message ?? "Check the event details and try again.",
    field ? { field } : undefined,
  );
}

type JsonBodyResult =
  | { ok: true; body: unknown }
  | { ok: false; response: NextResponse };

async function readJsonBody(request: NextRequest): Promise<JsonBodyResult> {
  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.startsWith("application/json")) {
    return {
      ok: false,
      response: jsonError(415, "validation_error", "Send this request as JSON."),
    };
  }

  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (
    Number.isFinite(declaredLength) &&
    declaredLength > MAX_WRITE_BODY_LENGTH
  ) {
    return {
      ok: false,
      response: jsonError(413, "validation_error", "The request is too large."),
    };
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return {
      ok: false,
      response: jsonError(400, "validation_error", "Could not read the request."),
    };
  }
  if (rawBody.length > MAX_WRITE_BODY_LENGTH) {
    return {
      ok: false,
      response: jsonError(413, "validation_error", "The request is too large."),
    };
  }

  try {
    return { ok: true, body: JSON.parse(rawBody) as unknown };
  } catch {
    return {
      ok: false,
      response: jsonError(
        400,
        "validation_error",
        "Send a valid JSON body.",
      ),
    };
  }
}

function noStoreJson(payload: unknown): NextResponse {
  const response = NextResponse.json(payload);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Vary", "Cookie");
  return response;
}

export async function GET(request: NextRequest, context: RouteContext) {
  const auth = await authenticate(request);
  if (!auth.ok) return auth.response;
  const { session } = auth;

  const limit = proxyRateLimiter.check(session.sid);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);

  const { path } = await context.params;
  const target = resolveProxyTarget(
    request.method,
    path,
    session,
    request.nextUrl.searchParams,
  );
  if (!target) {
    return jsonError(404, "not_found", "This endpoint is not available.");
  }

  try {
    const raw = await intervalsGet(target.upstreamPath, session.apiKey, {
      signal: request.signal,
      query: target.query,
    });

    let payload: Record<string, unknown>;
    switch (target.resource) {
      case "athlete": {
        const athlete = toPublicAthlete(raw);
        if (!athlete) throw new IntervalsRequestError("invalid_response");
        payload = { athlete };
        break;
      }
      case "activities": {
        const activities = toPublicActivities(raw);
        if (!activities) throw new IntervalsRequestError("invalid_response");
        payload = { activities };
        break;
      }
      case "events": {
        const events = toPublicEvents(raw);
        if (!events) throw new IntervalsRequestError("invalid_response");
        payload = { events };
        break;
      }
      case "wellness": {
        const wellness = toPublicWellness(raw);
        if (raw !== null && !wellness) {
          throw new IntervalsRequestError("invalid_response");
        }
        payload = { wellness };
        break;
      }
      case "wellnessRange": {
        const wellness = toPublicWellnessList(raw);
        if (!wellness) throw new IntervalsRequestError("invalid_response");
        payload = { wellness };
        break;
      }
      case "activityZones": {
        const activities = toPublicActivityZoneSummaries(raw);
        if (!activities) throw new IntervalsRequestError("invalid_response");
        payload = { activities };
        break;
      }
      case "sportSettings": {
        const sportSettings = toPublicSportSettings(raw);
        if (!sportSettings) throw new IntervalsRequestError("invalid_response");
        payload = { sportSettings };
        break;
      }
      case "athleteCurves": {
        const curveKind = target.curveKind;
        if (curveKind !== "power" && curveKind !== "pace") {
          throw new IntervalsRequestError("invalid_response");
        }
        const curves = toPublicAthleteCurves(raw, curveKind);
        if (!curves) throw new IntervalsRequestError("invalid_response");
        payload = { curves };
        break;
      }
      case "activitiesAround": {
        const activities = toPublicActivities(raw);
        if (!activities) throw new IntervalsRequestError("invalid_response");
        payload = { activities };
        break;
      }
      case "activityDetail": {
        // The route id was already validated by the proxy policy.
        const activity = toPublicActivityDetail(raw, path[1]);
        if (!activity) throw new IntervalsRequestError("invalid_response");
        payload = { activity };
        break;
      }
      case "activityIntervals": {
        const intervals = toPublicIntervals(raw);
        if (!intervals) throw new IntervalsRequestError("invalid_response");
        payload = { intervals };
        break;
      }
      case "activityStreams": {
        const streams = toPublicActivityStreams(raw);
        if (!streams) throw new IntervalsRequestError("invalid_response");
        payload = { streams };
        break;
      }
    }

    const response = NextResponse.json(payload);
    response.headers.set(
      "Cache-Control",
      "private, max-age=60, stale-while-revalidate=300",
    );
    response.headers.set("Vary", "Cookie");
    return response;
  } catch (error) {
    return proxyErrorResponse(error);
  }
}

async function handleEventMutation(
  request: NextRequest,
  context: RouteContext,
): Promise<NextResponse> {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "This request came from another site.");
  }

  const auth = await authenticate(request);
  if (!auth.ok) return auth.response;
  const { session } = auth;

  const readLimit = proxyRateLimiter.check(session.sid);
  if (!readLimit.allowed) return rateLimitResponse(readLimit.retryAfterSeconds);
  const writeLimit = eventWriteRateLimiter.check(session.sid);
  if (!writeLimit.allowed) {
    return rateLimitResponse(writeLimit.retryAfterSeconds);
  }

  const { path } = await context.params;
  const target = resolveEventMutationTarget(
    request.method,
    path,
    session,
    request.nextUrl.searchParams,
  );
  if (!target) {
    return jsonError(404, "not_found", "This endpoint is not available.");
  }

  let input:
    | { kind: "full"; data: EventWriteInput }
    | { kind: "reschedule"; data: EventRescheduleInput }
    | null = null;

  if (target.method === "POST" || target.method === "PUT") {
    const parsedBody = await readJsonBody(request);
    if (!parsedBody.ok) return parsedBody.response;
    const body = parsedBody.body;

    if (target.method === "POST") {
      const parsed = eventWriteSchema.safeParse(body);
      if (!parsed.success) return validationFailure(parsed.error);
      input = { kind: "full", data: parsed.data };
    } else {
      const isRecord =
        body !== null && typeof body === "object" && !Array.isArray(body);
      const rescheduleShape =
        isRecord &&
        Object.keys(body).every(
          (key) => key === "startDateLocal" || key === "endDateLocal",
        );
      if (rescheduleShape) {
        const parsed = eventRescheduleSchema.safeParse(body);
        if (!parsed.success) return validationFailure(parsed.error);
        input = { kind: "reschedule", data: parsed.data };
      } else {
        const parsed = eventWriteSchema.safeParse(body);
        if (!parsed.success) return validationFailure(parsed.error);
        input = { kind: "full", data: parsed.data };
      }
    }
  }

  try {
    if (target.method === "DELETE") {
      await intervalsWrite("DELETE", target.upstreamPath, session.apiKey, {
        signal: request.signal,
      });
      return noStoreJson({ ok: true });
    }

    if (!input) throw new IntervalsRequestError("invalid_response");
    const payload =
      input.kind === "full"
        ? toUpstreamEventPayload(
            input.data,
            target.method === "POST" ? "create" : "update",
          )
        : toUpstreamReschedulePayload(input.data);

    const raw = await intervalsWrite(
      target.method,
      target.upstreamPath,
      session.apiKey,
      {
        signal: request.signal,
        query: target.query,
        body: payload,
      },
    );
    const event = toPublicEvent(raw);
    if (!event) throw new IntervalsRequestError("invalid_response");
    return noStoreJson({ event });
  } catch (error) {
    return proxyErrorResponse(error);
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  return handleEventMutation(request, context);
}

export async function PUT(request: NextRequest, context: RouteContext) {
  return handleEventMutation(request, context);
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  return handleEventMutation(request, context);
}
