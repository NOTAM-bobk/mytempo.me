import { isValidDateKey, type DateKey } from "@/lib/date-keys";

/**
 * Sync history shown in Settings and used by the conflict rules.
 *
 * Client-safe: no server imports. Plan IDs are stored only as SHA-256 tags.
 * Entries hold Google event IDs, content fingerprints, and dates; never
 * event titles, notes, or training details.
 */

export const GOOGLE_SYNC_MAX_PUSHED = 400;
export const GOOGLE_SYNC_MAX_DISMISSED = 200;

export type GoogleSyncTrigger = "browser" | "background";

export type GoogleSyncCounts = {
  pushed: number;
  updated: number;
  removed: number;
  kept: number;
  skipped: number;
  unchanged: number;
};

export type GoogleSyncRange = { from: DateKey; to: DateKey };

export type GoogleSyncSnapshot = {
  eventId: string;
  digest: string;
  day: DateKey;
  at: number;
};

export type GoogleSyncDismissal = {
  digest: string;
  day: DateKey;
  at: number;
};

export type GoogleSyncState = {
  v: 1;
  lastSyncedAt: string | null;
  lastAttemptAt: string | null;
  lastTrigger: GoogleSyncTrigger | null;
  lastRange: GoogleSyncRange | null;
  lastResult: GoogleSyncCounts | null;
  lastError: string | null;
  lastBackgroundAt: string | null;
  /** Hashed plan key -> last Google copy that zone2.fyi wrote. */
  pushed: Record<string, GoogleSyncSnapshot>;
  /** Hashed plan key -> content the person removed in Google Calendar. */
  dismissed: Record<string, GoogleSyncDismissal>;
};

export type GoogleSyncPublicStatus = {
  lastSyncedAt: string | null;
  lastAttemptAt: string | null;
  lastTrigger: GoogleSyncTrigger | null;
  lastRange: GoogleSyncRange | null;
  lastResult: GoogleSyncCounts | null;
  lastError: string | null;
};

const KEY_PATTERN = /^[0-9a-f]{24}$/;
const DIGEST_PATTERN = /^[0-9a-f]{24}$/;
const COUNT_KEYS: readonly (keyof GoogleSyncCounts)[] = [
  "pushed",
  "updated",
  "removed",
  "kept",
  "skipped",
  "unchanged",
];

export function emptyGoogleSyncState(): GoogleSyncState {
  return {
    v: 1,
    lastSyncedAt: null,
    lastAttemptAt: null,
    lastTrigger: null,
    lastRange: null,
    lastResult: null,
    lastError: null,
    lastBackgroundAt: null,
    pushed: {},
    dismissed: {},
  };
}

export function emptyGoogleSyncCounts(): GoogleSyncCounts {
  return { pushed: 0, updated: 0, removed: 0, kept: 0, skipped: 0, unchanged: 0 };
}

function parseIso(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 40) return null;
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString();
}

function parseRange(value: unknown): GoogleSyncRange | null {
  if (!value || typeof value !== "object") return null;
  const record = value as { from?: unknown; to?: unknown };
  if (
    typeof record.from !== "string" ||
    typeof record.to !== "string" ||
    !isValidDateKey(record.from) ||
    !isValidDateKey(record.to) ||
    record.from > record.to
  ) {
    return null;
  }
  return { from: record.from, to: record.to };
}

function parseCounts(value: unknown): GoogleSyncCounts | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const counts = emptyGoogleSyncCounts();
  let sawAny = false;
  for (const key of COUNT_KEYS) {
    const raw = record[key];
    if (raw === undefined) continue;
    if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
    counts[key] = Math.min(10_000, Math.max(0, Math.trunc(raw)));
    sawAny = true;
  }
  return sawAny ? counts : null;
}

function parseAt(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0
    ? value
    : null;
}

function parseDay(value: unknown): DateKey | null {
  return typeof value === "string" && isValidDateKey(value) ? value : null;
}

function parsePushed(value: unknown): Record<string, GoogleSyncSnapshot> {
  const result: Record<string, GoogleSyncSnapshot> = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return result;
  for (const [key, entry] of Object.entries(value)) {
    if (!KEY_PATTERN.test(key)) continue;
    if (!entry || typeof entry !== "object") continue;
    const record = entry as Record<string, unknown>;
    const eventId =
      typeof record.eventId === "string" &&
      record.eventId.length >= 1 &&
      record.eventId.length <= 1_024
        ? record.eventId
        : null;
    const digest =
      typeof record.digest === "string" && DIGEST_PATTERN.test(record.digest)
        ? record.digest
        : null;
    const day = parseDay(record.day);
    const at = parseAt(record.at);
    if (!eventId || !digest || !day || at === null) continue;
    result[key] = { eventId, digest, day, at };
  }
  return result;
}

