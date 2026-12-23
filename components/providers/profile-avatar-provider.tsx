"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  parseStoredAvatar,
  PROFILE_AVATAR_STORAGE_KEY,
} from "@/lib/profile-avatar";

type ProfileAvatarContextValue = {
  /** Data URL of the athlete's chosen icon, or null when none is set. */
  avatarUrl: string | null;
  /** True when the icon saves to the signed-in zone2 account. */
  savedToAccount: boolean;
  /**
   * Save a resized data URL, or pass null to remove the icon. Resolves true
   * when the icon was saved, false when storage or the account refused it.
   */
  setAvatar: (dataUrl: string | null) => Promise<boolean>;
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

/** Store a guest icon in this browser. Returns false when storage refuses it. */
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

/** Drop an older device-local icon once the account owns the saved icon. */
function forgetLocalAvatar(): void {
  try {
    window.localStorage.removeItem(PROFILE_AVATAR_STORAGE_KEY);
  } catch {
    // Storage can be blocked; the account copy is still saved.
  }
  cachedRaw = null;
  cachedAvatar = null;
  window.dispatchEvent(new Event(LOCAL_CHANGE_EVENT));
}

export function ProfileAvatarProvider({
  children,
  initialAvatar,
  syncToAccount = false,
}: {
  children: React.ReactNode;
  /**
   * Icon saved on the backend for the signed-in account, read on the server.
   * Leave undefined to load it after first paint.
   */
  initialAvatar?: string | null;
  /** True when a signed-in zone2 account stores the icon on the backend. */
  syncToAccount?: boolean;
}) {
  const localAvatar = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );
  const [accountAvatar, setAccountAvatar] = useState<string | null>(() =>
    parseStoredAvatar(initialAvatar ?? null),
  );
  const avatarEditedRef = useRef(false);
  const avatarUrl = syncToAccount ? accountAvatar : localAvatar;

  // The server no longer waits on the account store before it renders. Load
  // the saved icon after first paint unless the server already sent it.
  useEffect(() => {
    if (!syncToAccount || initialAvatar !== undefined) return;
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch("/api/account/avatar", {
          cache: "no-store",
          credentials: "same-origin",
        });
        if (!response.ok) return;
        const payload = (await response.json()) as { avatar?: unknown };
        if (cancelled || avatarEditedRef.current) return;
        const stored = parseStoredAvatar(
          typeof payload.avatar === "string" ? payload.avatar : null,
        );
        if (stored) setAccountAvatar(stored);
      } catch {
        // Keep the initials avatar when the saved icon cannot load.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [initialAvatar, syncToAccount]);

  const setAvatar = useCallback(
    async (dataUrl: string | null): Promise<boolean> => {
      const next = parseStoredAvatar(dataUrl);
      if (!syncToAccount) return writeAvatar(next);

      avatarEditedRef.current = true;
      const previous = accountAvatar;
      setAccountAvatar(next);
      try {
        const response = await fetch("/api/account/avatar", {
          method: next === null ? "DELETE" : "PUT",
          headers:
            next === null ? undefined : { "Content-Type": "application/json" },
          body: next === null ? undefined : JSON.stringify({ avatar: next }),
        });
        if (!response.ok) throw new Error("avatar_save_failed");
        forgetLocalAvatar();
        return true;
      } catch {
        setAccountAvatar(previous);
        return false;
      }
    },
    [accountAvatar, syncToAccount],
  );

  const value = useMemo(
    () => ({ avatarUrl, savedToAccount: syncToAccount, setAvatar }),
    [avatarUrl, syncToAccount, setAvatar],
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
