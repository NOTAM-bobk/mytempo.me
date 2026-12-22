"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import { useTodayKey } from "@/hooks/use-today-key";
import type { DateKey } from "@/lib/date-keys";
import type { ActivitySummary } from "@/lib/intervals/types";
import {
  applyLedger,
  defaultProgressState,
  mergeDetectedLedger,
  parseProgressState,
  PROGRESS_STORAGE_KEY,
  serializeProgressState,
  type ProgressLedgerState,
} from "@/lib/progress/ledger";
import {
  previewActivityStreak,
  purchaseStreakFreeze,
  syncLedgerActivityStreak,
  type StreakPurchaseFailure,
  type StreakState,
} from "@/lib/progress/streak";
import type { Achievement, QuestRecord, SilentPr } from "@/lib/progress/types";
import {
  equipBadge as applyEquipBadge,
  getAvatarBadge,
  purchaseBadge,
  type AvatarBadge,
  type AvatarBadgeId,
  type BadgeEquipFailure,
  type BadgePurchaseFailure,
} from "@/lib/progress/shop";

/* -------------------------------------------------------------------------- */
/* Device-local store                                                         */
/* -------------------------------------------------------------------------- */

const LOCAL_CHANGE_EVENT = "splitline:progress-changed";
const SERVER_STATE: ProgressLedgerState = defaultProgressState();

let cachedRaw: string | null | undefined;
let cachedState: ProgressLedgerState = SERVER_STATE;
let storageUnavailable = false;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of [...listeners]) listener();
}

function getStoredSnapshot(): ProgressLedgerState {
  if (storageUnavailable) return cachedState;

  let raw: string | null;
  try {
    raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
  } catch {
    storageUnavailable = true;
    return cachedState;
  }

  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedState = parseProgressState(raw);
  }
  return cachedState;
}

function getServerSnapshot(): ProgressLedgerState {
  return SERVER_STATE;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== null && event.key !== PROGRESS_STORAGE_KEY) return;
    cachedRaw = undefined;
    notify();
  };
  const onLocalChange = () => notify();
  window.addEventListener("storage", onStorage);
  window.addEventListener(LOCAL_CHANGE_EVENT, onLocalChange);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(LOCAL_CHANGE_EVENT, onLocalChange);
  };
}

function writeStoredState(next: ProgressLedgerState): void {
  cachedState = next;
  try {
    const raw = serializeProgressState(next);
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, raw);
    cachedRaw = raw;
    storageUnavailable = false;
  } catch {
    // Storage can be blocked (private mode, full quota). The session still
    // works in memory.
    storageUnavailable = true;
  }
  window.dispatchEvent(new Event(LOCAL_CHANGE_EVENT));
  notify();
}

function subscribeHydration(): () => void {
  return () => {};
}

function getHydratedSnapshot(): boolean {
  return true;
}

function getHydratedServerSnapshot(): boolean {
  return false;
}

export type StreakSyncInput = {
  activities: readonly ActivitySummary[];
  today: DateKey;
};

export type BuyStreakFreezeResult =
  | { ok: true }
  | {
      ok: false;
      reason: StreakPurchaseFailure;
      shortfall?: number;
    };

/**
 * Progress ledger. Reads from localStorage, keeps badge and PR unlock dates
 * when data leaves the fetch window, stores the active quest, and syncs the
 * activity streak when real activity data is available. Signed-in accounts
 * also save it to the zone2 backend through the account sync provider.
 */
