import { noStoreJson } from "@/lib/account/route-helpers";
import {
  getGoogleCalendarId,
  getGoogleTimeZone,
} from "@/lib/google/session";
import {
  publicGoogleSyncStatus,
  type GoogleSyncPublicStatus,
} from "@/lib/google/sync-state";
import {
  GoogleSyncStoreError,
  isGoogleSyncStoreConfigured,
  loadGoogleSyncState,
} from "@/lib/google/sync-store";
import { jsonError } from "@/lib/http";
import { proxyRateLimiter } from "@/lib/security/rate-limit";
import { readSessionFromCookies } from "@/lib/session-server";

export const dynamic = "force-dynamic";

/** Last Google Calendar sync result for the signed-in account. */
export async function GET() {
  const session = await readSessionFromCookies();
  if (!session) {
    return jsonError(401, "unauthorized", "Sign in to view Google sync status.");
  }
  if (session.demo || !session.googleCalendarAccessToken || !session.account) {
    return jsonError(
      401,
      "reauth_required",
      "Connect Google Calendar in Settings to sync planned training.",
    );
  }

  const limit = proxyRateLimiter.check(session.sid);
  if (!limit.allowed) {
    return jsonError(
      429,
      "rate_limited",
      "Too many requests. Wait a minute, then try again.",
      { headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  let storeReady = isGoogleSyncStoreConfigured();
  let status: GoogleSyncPublicStatus | null = null;
  if (storeReady) {
    try {
      const state = await loadGoogleSyncState(session.account.id);
      status = state ? publicGoogleSyncStatus(state) : null;
    } catch (error) {
      if (
        error instanceof GoogleSyncStoreError &&
        error.code === "google_sync_store_not_ready"
      ) {
        storeReady = false;
      } else if (error instanceof GoogleSyncStoreError) {
        return jsonError(error.status, error.code, error.message);
      } else {
        return jsonError(
          502,
          "google_sync_store_error",
          "Could not read Google sync history. Try again.",
        );
      }
    }
  }

  return noStoreJson({
    ok: true,
    storeReady,
    status,
    calendarId: getGoogleCalendarId(session),
    timeZone: getGoogleTimeZone(session),
  });
}