function parseDismissed(value: unknown): Record<string, GoogleSyncDismissal> {
  const result: Record<string, GoogleSyncDismissal> = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return result;
  for (const [key, entry] of Object.entries(value)) {
    if (!KEY_PATTERN.test(key)) continue;
    if (!entry || typeof entry !== "object") continue;
    const record = entry as Record<string, unknown>;
    const digest =
      typeof record.digest === "string" && DIGEST_PATTERN.test(record.digest)
        ? record.digest
        : null;
    const day = parseDay(record.day);
    const at = parseAt(record.at);
    if (!digest || !day || at === null) continue;
    result[key] = { digest, day, at };
  }
  return result;
}

/** Allowlist stored sync history. Unreadable fields fall back to empty. */
export function parseGoogleSyncState(value: unknown): GoogleSyncState {
  const base = emptyGoogleSyncState();
  if (!value || typeof value !== "object" || Array.isArray(value)) return base;
  const raw = value as Record<string, unknown>;
  return {
    v: 1,
    lastSyncedAt: parseIso(raw.lastSyncedAt),
    lastAttemptAt: parseIso(raw.lastAttemptAt),
    lastTrigger:
      raw.lastTrigger === "browser" || raw.lastTrigger === "background"
        ? raw.lastTrigger
        : null,
    lastRange: parseRange(raw.lastRange),
    lastResult: parseCounts(raw.lastResult),
    lastError:
      typeof raw.lastError === "string" && raw.lastError.trim()
        ? raw.lastError.trim().slice(0, 300)
        : null,
    lastBackgroundAt: parseIso(raw.lastBackgroundAt),
    pushed: parsePushed(raw.pushed),
    dismissed: parseDismissed(raw.dismissed),
  };
}

/** Keep the newest entries so the stored state stays small. */
export function pruneGoogleSyncState(
  state: GoogleSyncState,
  maxPushed: number = GOOGLE_SYNC_MAX_PUSHED,
  maxDismissed: number = GOOGLE_SYNC_MAX_DISMISSED,
): GoogleSyncState {
  const keepRecent = <T extends { at: number }>(
    record: Record<string, T>,
    limit: number,
  ): Record<string, T> => {
    const entries = Object.entries(record).sort((a, b) => b[1].at - a[1].at);
    return Object.fromEntries(entries.slice(0, Math.max(0, limit)));
  };
  return {
    ...state,
    pushed: keepRecent(state.pushed, maxPushed),
    dismissed: keepRecent(state.dismissed, maxDismissed),
  };
}

export function withGoogleSyncSuccess(
  state: GoogleSyncState,
  input: {
    at: number;
    trigger: GoogleSyncTrigger;
    range: GoogleSyncRange;
    result: GoogleSyncCounts;
  },
): GoogleSyncState {
  const iso = new Date(input.at).toISOString();
  return {
    ...state,
    lastSyncedAt: iso,
    lastAttemptAt: iso,
    lastTrigger: input.trigger,
    lastRange: input.range,
    lastResult: { ...input.result },
    lastError: null,
    lastBackgroundAt:
      input.trigger === "background" ? iso : state.lastBackgroundAt,
  };
}

export function withGoogleSyncError(
  state: GoogleSyncState,
  input: { at: number; message: string; background?: boolean },
): GoogleSyncState {
  const iso = new Date(input.at).toISOString();
  return {
    ...state,
    lastAttemptAt: iso,
    lastError: input.message.trim().slice(0, 300) || "The last sync failed.",
    // A failed background attempt waits for the next daily slot instead of
    // retrying every hour.
    lastBackgroundAt: input.background === true ? iso : state.lastBackgroundAt,
  };
}

export function publicGoogleSyncStatus(
  state: GoogleSyncState,
): GoogleSyncPublicStatus {
  return {
    lastSyncedAt: state.lastSyncedAt,
    lastAttemptAt: state.lastAttemptAt,
    lastTrigger: state.lastTrigger,
    lastRange: state.lastRange,
    lastResult: state.lastResult,
    lastError: state.lastError,
  };
}

/** Short plain-language summary of one sync result. */
export function formatGoogleSyncResult(result: GoogleSyncCounts): string {
  const parts = [
    `Added ${result.pushed}, updated ${result.updated}, removed ${result.removed}.`,
  ];
  if (result.kept > 0) {
    parts.push(
      `Kept ${result.kept} ${
        result.kept === 1 ? "copy" : "copies"
      } you edited in Google Calendar.`,
    );
  }
  if (result.skipped > 0) {
    parts.push(
      `Skipped ${result.skipped} ${
        result.skipped === 1 ? "copy" : "copies"
      } you removed in Google Calendar.`,
    );
  }
  return parts.join(" ");
}
