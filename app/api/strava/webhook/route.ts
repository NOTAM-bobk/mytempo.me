import { NextResponse, after, type NextRequest } from "next/server";
import {
  parseStravaWebhookEvent,
  processStravaWebhookEvent,
  stravaWebhookVerifyToken,
} from "@/lib/strava/webhook";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Strava push subscription check. Strava sends hub.mode=subscribe with our
 * verify token; we echo hub.challenge back as JSON.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const verifyToken = stravaWebhookVerifyToken();
  if (
    params.get("hub.mode") === "subscribe" &&
    verifyToken &&
    params.get("hub.verify_token") === verifyToken
  ) {
    return NextResponse.json({
      "hub.challenge": params.get("hub.challenge") ?? "",
    });
  }
  return NextResponse.json(
    { error: "verification_failed" },
    { status: 403 },
  );
}

/**
 * Strava activity events. Strava has no request signature, so the event is
 * only a hint: the worker loads the athlete's stored rules, fetches the
 * activity from Strava with the athlete's own token, and then edits it.
 * The answer goes back at once; the work runs after the response.
 */
export async function POST(request: NextRequest) {
  let raw: unknown = null;
  try {
    raw = await request.json();
  } catch {
    raw = null;
  }
  const event = parseStravaWebhookEvent(raw);
  if (event) {
    after(async () => {
      try {
        await processStravaWebhookEvent(event);
      } catch {
        // A failed background run stays retryable in storage; Strava gets 200.
      }
    });
  }
  return NextResponse.json({ ok: true });
}
