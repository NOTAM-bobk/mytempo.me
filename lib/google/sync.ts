import { addDays, isValidDateKey } from "@/lib/date-keys";
import type { CalendarEventSummary } from "@/lib/intervals/types";
import {
  googleCopyDigest,
  googleDesiredDigest,
  googleOwnerKey,
  googlePlanKey,
  googleTrainingCopyStartDay,
  MAX_GOOGLE_SYNC_EVENTS,
  selectPlannedTrainingEvents,
  siteEventToGoogleBody,
  withGoogleEventDigest,
  type GoogleTrainingEvent,
} from "./calendar";
import {
  createTrainingGoogleEvent,
  deleteTrainingGoogleEvent,
  GoogleApiError,
  listTrainingGoogleEvents,
  updateTrainingGoogleEvent,
} from "./server";
import {
  emptyGoogleSyncCounts,
  emptyGoogleSyncState,
  pruneGoogleSyncState,
  withGoogleSyncError,
  withGoogleSyncSuccess,
  type GoogleSyncCounts,
  type GoogleSyncRange,
  type GoogleSyncState,
  type GoogleSyncTrigger,
} from "./sync-state";
import {
  loadGoogleSyncState,
  saveGoogleSyncState,
} from "./sync-store";

export type GoogleSyncStore = {
  loadState: (accountId: string) => Promise<GoogleSyncState | null>;
  saveState: (accountId: string, state: GoogleSyncState) => Promise<void>;
};

const defaultStore: GoogleSyncStore = {
  loadState: loadGoogleSyncState,
  saveState: saveGoogleSyncState,
};

export type GoogleSyncParams = {
  accountId: string;
  accessToken: string;
  calendarId?: string;
  range: GoogleSyncRange;
  timeZone?: string | null;
  sourceEvents: readonly CalendarEventSummary[];
  trigger?: GoogleSyncTrigger;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  nowMs?: number;
  store?: GoogleSyncStore;
};

function cloneState(state: GoogleSyncState | null): GoogleSyncState {
  if (!state) return emptyGoogleSyncState();
  return {
    ...state,
    pushed: { ...state.pushed },
    dismissed: { ...state.dismissed },
  };
}

/**
 * Copy planned training to Google Calendar and remove copies for plans that
 * no longer exist.
 *
 * Edits and deletions made in Google Calendar are respected:
 * - A copy whose content no longer matches the fingerprint zone2.fyi wrote is
 *   never overwritten and is never removed by cleanup.
 * - A copy the person removed in Google Calendar is not added again while the
 *   planned session is unchanged. It is added again if the plan changes.
 *
 * Sync history is best effort: when the storage table is missing, sync still
 * works, without memory of past copies.
 */
