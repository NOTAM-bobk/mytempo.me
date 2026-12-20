"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import {
  applyLedger,
  defaultProgressState,
  mergeDetectedLedger,
  parseProgressState,
  PROGRESS_STORAGE_KEY,
  serializeProgressState,
  type ProgressLedgerState,
} from "@/lib/progress/ledger";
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

/**
 * Device-local Progress ledger. Reads once from localStorage, keeps badge and
 * PR unlock dates when data leaves the fetch window, and stores the active
 * quest. Nothing leaves the device.
 */
export function useProgressLedger({
  achievements,
  detectedPrs,
  enabled,
}: {
  achievements: readonly Achievement[];
  detectedPrs: readonly SilentPr[];
  enabled: boolean;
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

  // Persist newly detected badges and PRs once hydration is done. The store
  // write is an external-system update, so no local state is set here.
  useEffect(() => {
    if (!enabled || !hydrated || merged === stored) return;
    writeStoredState(merged);
  }, [enabled, hydrated, merged, stored]);

  const setQuest = useCallback(
    (quest: QuestRecord) => {
      writeStoredState({ ...merged, quest });
    },
    [merged],
  );
  const clearQuest = useCallback(() => {
    if (merged.quest === null) return;
    writeStoredState({ ...merged, quest: null });
  }, [merged]);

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
      const result = purchaseBadge(merged, badgeId, totalXp);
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
        ...merged,
        spentXp: result.state.spentXp,
        ownedBadgeIds: result.state.ownedBadgeIds,
        equippedBadgeId: result.state.equippedBadgeId,
      });
      return { ok: true };
    },
    [merged],
  );

  const equipBadge = useCallback(
    (
      badgeId: string | null,
    ): { ok: true } | { ok: false; reason: BadgeEquipFailure } => {
      const result = applyEquipBadge(merged, badgeId);
      if (!result.ok) return { ok: false, reason: result.reason };
      if (result.state !== merged) {
        writeStoredState({
          ...merged,
          equippedBadgeId: result.state.equippedBadgeId,
        });
      }
      return { ok: true };
    },
    [merged],
  );

  const applied = useMemo(
    () => applyLedger(achievements, detectedPrs, merged),
    [achievements, detectedPrs, merged],
  );

  return {
    state: merged,
    ready: hydrated,
    appliedAchievements: applied.achievements,
    appliedPrs: applied.prs,
    setQuest,
    clearQuest,
    buyBadge,
    equipBadge,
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
