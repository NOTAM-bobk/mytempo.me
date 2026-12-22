"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  AUTOMATION_STORAGE_KEY,
  parseStoredRules,
  type AutomationRule,
} from "@/lib/automation";

const LOCAL_CHANGE_EVENT = "mytempo:automation-changed";
const EMPTY_RULES: AutomationRule[] = [];

let cachedRaw: string | null | undefined;
let cachedRules: AutomationRule[] = EMPTY_RULES;
let storageUnavailable = false;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of [...listeners]) listener();
}

function getSnapshot(): AutomationRule[] {
  if (storageUnavailable) return cachedRules;
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(AUTOMATION_STORAGE_KEY);
  } catch {
    storageUnavailable = true;
    return cachedRules;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedRules = parseStoredRules(raw);
  }
  return cachedRules;
}

function getServerSnapshot(): AutomationRule[] {
  return EMPTY_RULES;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== null && event.key !== AUTOMATION_STORAGE_KEY) return;
    cachedRaw = undefined;
    notify();
  };
  const onLocalChange = () => {
    cachedRaw = undefined;
    notify();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(LOCAL_CHANGE_EVENT, onLocalChange);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(LOCAL_CHANGE_EVENT, onLocalChange);
  };
}

function writeRules(next: AutomationRule[]): void {
  cachedRules = next;
  cachedRaw = JSON.stringify(next);
  try {
    window.localStorage.setItem(AUTOMATION_STORAGE_KEY, cachedRaw);
    storageUnavailable = false;
  } catch {
    storageUnavailable = true;
  }
  window.dispatchEvent(new Event(LOCAL_CHANGE_EVENT));
  notify();
}

/**
 * Automation rules stored in this browser. Rules are validated on read, so
 * bad or outdated data is dropped without breaking the page.
 */
export function useAutomationRules() {
  const rules = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const saveRule = useCallback((rule: AutomationRule) => {
    const current = getSnapshot();
    const exists = current.some((item) => item.id === rule.id);
    const next = exists
      ? current.map((item) => (item.id === rule.id ? rule : item))
      : [...current, rule];
    writeRules(next);
  }, []);

  const deleteRule = useCallback((id: string) => {
    writeRules(getSnapshot().filter((item) => item.id !== id));
  }, []);

  const setRuleEnabled = useCallback((id: string, enabled: boolean) => {
    writeRules(
      getSnapshot().map((item) =>
        item.id === id ? { ...item, enabled } : item,
      ),
    );
  }, []);

  return { rules, saveRule, deleteRule, setRuleEnabled };
}