export async function syncPlannedTrainingToGoogle(
  params: GoogleSyncParams,
): Promise<GoogleSyncCounts> {
  const trigger = params.trigger ?? "browser";
  const nowMs = params.nowMs ?? Date.now();
  const store = params.store ?? defaultStore;

  let loaded: GoogleSyncState | null = null;
  try {
    loaded = await store.loadState(params.accountId);
  } catch {
    loaded = null;
  }
  const next = cloneState(loaded);
  const counts = emptyGoogleSyncCounts();
  const owner = await googleOwnerKey(params.accountId);
  const sourceRange = {
    from: addDays(params.range.from, -1),
    to: addDays(params.range.to, 1),
  };
  const calendarOptions = {
    signal: params.signal,
    fetchImpl: params.fetchImpl,
    calendarId: params.calendarId,
  };

  const existing = (
    await listTrainingGoogleEvents(params.accessToken, params.range, calendarOptions)
  ).filter((item) => item.owner === owner);
  const byPlanId = new Map<string, GoogleTrainingEvent[]>();
  for (const item of existing) {
    const list = byPlanId.get(item.zone2EventId) ?? [];
    list.push(item);
    byPlanId.set(item.zone2EventId, list);
  }

  const planKeys = new Map<string, string>();
  const planKeyFor = async (planId: string): Promise<string> => {
    const cached = planKeys.get(planId);
    if (cached) return cached;
    const key = await googlePlanKey(planId);
    planKeys.set(planId, key);
    return key;
  };

  const copyDigests = new Map<string, string>();
  const digestFor = async (copy: GoogleTrainingEvent): Promise<string> => {
    const cached = copyDigests.get(copy.id);
    if (cached) return cached;
    const digest = await googleCopyDigest(copy);
    copyDigests.set(copy.id, digest);
    return digest;
  };
  const isEditedInGoogle = async (copy: GoogleTrainingEvent): Promise<boolean> =>
    copy.digest !== null && (await digestFor(copy)) !== copy.digest;

  const planned = selectPlannedTrainingEvents(params.sourceEvents).slice(
    0,
    MAX_GOOGLE_SYNC_EVENTS,
  );
  const plannedIds = new Set(planned.map((event) => event.id));
  let writes = 0;

  // Remove duplicates and copies for plans that are gone. A copy outside the
  // padded local source window belongs to another range (or time zone edge)
  // and stays until that range is synced.
  for (const [planId, copies] of byPlanId) {
    const planKey = await planKeyFor(planId);
    if (plannedIds.has(planId)) {
      for (const copy of copies.slice(1)) {
        if (writes >= MAX_GOOGLE_SYNC_EVENTS) break;
        if (await isEditedInGoogle(copy)) continue;
        await deleteTrainingGoogleEvent(
          params.accessToken,
          copy.id,
          calendarOptions,
        );
        writes += 1;
        counts.removed += 1;
        copyDigests.delete(copy.id);
      }
      continue;
    }

    for (const copy of copies) {
      if (await isEditedInGoogle(copy)) {
        counts.kept += 1;
        continue;
      }
      const startDay = googleTrainingCopyStartDay(copy);
      if (startDay < sourceRange.from || startDay > sourceRange.to) {
        counts.kept += 1;
        continue;
      }
      if (writes >= MAX_GOOGLE_SYNC_EVENTS) break;
      await deleteTrainingGoogleEvent(
        params.accessToken,
        copy.id,
        calendarOptions,
      );
      writes += 1;
      counts.removed += 1;
      copyDigests.delete(copy.id);
    }
    // The plan is gone: stop tracking its old copies.
    delete next.pushed[planKey];
    delete next.dismissed[planKey];
  }

  for (const event of planned) {
    const planKey = await planKeyFor(event.id);
    const rawDay = event.startDateLocal?.slice(0, 10) ?? "";
    const planDay = isValidDateKey(rawDay) ? rawDay : params.range.from;
    const desiredBase = siteEventToGoogleBody(
      event,
      params.timeZone ?? undefined,
      owner,
    );
    if (!desiredBase) continue;
    const desiredDigest = await googleDesiredDigest(desiredBase);
    const body = withGoogleEventDigest(desiredBase, desiredDigest);
    const current = byPlanId.get(event.id)?.[0];

    if (current) {
      if (await isEditedInGoogle(current)) {
        // The person changed this copy in Google Calendar. Keep their edit.
        counts.kept += 1;
        if (!next.pushed[planKey]) {
          next.pushed[planKey] = {
            eventId: current.id,
            digest: current.digest ?? desiredDigest,
            day: planDay,
            at: nowMs,
          };
        }
        delete next.dismissed[planKey];
        continue;
      }

      const currentDigest = await digestFor(current);
      if (currentDigest === desiredDigest) {
        if (current.digest !== desiredDigest) {
          // Copy written before fingerprints existed: attach one quietly.
          counts.unchanged += 1;
          if (writes < MAX_GOOGLE_SYNC_EVENTS) {
            try {
              await updateTrainingGoogleEvent(
                params.accessToken,
                current.id,
                body,
                calendarOptions,
              );
              writes += 1;
              next.pushed[planKey] = {
                eventId: current.id,
                digest: desiredDigest,
                day: planDay,
                at: nowMs,
              };
            } catch (error) {
              if (
                !(error instanceof GoogleApiError && error.kind === "not_found")
              ) {
                throw error;
              }
              const createdId = await createTrainingGoogleEvent(
                params.accessToken,
                body,
                calendarOptions,
              );
              writes += 1;
              counts.pushed += 1;
              next.pushed[planKey] = {
                eventId: createdId,
                digest: desiredDigest,
                day: planDay,
                at: nowMs,
              };
            }
          }
        } else {
          counts.unchanged += 1;
          next.pushed[planKey] = {
            eventId: current.id,
            digest: desiredDigest,
            day: planDay,
            at: nowMs,
          };
        }
        delete next.dismissed[planKey];
        continue;
      }

      if (writes >= MAX_GOOGLE_SYNC_EVENTS) continue;
      let eventId = current.id;
      let created = false;
      try {
        await updateTrainingGoogleEvent(
          params.accessToken,
          current.id,
          body,
          calendarOptions,
        );
      } catch (error) {
        if (error instanceof GoogleApiError && error.kind === "not_found") {
          eventId = await createTrainingGoogleEvent(
            params.accessToken,
            body,
            calendarOptions,
          );
          created = true;
        } else {
          throw error;
        }
      }
      writes += 1;
      if (created) counts.pushed += 1;
      else counts.updated += 1;
      next.pushed[planKey] = {
        eventId,
        digest: desiredDigest,
        day: planDay,
        at: nowMs,
      };
      delete next.dismissed[planKey];
      continue;
    }

    const dismissed = next.dismissed[planKey];
    if (dismissed && dismissed.digest === desiredDigest) {
      // The person removed this copy in Google Calendar. Leave it removed
      // until the planned session changes.
      counts.skipped += 1;
      continue;
    }
    delete next.dismissed[planKey];
    const previous = next.pushed[planKey];
    if (previous) {
      delete next.pushed[planKey];
      if (previous.digest === desiredDigest) {
        // The person removed this copy in Google Calendar and the planned
        // session is unchanged. Leave it removed.
        next.dismissed[planKey] = {
          digest: desiredDigest,
          day: planDay,
          at: nowMs,
        };
        counts.skipped += 1;
        continue;
      }
      // The plan changed or moved since the copy disappeared: add a fresh
      // copy below.
    }
    if (writes >= MAX_GOOGLE_SYNC_EVENTS) continue;
    const createdId = await createTrainingGoogleEvent(
      params.accessToken,
      body,
      calendarOptions,
    );
    writes += 1;
    counts.pushed += 1;
    next.pushed[planKey] = {
      eventId: createdId,
      digest: desiredDigest,
      day: planDay,
      at: nowMs,
    };
    delete next.dismissed[planKey];
  }

  const saved = pruneGoogleSyncState(
    withGoogleSyncSuccess(next, {
      at: nowMs,
      trigger,
      range: params.range,
      result: counts,
    }),
  );
  try {
    await store.saveState(params.accountId, saved);
  } catch {
    // Keep syncing even when history cannot be saved.
  }
  return counts;
}

/** Record a failed sync attempt in history (best effort). */
export async function recordGoogleSyncFailure(
  accountId: string,
  message: string,
  options: { at?: number; store?: GoogleSyncStore; background?: boolean } = {},
): Promise<void> {
  const store = options.store ?? defaultStore;
  try {
    const loaded = await store.loadState(accountId);
    const state = cloneState(loaded);
    const next = pruneGoogleSyncState(
      withGoogleSyncError(state, {
        at: options.at ?? Date.now(),
        message,
        background: options.background === true,
      }),
    );
    await store.saveState(accountId, next);
  } catch {
    // Sync history is optional.
  }
}

/** Start with empty history, for example after choosing a new calendar. */
export async function resetGoogleSyncHistory(
  accountId: string,
  store: GoogleSyncStore = defaultStore,
): Promise<void> {
  await store.saveState(accountId, emptyGoogleSyncState());
}
