"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  IMPORTED_CALENDAR_STORAGE_KEY,
  parseStoredImportedCalendar,
  type ImportedCalendar,
} from "@/lib/calendar-import";

const LOCAL_CHANGE_EVENT = "mytempo:imported-calendar-changed";

let cachedRaw: string | null | undefined;
let cachedCalendar: ImportedCalendar | null = null;
let storageUnavailable = false;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of [...listeners]) listener();
}

function getSnapshot(): ImportedCalendar | null {
  if (storageUnavailable) return cachedCalendar;
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(IMPORTED_CALENDAR_STORAGE_KEY);
  } catch {
    storageUnavailable = true;
    return cachedCalendar;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedCalendar = parseStoredImportedCalendar(raw);
  }
  return cachedCalendar;
}

function getServerSnapshot(): ImportedCalendar | null {
  return null;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== null && event.key !== IMPORTED_CALENDAR_STORAGE_KEY) {
      return;
    }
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

function writeCalendar(next: ImportedCalendar | null): boolean {
  try {
    if (next) {
      const raw = JSON.stringify(next);
      window.localStorage.setItem(IMPORTED_CALENDAR_STORAGE_KEY, raw);
      cachedRaw = raw;
      cachedCalendar = next;
    } else {
      window.localStorage.removeItem(IMPORTED_CALENDAR_STORAGE_KEY);
      cachedRaw = null;
      cachedCalendar = null;
    }
    storageUnavailable = false;
    window.dispatchEvent(new Event(LOCAL_CHANGE_EVENT));
    notify();
    return true;
  } catch {
    return false;
  }
}

/**
 * An imported .ics calendar saved on this device. Imported dates show on the
 * calendar as read-only entries and can be removed at any time.
 */
export function useImportedCalendar() {
  const calendar = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const saveCalendar = useCallback((next: ImportedCalendar) => {
    const ok = writeCalendar(next);
    return ok
      ? ({ ok: true } as const)
      : ({
          ok: false,
          error:
            "The calendar could not be saved on this device. Device storage may be full.",
        } as const);
  }, []);

  const removeCalendar = useCallback(() => {
    writeCalendar(null);
  }, []);

  return { calendar, saveCalendar, removeCalendar };
}
