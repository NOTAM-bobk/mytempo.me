"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AccountDataSnapshot, ACCOUNT_DATA_SECTIONS, type AccountDataSection } from "@/lib/account/data";
import {
  ACCOUNT_SYNC_EVENTS,
  ACCOUNT_SYNC_STORAGE_KEYS,
  mergeSyncedSettings,
} from "@/lib/account/local";
import type { AccountInfo } from "@/lib/account/rules";
import { parseStoredCustomMetrics } from "@/lib/activity-files/custom-metrics";
import { ApiClientError, apiJson } from "@/lib/api-client";
import { parseStoredRules } from "@/lib/automation";
import { DEFAULT_BRAIN_STATE, parseBrainState } from "@/lib/brain";
import { DEFAULT_PREFERENCES, parsePreferences } from "@/lib/prefs";
import {
  defaultProgressState,
  parseProgressState,
  serializeProgressState,
} from "@/lib/progress/ledger";

export type AccountSyncStatus =
  | "idle"
  | "saving"
  | "saved"
  | "error"
  | "unavailable";

type AccountSyncValue = {
  status: AccountSyncStatus;
  error: string | null;
  lastSyncedAt: string | null;
  enabled: boolean;
  loading: boolean;
  loadFailed: boolean;
  retry: () => void;
};

const DEFAULT_SYNC_VALUE: AccountSyncValue = {
  status: "idle",
  error: null,
  lastSyncedAt: null,
  enabled: false,
  loading: false,
  loadFailed: false,
  retry: () => {},
};

const AccountSyncContext = createContext<AccountSyncValue | null>(null);

function readSectionValue(section: AccountDataSection, raw: string | null): unknown {
  switch (section) {
    case "settings":
      return parsePreferences(raw);
    case "progress":
      return parseProgressState(raw);
    case "brain":
      return parseBrainState(raw);
    case "automation":
      return parseStoredRules(raw);
    case "customMetrics":
      return parseStoredCustomMetrics(raw);
  }
}

function defaultSectionValue(section: AccountDataSection): unknown {
  switch (section) {
    case "settings":
      return { ...DEFAULT_PREFERENCES };
    case "progress":
      return defaultProgressState();
    case "brain":
      return { ...DEFAULT_BRAIN_STATE };
    case "automation":
      return [];
    case "customMetrics":
      return [];
  }
}

function serializeValue(section: AccountDataSection, value: unknown): string {
  if (section === "progress") {
    return serializeProgressState(value as ReturnType<typeof defaultProgressState>);
  }
  return JSON.stringify(value);
}

function writeLocalSection(section: AccountDataSection, raw: string): void {
  try {
    window.localStorage.setItem(ACCOUNT_SYNC_STORAGE_KEYS[section], raw);
  } catch {
    // Storage can be blocked; the app still runs in memory.
  }
  window.dispatchEvent(new Event(ACCOUNT_SYNC_EVENTS[section]));
}

/**
 * Keeps settings, Progress, Athlete Brain, Automation rules, and custom
 * metric formulas in step with the signed-in account's backend copy. On first load the server copy wins,
 * except the account mode, which stays with this device; when a section has
 * no server copy yet, the current local value is uploaded. Each later local
 * change saves after a short debounce.
 */
