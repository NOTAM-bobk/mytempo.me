"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { useActivitiesRange } from "@/hooks/use-activities";
import { useTodayKey } from "@/hooks/use-today-key";
import { addDays } from "@/lib/date-keys";
import {
  DEFAULT_GEAR_STATE,
  GEAR_STORAGE_KEY,
  LEGACY_SHOES_STORAGE_KEY,
  addGearToState,
  assignGearInState,
  createGear,
  migrateLegacyShoesState,
  parseGearState,
  removeGearFromState,
  updateGearInState,
  type Gear,
  type GearInput,
  type GearState,
} from "@/lib/gear";

let cachedKey: string | undefined;
let cachedState: GearState = DEFAULT_GEAR_STATE;
let storageUnavailable = false;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of [...listeners]) listener();
}

function getSnapshot(): GearState {
  if (storageUnavailable) return cachedState;
  let raw: string | null;
  let legacy: string | null = null;
  try {
    raw = window.localStorage.getItem(GEAR_STORAGE_KEY);
    if (raw === null) {
      legacy = window.localStorage.getItem(LEGACY_SHOES_STORAGE_KEY);
    }
  } catch {
    storageUnavailable = true;
    return cachedState;
  }
  const key =
    raw !== null ? `v2:${raw}` : legacy !== null ? `v1:${legacy}` : "empty";
  if (key !== cachedKey) {
    cachedKey = key;
    cachedState =
      raw !== null
        ? parseGearState(raw)
        : legacy !== null
          ? migrateLegacyShoesState(legacy)
          : DEFAULT_GEAR_STATE;
  }
  return cachedState;
}

function getServerSnapshot(): GearState {
  return DEFAULT_GEAR_STATE;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (
      event.key !== null &&
      event.key !== GEAR_STORAGE_KEY &&
      event.key !== LEGACY_SHOES_STORAGE_KEY
    ) {
      return;
    }
    cachedKey = undefined;
    notify();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function writeState(next: GearState): void {
  const raw = JSON.stringify(next);
  cachedState = next;
  cachedKey = `v2:${raw}`;
  try {
    window.localStorage.setItem(GEAR_STORAGE_KEY, raw);
    // Old shoe data has moved into the gear store; do not let it come back.
    window.localStorage.removeItem(LEGACY_SHOES_STORAGE_KEY);
    storageUnavailable = false;
  } catch {
    storageUnavailable = true;
  }
  notify();
}

/**
 * Gear tracker state in this browser: shoes, bikes, and other gear, plus
 * manual activity choices and helpers to add, edit, delete, and assign gear.
 */
export function useGear() {
  const state = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const addGear = useCallback((input: GearInput): Gear => {
    const item = createGear(input, new Date().toISOString());
    writeState(addGearToState(getSnapshot(), item));
    return item;
  }, []);

  const updateGear = useCallback((id: string, input: GearInput) => {
    writeState(updateGearInState(getSnapshot(), id, input));
  }, []);

  const deleteGear = useCallback((id: string) => {
    writeState(removeGearFromState(getSnapshot(), id));
  }, []);

  /**
   * Set the manual gear for one activity. Pass undefined to return to
   * automatic rules, an empty list to use no gear, or one or more ids.
   */
  const setActivityGear = useCallback(
    (activityId: string, gearIds: string[] | undefined) => {
      writeState(assignGearInState(getSnapshot(), activityId, gearIds));
    },
    [],
  );

  return { state, addGear, updateGear, deleteGear, setActivityGear };
}

/** Activities from the last year, newest first, for gear matching and recent lists. */
export function useRecentGearActivities(enabled = true, days = 365) {
  const todayKey = useTodayKey();
  const range = useMemo(
    () =>
      enabled && todayKey
        ? { from: addDays(todayKey, -(days - 1)), to: todayKey }
        : null,
    [enabled, todayKey, days],
  );
  const query = useActivitiesRange(range);
  const activities = useMemo(
    () =>
      [...(query.data ?? [])].sort((a, b) =>
        (b.startDateLocal ?? b.startDate ?? "").localeCompare(
          a.startDateLocal ?? a.startDate ?? "",
        ),
      ),
    [query.data],
  );
  return {
    activities,
    isPending: query.isPending,
    isError: query.isError,
    error: query.error,
    isFetching: query.isFetching,
    refetch: query.refetch,
  };
}
