"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { useFitnessActivities } from "@/hooks/use-fitness-data";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import {
  BRAIN_STORAGE_KEY,
  DEFAULT_BRAIN_STATE,
  addBrainEntry,
  buildBrainNodes,
  collectBrainFacts,
  createBrainEntry,
  parseBrainState,
  removeBrainEntry,
  setBrainPosition,
  updateBrainEntry,
  type BrainCategory,
  type BrainPosition,
  type BrainSource,
  type BrainState,
} from "@/lib/brain";
import type { DateRange } from "@/lib/calendar";
import { MIN_DATE_KEY } from "@/lib/date-keys";

const LOCAL_CHANGE_EVENT = "mytempo:athlete-brain-changed";

let cachedRaw: string | null | undefined;
let cachedState: BrainState = { ...DEFAULT_BRAIN_STATE };
let storageUnavailable = false;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of [...listeners]) listener();
}

function getSnapshot(): BrainState {
  if (storageUnavailable) return cachedState;
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(BRAIN_STORAGE_KEY);
  } catch {
    storageUnavailable = true;
    return cachedState;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedState = parseBrainState(raw);
  }
  return cachedState;
}

function getServerSnapshot(): BrainState {
  return DEFAULT_BRAIN_STATE;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== null && event.key !== BRAIN_STORAGE_KEY) return;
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

function writeState(next: BrainState): void {
  cachedState = next;
  try {
    const raw = JSON.stringify(next);
    window.localStorage.setItem(BRAIN_STORAGE_KEY, raw);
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
    return `note:${crypto.randomUUID()}`;
  }
  return `note:${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 10)}`;
}

/**
 * Athlete Brain state saved on this device: notes from the athlete and AI,
 * removed activity facts, and node positions.
 */
export function useAthleteBrain() {
  const state = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const addEntry = useCallback(
    (input: {
      title: string;
      detail: string;
      category: BrainCategory;
      source: BrainSource;
    }) => {
      const now = new Date().toISOString();
      const entry = createBrainEntry(input, { id: newEntryId(), now });
      writeState(addBrainEntry(getSnapshot(), entry));
      return entry;
    },
    [],
  );

  const updateEntry = useCallback(
    (
      id: string,
      patch: { title?: string; detail?: string; category?: BrainCategory },
    ) => {
      writeState(
        updateBrainEntry(getSnapshot(), id, patch, new Date().toISOString()),
      );
    },
    [],
  );

  const removeEntry = useCallback((id: string) => {
    writeState(removeBrainEntry(getSnapshot(), id));
  }, []);

  const setPosition = useCallback((id: string, position: BrainPosition) => {
    writeState(setBrainPosition(getSnapshot(), id, position));
  }, []);

  return { state, addEntry, updateEntry, removeEntry, setPosition };
}

/**
 * Every brain node: saved notes plus activity facts built from all-time
 * activities when intervals.icu is connected.
 */
export function useBrainNodes(intervalsConnected: boolean) {
  const todayKey = useTodayKey();
  const unitSystem = useUnitSystem();
  const brain = useAthleteBrain();
  const range = useMemo<DateRange | null>(
    () =>
      intervalsConnected && todayKey
        ? { from: MIN_DATE_KEY, to: todayKey }
        : null,
    [intervalsConnected, todayKey],
  );
  const activitiesQuery = useFitnessActivities(range);
  const facts = useMemo(
    () =>
      todayKey
        ? collectBrainFacts({
            activities: activitiesQuery.data ?? [],
            today: todayKey,
            unitSystem,
          })
        : [],
    [activitiesQuery.data, todayKey, unitSystem],
  );
  const nodes = useMemo(
    () => buildBrainNodes(brain.state, facts),
    [brain.state, facts],
  );
  const factsPending = range !== null && activitiesQuery.isPending;

  return { ...brain, nodes, factsPending };
}
