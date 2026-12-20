"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  CALENDAR_STATE_STORAGE_KEY,
  DEFAULT_CALENDAR_STATE,
  parseCalendarState,
  type CalendarState,
} from "@/lib/calendar-state";

const LOCAL_CHANGE_EVENT = "mytempo:calendar-state-changed";

let cachedRaw: string | null | undefined;
let cachedState: CalendarState = { ...DEFAULT_CALENDAR_STATE };
let storageUnavailable = false;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of [...listeners]) listener();
}

function getSnapshot(): CalendarState {
  if (storageUnavailable) return cachedState;
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(CALENDAR_STATE_STORAGE_KEY);
  } catch {
    storageUnavailable = true;
    return cachedState;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedState = parseCalendarState(raw);
  }
  return cachedState;
}

function getServerSnapshot(): CalendarState {
  return DEFAULT_CALENDAR_STATE;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== null && event.key !== CALENDAR_STATE_STORAGE_KEY) return;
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

function writeState(next: CalendarState): void {
  cachedState = next;
  try {
    const raw = JSON.stringify(next);
    window.localStorage.setItem(CALENDAR_STATE_STORAGE_KEY, raw);
    cachedRaw = raw;
    storageUnavailable = false;
  } catch {
    storageUnavailable = true;
  }
  window.dispatchEvent(new Event(LOCAL_CHANGE_EVENT));
  notify();
}

/**
 * Calendar navigation state saved on this device. The chosen month, day, and
 * view stay the same when you come back to the calendar or reload the page.
 */
export function useCalendarState() {
  const state = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const setState = useCallback((patch: Partial<CalendarState>) => {
    writeState({ ...getSnapshot(), ...patch });
  }, []);

  return { state, setState };
}
