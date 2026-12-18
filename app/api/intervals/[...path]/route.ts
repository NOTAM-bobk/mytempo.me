import { NextResponse, type NextRequest } from "next/server";
import { jsonError } from "@/lib/http";
import { proxyFailure } from "@/lib/intervals/errors";
import { resolveProxyTarget } from "@/lib/intervals/proxy-policy";
import {
  toPublicActivities,
  toPublicActivityDetail,
  toPublicActivityStreams,
  toPublicActivityZoneSummaries,
  toPublicAthlete,
  toPublicEvents,
  toPublicIntervals,
  toPublicWellness,
  toPublicWellnessList,
} from "@/lib/intervals/sanitize";
import { IntervalsRequestError, intervalsGet } from "@/lib/intervals/server";
import { proxyRateLimiter } from "@/lib/security/rate-limit";
import {
  SESSION_COOKIE_NAME,
  clearSessionCookieOptions,
  readSessionToken,
  type SessionPayload,
} from "@/lib/session";

type RouteContext = {
  params: Promise<{ path: string[] }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
  let session: SessionPayload | null;

  try {
    const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    session = await readSessionToken(token);
  } catch (error) {
    const failure = proxyFailure(error);
    return jsonError(failure.status, failure.code, failure.message);
  }

  if (!session) {
    return jsonError(
      401,
      "reauth_required",
      "Connect your intervals.icu account to continue.",
    );
  }

  const limit = proxyRateLimiter.check(session.sid);
  if (!limit.allowed) {
    return jsonError(
      429,
      "rate_limited",
      "Too many requests. Wait a few seconds, then try again.",
      { headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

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
}