export function useProgressLedger({
  achievements,
  detectedPrs,
  enabled,
  streakSync = null,
}: {
  achievements: readonly Achievement[];
  detectedPrs: readonly SilentPr[];
  enabled: boolean;
  streakSync?: StreakSyncInput | null;
}) {
  const stored = useSyncExternalStore(
    subscribe,
    getStoredSnapshot,
    getServerSnapshot,
  );
  const hydrated = useSyncExternalStore(
    subscribeHydration,
    getHydratedSnapshot,
    getHydratedServerSnapshot,
  );

  const merged = useMemo(
    () =>
      enabled ? mergeDetectedLedger(stored, achievements, detectedPrs) : stored,
    [achievements, detectedPrs, enabled, stored],
  );

  const synced = useMemo(() => {
    if (!enabled || !streakSync) return merged;
    return syncLedgerActivityStreak(
      merged,
      streakSync.activities,
      streakSync.today,
    );
  }, [enabled, merged, streakSync]);

  // Persist newly detected badges, PRs, and streak changes once hydration is
  // done. The store write is an external-system update, so no local state is
  // set here.
  useEffect(() => {
    if (!enabled || !hydrated || synced === stored) return;
    writeStoredState(synced);
  }, [enabled, hydrated, synced, stored]);

  const setQuest = useCallback(
    (quest: QuestRecord) => {
      writeStoredState({ ...synced, quest });
    },
    [synced],
  );
  const clearQuest = useCallback(() => {
    if (synced.quest === null) return;
    writeStoredState({ ...synced, quest: null });
  }, [synced]);

  const buyBadge = useCallback(
    (
      badgeId: string,
      totalXp: number,
    ):
      | { ok: true }
      | {
          ok: false;
          reason: BadgePurchaseFailure;
          shortfall?: number;
        } => {
      const result = purchaseBadge(synced, badgeId, totalXp);
      if (!result.ok) {
        return {
          ok: false,
          reason: result.reason,
          ...(result.shortfall !== undefined
            ? { shortfall: result.shortfall }
            : {}),
        };
      }
      writeStoredState({
        ...synced,
        spentXp: result.state.spentXp,
        ownedBadgeIds: result.state.ownedBadgeIds,
        equippedBadgeId: result.state.equippedBadgeId,
      });
      return { ok: true };
    },
    [synced],
  );

  const equipBadge = useCallback(
    (
      badgeId: string | null,
    ): { ok: true } | { ok: false; reason: BadgeEquipFailure } => {
      const result = applyEquipBadge(synced, badgeId);
      if (!result.ok) return { ok: false, reason: result.reason };
      if (result.state !== synced) {
        writeStoredState({
          ...synced,
          equippedBadgeId: result.state.equippedBadgeId,
        });
      }
      return { ok: true };
    },
    [synced],
  );

  const buyStreakFreeze = useCallback(
    (itemId: string, totalXp: number): BuyStreakFreezeResult => {
      const result = purchaseStreakFreeze(synced, itemId, totalXp);
      if (!result.ok) {
        return {
          ok: false,
          reason: result.reason,
          ...(result.shortfall !== undefined
            ? { shortfall: result.shortfall }
            : {}),
        };
      }
      writeStoredState({
        ...synced,
        spentXp: result.spentXp,
        streak: result.streak,
      });
      return { ok: true };
    },
    [synced],
  );

  const applied = useMemo(
    () => applyLedger(achievements, detectedPrs, synced),
    [achievements, detectedPrs, synced],
  );

  return {
    state: synced,
    ready: hydrated,
    appliedAchievements: applied.achievements,
    appliedPrs: applied.prs,
    setQuest,
    clearQuest,
    buyBadge,
    equipBadge,
    buyStreakFreeze,
  };
}

export type EquippedBadge = {
  badgeId: AvatarBadgeId | null;
  badge: AvatarBadge | null;
};

/**
 * Badge currently shown on the avatar. Reads the same device-local store as
 * the Progress ledger, so the top bar and account menu update as soon as a
 * badge is bought or equipped without loading Progress data.
 */
export function useEquippedBadge(): EquippedBadge {
  const stored = useSyncExternalStore(
    subscribe,
    getStoredSnapshot,
    getServerSnapshot,
  );
  const badge = getAvatarBadge(stored.equippedBadgeId);
  return { badgeId: badge?.id ?? null, badge };
}

export type ActivityStreakView = {
  streak: StreakState;
  /** Today's local date after hydration, or null during SSR. */
  today: DateKey | null;
  ready: boolean;
};

/**
 * Activity streak for the top bar. It previews finished-day rollovers (weekly
 * freezes, auto-used freezes, and a broken streak) from the device-local
 * ledger without waiting for Progress data. Progress writes the real state.
 */
export function useActivityStreak(): ActivityStreakView {
  const today = useTodayKey();
  const stored = useSyncExternalStore(
    subscribe,
    getStoredSnapshot,
    getServerSnapshot,
  );
  const streak = useMemo(
    () =>
      today
        ? previewActivityStreak(stored.streak, today)
        : stored.streak,
    [stored.streak, today],
  );
  return { streak, today, ready: today !== null };
}
