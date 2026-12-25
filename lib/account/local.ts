import {
  ACCOUNT_DATA_SECTIONS,
  type AccountDataSection,
} from "@/lib/account/data";
import {
  CUSTOM_METRICS_CHANGE_EVENT,
  CUSTOM_METRICS_STORAGE_KEY,
} from "@/lib/activity-files/custom-metrics";
import { AUTOMATION_STORAGE_KEY } from "@/lib/automation";
import { BRAIN_STORAGE_KEY } from "@/lib/brain";
import {
  parsePreferences,
  PREFERENCES_STORAGE_KEY,
  type Preferences,
} from "@/lib/prefs";
import { PROGRESS_STORAGE_KEY } from "@/lib/progress/ledger";

/** Local storage keys synced to the signed-in zone2 account. */
export const ACCOUNT_SYNC_STORAGE_KEYS: Record<AccountDataSection, string> = {
  settings: PREFERENCES_STORAGE_KEY,
  progress: PROGRESS_STORAGE_KEY,
  brain: BRAIN_STORAGE_KEY,
  automation: AUTOMATION_STORAGE_KEY,
  customMetrics: CUSTOM_METRICS_STORAGE_KEY,
};

/** Same-tab events dispatched when each local store changes. */
export const ACCOUNT_SYNC_EVENTS: Record<AccountDataSection, string> = {
  settings: "splitline:preferences-changed",
  progress: "splitline:progress-changed",
  brain: "mytempo:athlete-brain-changed",
  automation: "mytempo:automation-changed",
  customMetrics: CUSTOM_METRICS_CHANGE_EVENT,
};

/**
 * Settings to keep on this device when the signed-in account's saved copy
 * loads. The server copy wins for every field except account mode: the mode
 * is picked on this device and must survive a reload.
 */
export function mergeSyncedSettings(
  serverSettings: unknown,
  localRaw: string | null,
): Preferences {
  const server = parsePreferences(JSON.stringify(serverSettings ?? null));
  if (localRaw === null) return server;
  const local = parsePreferences(localRaw);
  return { ...server, accountMode: local.accountMode };
}

/**
 * Remove account-synced local data after sign out. The next account that
 * signs in hydrates from the server, so nothing leaks between accounts on a
 * shared device.
 */
export function clearAccountLocalData(): void {
  if (typeof window === "undefined") return;
  for (const section of ACCOUNT_DATA_SECTIONS) {
    try {
      window.localStorage.removeItem(ACCOUNT_SYNC_STORAGE_KEYS[section]);
    } catch {
      // Storage can be blocked; the server copy is still safe.
    }
    window.dispatchEvent(new Event(ACCOUNT_SYNC_EVENTS[section]));
  }
}
