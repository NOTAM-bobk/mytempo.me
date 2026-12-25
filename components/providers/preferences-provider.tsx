"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import { writeAccountModeCookie } from "@/lib/account-mode";
import { clearOfflineSnapshot } from "@/lib/offline-snapshot";
import {
  DEFAULT_PREFERENCES,
  PREFERENCES_STORAGE_KEY,
  createDefaultPreferences,
  parsePreferences,
  resolveTheme,
  type AccentPreference,
  type BackgroundPreference,
  type Preferences,
  type ThemePreference,
} from "@/lib/prefs";

type PreferencesContextValue = {
  preferences: Preferences;
  setPreference: (patch: Partial<Preferences>) => void;
  /** Put every preference back to its default. */
  resetPreferences: () => void;
};

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

const LOCAL_CHANGE_EVENT = "splitline:preferences-changed";

let cachedRaw: string | null | undefined;
let cachedPreferences: Preferences = DEFAULT_PREFERENCES;
let storageUnavailable = false;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of [...listeners]) listener();
}

function getSnapshot(): Preferences {
  if (storageUnavailable) return cachedPreferences;

  let raw: string | null;
  try {
    raw = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
  } catch {
    storageUnavailable = true;
    return cachedPreferences;
  }

  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedPreferences = parsePreferences(raw);
  }

  return cachedPreferences;
}

function getServerSnapshot(): Preferences {
  return DEFAULT_PREFERENCES;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);

  const onStorage = (event: StorageEvent) => {
    if (event.key !== null && event.key !== PREFERENCES_STORAGE_KEY) return;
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

function writePreferences(next: Preferences): void {
  cachedPreferences = next;
  try {
    const raw = JSON.stringify(next);
    window.localStorage.setItem(PREFERENCES_STORAGE_KEY, raw);
    cachedRaw = raw;
    storageUnavailable = false;
  } catch {
    storageUnavailable = true;
  }
  window.dispatchEvent(new Event(LOCAL_CHANGE_EVENT));
}

function applyAppearance(
  theme: ThemePreference,
  accent: AccentPreference,
  background: BackgroundPreference,
): void {
  const prefersDark = window.matchMedia(
    "(prefers-color-scheme: dark)",
  ).matches;
  const root = document.documentElement;
  root.setAttribute("data-theme", resolveTheme(theme, prefersDark));
  root.setAttribute("data-accent", accent);
  root.setAttribute("data-background", background);
}

export function PreferencesProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const preferences = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const setPreference = useCallback((patch: Partial<Preferences>) => {
    writePreferences({ ...getSnapshot(), ...patch });
  }, []);

  const resetPreferences = useCallback(() => {
    writePreferences(createDefaultPreferences());
  }, []);

  // Keep the mode cookie in step with the mode saved on this device, so a
  // returning coach lands on the coach view.
  useEffect(() => {
    try {
      const stored = parsePreferences(
        window.localStorage.getItem(PREFERENCES_STORAGE_KEY),
      );
      writeAccountModeCookie(stored.accountMode);
    } catch {
      writeAccountModeCookie(preferences.accountMode);
    }
  }, [preferences.accountMode]);

  useEffect(() => {
    if (preferences.offlineSnapshot) return;
    void clearOfflineSnapshot();
  }, [preferences.offlineSnapshot]);

  useEffect(() => {
    applyAppearance(
      preferences.theme,
      preferences.accent,
      preferences.background,
    );

    if (preferences.theme !== "system") return;

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () =>
      applyAppearance("system", preferences.accent, preferences.background);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [preferences.theme, preferences.accent, preferences.background]);

  const value = useMemo(
    () => ({ preferences, setPreference, resetPreferences }),
    [preferences, setPreference, resetPreferences],
  );

  return (
    <PreferencesContext.Provider value={value}>
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences(): PreferencesContextValue {
  const context = useContext(PreferencesContext);
  if (!context) {
    throw new Error("usePreferences must be used inside PreferencesProvider.");
  }
  return context;
}
