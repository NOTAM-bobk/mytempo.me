"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import {
  MAX_SAVED_ACTIVITIES,
  SAVED_ACTIVITIES_STORAGE_KEY,
  parseSavedActivities,
  serializeSavedActivities,
  type SavedActivity,
  type SavedActivityDraft,
} from "@/lib/saved-activities";

const CHANGE_EVENT = "splitline:saved-activities-changed";

function subscribeSavedActivities(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

function readStoredSavedRaw(): string {
  try {
    return localStorage.getItem(SAVED_ACTIVITIES_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

function writeSavedActivities(next: readonly SavedActivity[]): boolean {
  try {
    localStorage.setItem(
      SAVED_ACTIVITIES_STORAGE_KEY,
      serializeSavedActivities(next),
    );
    window.dispatchEvent(new Event(CHANGE_EVENT));
    return true;
  } catch {
    return false;
  }
}

/** Saved activity snapshots from this browser's localStorage. */
export function useSavedActivities() {
  const raw = useSyncExternalStore(
    subscribeSavedActivities,
    readStoredSavedRaw,
    () => "",
  );
  const saved = useMemo<SavedActivity[]>(
    () => parseSavedActivities(raw || null),
    [raw],
  );

  const isSaved = useCallback(
    (id: string) => saved.some((item) => item.id === id),
    [saved],
  );

  const toggle = useCallback((draft: SavedActivityDraft) => {
    const current = parseSavedActivities(readStoredSavedRaw() || null);
    const exists = current.some((item) => item.id === draft.id);
    const next = exists
      ? current.filter((item) => item.id !== draft.id)
      : [
          { ...draft, savedAt: new Date().toISOString() },
          ...current,
        ].slice(0, MAX_SAVED_ACTIVITIES);
    return writeSavedActivities(next);
  }, []);

  const remove = useCallback((id: string) => {
    const current = parseSavedActivities(readStoredSavedRaw() || null);
    return writeSavedActivities(
      current.filter((item) => item.id !== id),
    );
  }, []);

  return { saved, isSaved, toggle, remove };
}
