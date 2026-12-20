"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
} from "react";
import {
  parseStoredAvatar,
  PROFILE_AVATAR_STORAGE_KEY,
} from "@/lib/profile-avatar";

type ProfileAvatarContextValue = {
  /** Data URL of the athlete's chosen icon, or null when none is set. */
  avatarUrl: string | null;
  /**
   * Save a resized data URL, or pass null to remove the icon. Returns false
   * when the browser could not store the value, so it lasts for this tab only.
   */
  setAvatar: (dataUrl: string | null) => boolean;
};

const ProfileAvatarContext = createContext<ProfileAvatarContextValue | null>(
  null,
);

const LOCAL_CHANGE_EVENT = "splitline:profile-avatar-changed";

let cachedRaw: string | null | undefined;
let cachedAvatar: string | null = null;
let storageUnavailable = false;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of [...listeners]) listener();
}

function getSnapshot(): string | null {
  if (storageUnavailable) return cachedAvatar;

  let raw: string | null;
  try {
    raw = window.localStorage.getItem(PROFILE_AVATAR_STORAGE_KEY);
  } catch {
    storageUnavailable = true;
    return cachedAvatar;
  }

  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedAvatar = parseStoredAvatar(raw);
  }
  return cachedAvatar;
}

function getServerSnapshot(): string | null {
  return null;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);

  const onStorage = (event: StorageEvent) => {
    if (event.key !== null && event.key !== PROFILE_AVATAR_STORAGE_KEY) return;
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

function writeAvatar(dataUrl: string | null): boolean {
  const next = parseStoredAvatar(dataUrl);
  cachedAvatar = next;
  let persisted = true;
  try {
    if (next === null) {
      window.localStorage.removeItem(PROFILE_AVATAR_STORAGE_KEY);
      cachedRaw = null;
    } else {
      window.localStorage.setItem(PROFILE_AVATAR_STORAGE_KEY, next);
      cachedRaw = next;
    }
    storageUnavailable = false;
  } catch {
    // Storage can be full or blocked. Keep the icon for this tab only and
    // report through the returned state that nothing could be saved.
    persisted = false;
    storageUnavailable = true;
  }
  window.dispatchEvent(new Event(LOCAL_CHANGE_EVENT));
  return persisted;
}

export function ProfileAvatarProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const avatarUrl = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const setAvatar = useCallback(
    (dataUrl: string | null) => writeAvatar(dataUrl),
    [],
  );

  const value = useMemo(
    () => ({ avatarUrl, setAvatar }),
    [avatarUrl, setAvatar],
  );

  return (
    <ProfileAvatarContext.Provider value={value}>
      {children}
    </ProfileAvatarContext.Provider>
  );
}

export function useProfileAvatar(): ProfileAvatarContextValue {
  const context = useContext(ProfileAvatarContext);
  if (!context) {
    throw new Error(
      "useProfileAvatar must be used inside ProfileAvatarProvider.",
    );
  }
  return context;
}
