"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  CALENDAR_STATE_STORAGE_KEY,
  COACH_CALENDAR_STATE_STORAGE_KEY,
  DEFAULT_CALENDAR_STATE,
  calendarStateStorageKey,
  parseCalendarState,
  type CalendarState,
  type CalendarStateScope,
} from "@/lib/calendar-state";

const LOCAL_CHANGE_EVENT = "mytempo:calendar-state-changed";

type ScopeStore = {
  cachedRaw: string | null | undefined;
  cachedState: CalendarState;
  storageUnavailable: boolean;
};

const STORES: Record<CalendarStateScope, ScopeStore> = {
  athlete: {
    cachedRaw: undefined,
    cachedState: { ...DEFAULT_CALENDAR_STATE },
    storageUnavailable: false,
  },
  coach: {
    cachedRaw: undefined,
    cachedState: { ...DEFAULT_CALENDAR_STATE },
    storageUnavailable: false,
  },
};

const listeners = new Set<() => void>();

function notify() {
  for (const listener of [...listeners]) listener();
}

function getSnapshot(scope: CalendarStateScope): CalendarState {
  const store = STORES[scope];
  if (store.storageUnavailable) return store.cachedState;
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(calendarStateStorageKey(scope));
  } catch {
    store.storageUnavailable = true;
    return store.cachedState;
  }
  if (raw !== store.cachedRaw) {
    store.cachedRaw = raw;
    store.cachedState = parseCalendarState(raw);
  }
  return store.cachedState;
}

function getServerSnapshot(): CalendarState {
  return DEFAULT_CALENDAR_STATE;
}

const SNAPSHOTS: Record<CalendarStateScope, () => CalendarState> = {
  athlete: () => getSnapshot("athlete"),
  coach: () => getSnapshot("coach"),
};

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (
      event.key !== null &&
      event.key !== CALENDAR_STATE_STORAGE_KEY &&
      event.key !== COACH_CALENDAR_STATE_STORAGE_KEY
    ) {
      return;
    }
    STORES.athlete.cachedRaw = undefined;
    STORES.coach.cachedRaw = undefined;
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

function writeState(scope: CalendarStateScope, next: CalendarState): void {
  const store = STORES[scope];
  store.cachedState = next;
  try {
    const raw = JSON.stringify(next);
    window.localStorage.setItem(calendarStateStorageKey(scope), raw);
    store.cachedRaw = raw;
    store.storageUnavailable = false;
  } catch {
    store.storageUnavailable = true;
  }
  window.dispatchEvent(new Event(LOCAL_CHANGE_EVENT));
  notify();
}

/**
 * Calendar navigation state saved on this device. The chosen month, day, and
 * view stay the same when you come back to the calendar or reload the page.
 * The coach calendar uses its own saved copy so it does not replace the
 * athlete calendar's month and view.
 */
export function useCalendarState(scope: CalendarStateScope = "athlete") {
  const state = useSyncExternalStore(
    subscribe,
    SNAPSHOTS[scope],
    getServerSnapshot,
  );

  const setState = useCallback(
    (patch: Partial<CalendarState>) => {
      writeState(scope, { ...getSnapshot(scope), ...patch });
    },
    [scope],
  );

  return { state, setState };
}
