import {
  openConnectionKeys,
  saveStoredConnectionKeys,
  type ConnectionKeys,
} from "@/lib/account/connections";
import { listAccountConnections } from "@/lib/account/supabase";
import { addDays } from "@/lib/date-keys";
import { googleProxyFailure } from "./errors";
import { proxyFailure } from "@/lib/intervals/errors";
import { IntervalsRequestError } from "@/lib/intervals/server";
import { dateKeyInTimeZone } from "./calendar";
import {
  ensureGoogleTokens,
  googleConnectionFromKeys,
} from "./session";
import {
  normalizeGoogleTimeZone,
} from "./shared";
import {
  recordGoogleSyncFailure,
  syncPlannedTrainingToGoogle,
} from "./sync";
import { loadGoogleSyncSourceEvents } from "./sync-source";
import {
  isGoogleSyncStoreConfigured,
  loadGoogleSyncState,
  saveGoogleSyncState,
  GoogleSyncStoreError,
} from "./sync-store";
import type { GoogleSyncState } from "./sync-state";

const BACKGROUND_INTERVAL_MS = 22 * 60 * 60 * 1_000;
const MAX_ACCOUNTS_PER_RUN = 50;
const RUN_BUDGET_MS = 45_000;

export type GoogleBackgroundResult = {
  accounts: number;
  synced: number;
  skipped: number;
  errors: number;
};

function safeErrorMessage(error: unknown): string {
  if (error instanceof IntervalsRequestError) {
    return proxyFailure(error).message;
  }
  if (
    error instanceof Error &&
    (error.name === "AccountStoreError" || error.name === "CoachStoreError")
  ) {
    return error.message;
  }
  const failure = googleProxyFailure(error);
  return failure.code === "internal_error"
    ? "Could not read planned training or reach Google. Try again."
    : failure.message;
}

function withoutCalendarKeys(keys: ConnectionKeys): ConnectionKeys {
  const next: ConnectionKeys = { ...keys };
  delete next.googleCalendarAccessToken;
  delete next.googleCalendarRefreshToken;
  delete next.googleCalendarExpiresAt;
  delete next.googleCalendarConnectedAt;
  delete next.googleCalendarId;
  delete next.googleTimeZone;
  return next;
}

/**
 * Hourly background check: sync planned training for Google Calendar
 * accounts saved to the zone2 account store, at most once per day per
 * account. Accounts without a stored time zone are skipped until the person
 * opens the calendar or syncs once in the browser.
 */
export async function runGoogleBackgroundSync(options: {
  nowMs?: number;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
} = {}): Promise<GoogleBackgroundResult> {
  if (!isGoogleSyncStoreConfigured()) {
    throw new GoogleSyncStoreError(
      503,
      "google_sync_not_configured",
      "Google sync history storage is not configured on this deployment.",
    );
  }
  const nowMs = options.nowMs ?? Date.now();
  const startedAt = Date.now();
  const result: GoogleBackgroundResult = {
    accounts: 0,
    synced: 0,
    skipped: 0,
    errors: 0,
  };

  const rows = await listAccountConnections(MAX_ACCOUNTS_PER_RUN);
  for (const row of rows) {
    if (Date.now() - startedAt > RUN_BUDGET_MS) break;
    const keys = await openConnectionKeys(row.ciphertext).catch(() => null);
    if (!keys?.googleCalendarRefreshToken) continue;
    result.accounts += 1;

    const timeZone = normalizeGoogleTimeZone(keys.googleTimeZone);
    if (!timeZone) {
      result.skipped += 1;
      continue;
    }

    let state: GoogleSyncState | null;
    try {
      state = await loadGoogleSyncState(row.accountId);
    } catch (error) {
      if (
        error instanceof GoogleSyncStoreError &&
        error.code === "google_sync_store_not_ready"
      ) {
        throw error;
      }
      result.errors += 1;
      continue;
    }

    if (state?.lastBackgroundAt) {
      const last = Date.parse(state.lastBackgroundAt);
      if (
        Number.isFinite(last) &&
        nowMs >= last &&
        nowMs - last < BACKGROUND_INTERVAL_MS
      ) {
        result.skipped += 1;
        continue;
      }
    }

    const connection = googleConnectionFromKeys(keys, "calendar");
    if (!connection) {
      result.skipped += 1;
      continue;
    }

    let accessToken: string;
    let refreshed: {
      accessToken: string;
      refreshToken: string;
      expiresAt: number;
    } | null = null;
    try {
      const ensured = await ensureGoogleTokens(connection, {
        fetchImpl: options.fetchImpl,
      });
      accessToken = ensured.accessToken;
      refreshed = ensured.refreshed;
    } catch (error) {
      result.errors += 1;
      await recordGoogleSyncFailure(row.accountId, safeErrorMessage(error), {
        at: nowMs,
        background: true,
      }).catch(() => undefined);
      const rejected =
        error instanceof Error &&
        "kind" in error &&
        (error as { kind?: unknown }).kind === "unauthorized";
      if (rejected) {
        await saveStoredConnectionKeys(row.accountId, withoutCalendarKeys(keys)).catch(
          () => undefined,
        );
      }
      continue;
    }

    if (refreshed) {
      await saveStoredConnectionKeys(row.accountId, {
        ...keys,
        googleCalendarAccessToken: refreshed.accessToken,
        googleCalendarRefreshToken: refreshed.refreshToken,
        googleCalendarExpiresAt: refreshed.expiresAt,
      }).catch(() => undefined);
    }

    const today = dateKeyInTimeZone(nowMs, timeZone);
    const range = { from: addDays(today, -1), to: addDays(today, 30) };
    const sourceRange = { from: addDays(range.from, -1), to: addDays(range.to, 1) };
    try {
      const sourceEvents = await loadGoogleSyncSourceEvents(
        {
          accountId: row.accountId,
          apiKey: keys.apiKey,
          athleteId: keys.athleteId,
        },
        sourceRange,
        options.signal,
      );
      const loadedState = state;
      await syncPlannedTrainingToGoogle({
        accountId: row.accountId,
        accessToken,
        calendarId: keys.googleCalendarId,
        range,
        timeZone,
        sourceEvents,
        trigger: "background",
        signal: options.signal,
        fetchImpl: options.fetchImpl,
        nowMs,
        store: {
          loadState: async () => loadedState,
          saveState: saveGoogleSyncState,
        },
      });
      result.synced += 1;
    } catch (error) {
      result.errors += 1;
      await recordGoogleSyncFailure(
        row.accountId,
        safeErrorMessage(error),
        { at: nowMs, background: true },
      ).catch(() => undefined);
    }
  }
  return result;
}
