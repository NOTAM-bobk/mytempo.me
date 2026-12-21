import { NextResponse, type NextRequest } from "next/server";
import { jsonError } from "@/lib/http";
import { weatherRateLimiter } from "@/lib/security/rate-limit";
import { readSessionFromCookies } from "@/lib/session-server";
import {
  fetchActivityWeather,
  isValidCoordinate,
  WeatherRequestError,
} from "@/lib/weather";

export const dynamic = "force-dynamic";

const MIN_TIME_MS = Date.UTC(2000, 0, 1);
const MAX_TIME_MS = Date.UTC(2100, 11, 31, 23, 59, 59);

/**
 * Weather for one activity start time from the US National Weather Service.
 * Requires a signed-in session so the endpoint cannot be used as an open
 * proxy. Returns 200 with `{ ok: false, message }` when NWS has no data for
 * the place or time.
 */
export async function GET(request: NextRequest) {
  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(401, "unauthorized", "Sign in to load weather.");
  }

  const params = request.nextUrl.searchParams;
  const latitude = Number(params.get("lat"));
  const longitude = Number(params.get("lon"));
  const atValue = params.get("at") ?? "";
  if (!isValidCoordinate(latitude, longitude)) {
    return jsonError(400, "invalid_query", "Provide a valid latitude and longitude.");
  }
  const at = new Date(atValue);
  const atMs = at.getTime();
  if (!atValue || !Number.isFinite(atMs) || atMs < MIN_TIME_MS || atMs > MAX_TIME_MS) {
    return jsonError(400, "invalid_query", "Provide a valid activity time.");
  }

  const limit = weatherRateLimiter.check(session.sid);
  if (!limit.allowed) {
    return jsonError(
      429,
      "rate_limited",
      "Too many weather requests. Wait a minute, then try again.",
      { headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  try {
    const result = await fetchActivityWeather({ latitude, longitude, at });
    const response = NextResponse.json(result);
    response.headers.set("Cache-Control", "private, max-age=300");
    response.headers.set("Vary", "Cookie");
    return response;
  } catch (error) {
    if (error instanceof WeatherRequestError && error.status === 400) {
      return jsonError(400, error.code, error.message);
    }
    return jsonError(
      502,
      "weather_unavailable",
      "Weather data is not available right now. Try again soon.",
    );
  }
}
