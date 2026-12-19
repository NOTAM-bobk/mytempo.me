import { NextResponse, type NextRequest } from "next/server";
import { buildDemoGarminInsights } from "@/lib/demo/garmin";
import { garminProxyFailure } from "@/lib/garmin/errors";
import {
  fetchGarminInsights,
  isValidGarminRange,
} from "@/lib/garmin/insights";
import { jsonError } from "@/lib/http";
import { proxyRateLimiter } from "@/lib/security/rate-limit";
import { readSessionFromCookies } from "@/lib/session-server";

export async function GET(request: NextRequest) {
  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(401, "reauth_required", "Connect an account to continue.");
  }

  const start = request.nextUrl.searchParams.get("start")?.trim() ?? "";
  const end = request.nextUrl.searchParams.get("end")?.trim() ?? "";
  if (!isValidGarminRange(start, end)) {
    return jsonError(
      400,
      "validation_error",
      "Choose a date range of 31 days or fewer.",
    );
  }

  const limit = proxyRateLimiter.check(`garmin:${session.sid}`);
  if (!limit.allowed) {
    return jsonError(
      429,
      "rate_limited",
      "Too many requests. Wait a few seconds, then try again.",
      { headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  if (session.demo) {
    const response = NextResponse.json({
      insights: buildDemoGarminInsights(start, end, session.demoDate),
    });
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("Vary", "Cookie");
    return response;
  }

  if (!session.garminApiKey) {
    return jsonError(
      409,
      "garmin_not_connected",
      "Add a Garmin API key in Settings to see recovery data.",
    );
  }

  try {
    const insights = await fetchGarminInsights(
      session.garminApiKey,
      start,
      end,
      { signal: request.signal },
    );
    const response = NextResponse.json({ insights });
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("Vary", "Cookie");
    return response;
  } catch (error) {
    const failure = garminProxyFailure(error);
    return jsonError(failure.status, failure.code, failure.message, {
      headers:
        failure.retryAfterSeconds !== undefined
          ? { "Retry-After": String(failure.retryAfterSeconds) }
          : undefined,
    });
  }
}