export function AccountSyncProvider({
  account,
  initialData,
  children,
}: {
  account: AccountInfo | null;
  /**
   * Saved account data from the server. Undefined means it was not preloaded
   * and should load after first paint; null means there is nothing to sync.
   */
  initialData?: AccountDataSnapshot | null;
  children: React.ReactNode;
}) {
  const accountId = account?.id ?? null;
  const [snapshot, setSnapshot] = useState<AccountDataSnapshot | null>(
    initialData ?? null,
  );
  const [loadPending, setLoadPending] = useState(initialData === undefined);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const syncAvailable = Boolean(account && snapshot !== null);
  const syncLoading = Boolean(account && loadPending && !loadFailed);
  const [status, setStatus] = useState<AccountSyncStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(
    initialData?.updatedAt ?? null,
  );
  const hydratedRef = useRef(false);
  const hydratedAccountRef = useRef<string | null>(null);
  const lastSentRef = useRef<Map<AccountDataSection, string>>(new Map());
  const inFlightRef = useRef(0);
  const timersRef = useRef<Map<AccountDataSection, ReturnType<typeof setTimeout>>>(
    new Map(),
  );

  const pushSection = useCallback(
    async (section: AccountDataSection, value: unknown, raw: string) => {
      if (!accountId) return;
      inFlightRef.current += 1;
      setStatus("saving");
      try {
        await apiJson<{ ok: true }>("/api/account/data", {
          method: "PUT",
          body: JSON.stringify({ section, data: value }),
        });
        lastSentRef.current.set(section, raw);
        inFlightRef.current = Math.max(0, inFlightRef.current - 1);
        if (inFlightRef.current === 0) {
          setStatus("saved");
          setError(null);
          setLastSyncedAt(new Date().toISOString());
        }
      } catch (caught) {
        inFlightRef.current = Math.max(0, inFlightRef.current - 1);
        setStatus("error");
        setError(
          caught instanceof ApiClientError
            ? caught.message
            : "Could not save to your account. Try again.",
        );
      }
    },
    [accountId],
  );

  // When the server did not preload the account copy, fetch it after first
  // paint so the app shell and page can render right away.
  useEffect(() => {
    if (initialData !== undefined || !accountId) return;
    let cancelled = false;
    void (async () => {
      try {
        const response = await apiJson<{
          ok: true;
          data: AccountDataSnapshot;
        }>("/api/account/data");
        if (cancelled) return;
        setSnapshot(response.data);
        setLastSyncedAt(response.data.updatedAt ?? null);
        setLoadFailed(false);
      } catch {
        if (!cancelled) setLoadFailed(true);
      } finally {
        if (!cancelled) setLoadPending(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [accountId, initialData, loadAttempt]);

  // Hydrate local stores from the server copy, or seed the server copy from
  // local values when a section has never been saved. Runs once per account.
  useEffect(() => {
    if (!syncAvailable || !accountId || !snapshot) {
      if (!accountId) {
        hydratedAccountRef.current = null;
        hydratedRef.current = false;
      }
      return;
    }
    if (hydratedAccountRef.current === accountId) return;
    hydratedAccountRef.current = accountId;
    hydratedRef.current = false;
    lastSentRef.current = new Map();

    const timers: number[] = [];
    for (const section of ACCOUNT_DATA_SECTIONS) {
      const serverValue = snapshot[section];
      if (serverValue !== null && serverValue !== undefined) {
        const serverRaw = serializeValue(section, serverValue);
        if (section === "settings") {
          let localRaw: string | null = null;
          try {
            localRaw = window.localStorage.getItem(
              ACCOUNT_SYNC_STORAGE_KEYS.settings,
            );
          } catch {
            localRaw = null;
          }
          const merged = mergeSyncedSettings(serverValue, localRaw);
          const mergedRaw = serializeValue(section, merged);
          if (mergedRaw !== serverRaw) {
            // Account mode is picked on this device. Keep it when the server
            // copy loads, and save the merged settings so the next load
            // agrees with this one.
            writeLocalSection(section, mergedRaw);
            timers.push(
              window.setTimeout(() => {
                void pushSection(section, merged, mergedRaw);
              }, 0),
            );
            continue;
          }
        }
        lastSentRef.current.set(section, serverRaw);
        writeLocalSection(section, serverRaw);
        continue;
      }
      let localRaw: string | null = null;
      try {
        localRaw = window.localStorage.getItem(ACCOUNT_SYNC_STORAGE_KEYS[section]);
      } catch {
        localRaw = null;
      }
      const value = readSectionValue(section, localRaw);
      const raw = serializeValue(section, value);
      if (localRaw !== raw) {
        try {
          window.localStorage.setItem(ACCOUNT_SYNC_STORAGE_KEYS[section], raw);
        } catch {
          // Keep going with the parsed value even when storage is blocked.
        }
        window.dispatchEvent(new Event(ACCOUNT_SYNC_EVENTS[section]));
      }
      timers.push(
        window.setTimeout(() => {
          void pushSection(section, value, raw);
        }, 0),
      );
    }
    hydratedRef.current = true;
    return () => {
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, [accountId, pushSection, snapshot, syncAvailable]);

  // Watch local store changes and save them after a short pause.
  useEffect(() => {
    if (!syncAvailable || !accountId) return;

    const queueSection = (section: AccountDataSection) => {
      if (!hydratedRef.current) return;
      let raw: string | null;
      try {
        raw = window.localStorage.getItem(ACCOUNT_SYNC_STORAGE_KEYS[section]);
      } catch {
        return;
      }
      if (raw === null || lastSentRef.current.get(section) === raw) return;
      const existing = timersRef.current.get(section);
      if (existing) clearTimeout(existing);
      const timer = setTimeout(() => {
        timersRef.current.delete(section);
        if (!hydratedRef.current) return;
        let latest: string | null;
        try {
          latest = window.localStorage.getItem(ACCOUNT_SYNC_STORAGE_KEYS[section]);
        } catch {
          return;
        }
        if (latest === null || lastSentRef.current.get(section) === latest) {
          return;
        }
        const value = readSectionValue(section, latest);
        void pushSection(section, value, serializeValue(section, value));
      }, 1200);
      timersRef.current.set(section, timer);
    };

    const detach = ACCOUNT_DATA_SECTIONS.map((section) => {
      const listener = () => queueSection(section);
      window.addEventListener(ACCOUNT_SYNC_EVENTS[section], listener);
      return () => window.removeEventListener(ACCOUNT_SYNC_EVENTS[section], listener);
    });
    const onStorage = (event: StorageEvent) => {
      if (event.key === null) return;
      for (const section of ACCOUNT_DATA_SECTIONS) {
        if (ACCOUNT_SYNC_STORAGE_KEYS[section] === event.key) {
          queueSection(section);
          return;
        }
      }
    };
    window.addEventListener("storage", onStorage);
    const timers = timersRef.current;
    return () => {
      for (const off of detach) off();
      window.removeEventListener("storage", onStorage);
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
    };
  }, [accountId, pushSection, syncAvailable]);

  const retry = useCallback(() => {
    if (loadFailed && accountId && initialData === undefined) {
      setLoadFailed(false);
      setLoadPending(true);
      setLoadAttempt((attempt) => attempt + 1);
      return;
    }
    if (!syncAvailable || !accountId) return;
    for (const section of ACCOUNT_DATA_SECTIONS) {
      let raw: string | null = null;
      try {
        raw = window.localStorage.getItem(ACCOUNT_SYNC_STORAGE_KEYS[section]);
      } catch {
        continue;
      }
      if (raw === null || lastSentRef.current.get(section) === raw) continue;
      const value = readSectionValue(section, raw);
      void pushSection(section, value, serializeValue(section, value));
    }
  }, [accountId, initialData, loadFailed, pushSection, syncAvailable]);

  const value = useMemo<AccountSyncValue>(
    () => ({
      status: syncAvailable
        ? status
        : account
          ? syncLoading
            ? "idle"
            : "unavailable"
          : "idle",
      error,
      lastSyncedAt,
      enabled: syncAvailable,
      loading: syncLoading,
      loadFailed,
      retry,
    }),
    [
      account,
      error,
      lastSyncedAt,
      loadFailed,
      retry,
      status,
      syncAvailable,
      syncLoading,
    ],
  );

  return (
    <AccountSyncContext.Provider value={value}>
      {children}
    </AccountSyncContext.Provider>
  );
}

export function useAccountSync(): AccountSyncValue {
  return useContext(AccountSyncContext) ?? DEFAULT_SYNC_VALUE;
}

export { defaultSectionValue };
