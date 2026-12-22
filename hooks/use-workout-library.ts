"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { WorkoutFormValues } from "@/lib/garmin-mcp/workout-spec";
import {
  WORKOUT_LIBRARY_STORAGE_KEY,
  createWorkoutLibraryEntry,
  parseWorkoutLibrary,
  serializeWorkoutLibrary,
  type WorkoutLibraryEntry,
} from "@/lib/workout-library";

const LOCAL_CHANGE_EVENT = "zone2:workout-library-changed";
const EMPTY_LIBRARY: WorkoutLibraryEntry[] = [];

let cachedRaw: string | null | undefined;
let cachedEntries: WorkoutLibraryEntry[] = EMPTY_LIBRARY;
let storageUnavailable = false;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of [...listeners]) listener();
}

function getSnapshot(): WorkoutLibraryEntry[] {
  if (storageUnavailable) return cachedEntries;
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(WORKOUT_LIBRARY_STORAGE_KEY);
  } catch {
    storageUnavailable = true;
    return cachedEntries;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedEntries = parseWorkoutLibrary(raw);
  }
  return cachedEntries;
}

function getServerSnapshot(): WorkoutLibraryEntry[] {
  return EMPTY_LIBRARY;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== null && event.key !== WORKOUT_LIBRARY_STORAGE_KEY) {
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

function writeEntries(next: WorkoutLibraryEntry[]): void {
  cachedEntries = next;
  try {
    const raw = serializeWorkoutLibrary(next);
    window.localStorage.setItem(WORKOUT_LIBRARY_STORAGE_KEY, raw);
    cachedRaw = raw;
    storageUnavailable = false;
  } catch {
    storageUnavailable = true;
  }
  window.dispatchEvent(new Event(LOCAL_CHANGE_EVENT));
  notify();
}

function newEntryId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `workout:${crypto.randomUUID()}`;
  }
  return `workout:${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 10)}`;
}

/** Saved workouts stored on this device. */
export function useWorkoutLibrary() {
  const entries = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const saveWorkout = useCallback((form: WorkoutFormValues) => {
    const entry = createWorkoutLibraryEntry(form, {
      id: newEntryId(),
      now: new Date().toISOString(),
    });
    writeEntries([entry, ...getSnapshot()]);
    return entry;
  }, []);

  const removeWorkout = useCallback((id: string) => {
    writeEntries(getSnapshot().filter((entry) => entry.id !== id));
  }, []);

  return { entries, saveWorkout, removeWorkout };
}
