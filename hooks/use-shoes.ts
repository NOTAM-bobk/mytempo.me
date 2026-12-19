"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { useActivitiesRange } from "@/hooks/use-activities";
import { useTodayKey } from "@/hooks/use-today-key";
import { addDays } from "@/lib/date-keys";
import {
  DEFAULT_SHOES_STATE,
  SHOES_STORAGE_KEY,
  createShoeId,
  isRunActivity,
  parseShoesState,
  type Shoe,
  type ShoeInput,
  type ShoesState,
} from "@/lib/shoes";

const LOCAL_CHANGE_EVENT = "mytempo:shoes-changed";

let cachedRaw: string | null | undefined;
let cachedState: ShoesState = DEFAULT_SHOES_STATE;
let storageUnavailable = false;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of [...listeners]) listener();
}

function getSnapshot(): ShoesState {
  if (storageUnavailable) return cachedState;
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(SHOES_STORAGE_KEY);
  } catch {
    storageUnavailable = true;
    return cachedState;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedState = parseShoesState(raw);
  }
  return cachedState;
}

function getServerSnapshot(): ShoesState {
  return DEFAULT_SHOES_STATE;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== null && event.key !== SHOES_STORAGE_KEY) return;
    cachedRaw = undefined;
    notify();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function writeState(next: ShoesState): void {
  cachedState = next;
  cachedRaw = JSON.stringify(next);
  try {
    window.localStorage.setItem(SHOES_STORAGE_KEY, cachedRaw);
    storageUnavailable = false;
  } catch {
    storageUnavailable = true;
  }
  window.dispatchEvent(new Event(LOCAL_CHANGE_EVENT));
  notify();
}

/**
 * Shoe tracker state in this browser: shoes, manual activity overrides, and
 * helpers to add, edit, delete, and assign shoes.
 */
export function useShoes() {
  const state = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const addShoe = useCallback((input: ShoeInput): Shoe => {
    const shoe: Shoe = {
      ...input,
      id: createShoeId(),
      createdAt: new Date().toISOString(),
    };
    const current = getSnapshot();
    writeState({ ...current, shoes: [...current.shoes, shoe] });
    return shoe;
  }, []);

  const updateShoe = useCallback((id: string, input: ShoeInput) => {
    const current = getSnapshot();
    writeState({
      ...current,
      shoes: current.shoes.map((shoe) =>
        shoe.id === id ? { ...shoe, ...input } : shoe,
      ),
    });
  }, []);

  const deleteShoe = useCallback((id: string) => {
    const current = getSnapshot();
    const assignments: Record<string, string> = {};
    for (const [activityId, shoeId] of Object.entries(current.assignments)) {
      if (shoeId === id) continue;
      assignments[activityId] = shoeId;
    }
    writeState({
      shoes: current.shoes.filter((shoe) => shoe.id !== id),
      assignments,
    });
  }, []);

  /**
   * Set a manual shoe for one activity. Pass undefined to return to automatic
   * matching, null to force no shoe, or a shoe id to assign it.
   */
  const setActivityShoe = useCallback(
    (activityId: string, shoeId: string | null | undefined) => {
      const current = getSnapshot();
      const assignments = { ...current.assignments };
      if (shoeId === undefined) delete assignments[activityId];
      else if (shoeId === null) assignments[activityId] = "";
      else assignments[activityId] = shoeId;
      writeState({ ...current, assignments });
    },
    [],
  );

  return { state, addShoe, updateShoe, deleteShoe, setActivityShoe };
}

/** Running activities from the last year, newest first. */
export function useRecentRunActivities(enabled = true, days = 365) {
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
      (query.data ?? [])
        .filter(isRunActivity)
        .sort((a, b) =>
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
