"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { useState } from "react";
import { AccountSyncProvider } from "@/components/account/account-sync-provider";
import { ConnectionKeysSync } from "@/components/account/connection-keys-sync";
import { PreferencesProvider } from "@/components/providers/preferences-provider";
import { ProfileAvatarProvider } from "@/components/providers/profile-avatar-provider";
import type { AccountDataSnapshot } from "@/lib/account/data";
import type { AccountInfo } from "@/lib/account/rules";

export function AppProviders({
  children,
  account = null,
  initialAccountData,
  initialAvatar,
  avatarSync = false,
  keysNeedSync = false,
}: {
  children: React.ReactNode;
  account?: AccountInfo | null;
  /**
   * Saved account data from the server. Leave undefined to let the client
   * fetch it after first paint. Null means the server already checked and
   * there is nothing to sync (no store, or a demo session).
   */
  initialAccountData?: AccountDataSnapshot | null;
  /**
   * Profile icon saved on the signed-in account. Leave undefined to load it
   * after first paint.
   */
  initialAvatar?: string | null;
  /** True when the signed-in account stores the profile icon on the backend. */
  avatarSync?: boolean;
  keysNeedSync?: boolean;
}) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 5 * 60 * 1_000,
            gcTime: 60 * 60 * 1_000,
            refetchOnWindowFocus: false,
            refetchOnReconnect: false,
            retry: false,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <PreferencesProvider>
        <ProfileAvatarProvider
          initialAvatar={initialAvatar}
          syncToAccount={avatarSync}
        >
          <AccountSyncProvider account={account} initialData={initialAccountData}>
            <ConnectionKeysSync needed={keysNeedSync} />
            <MotionConfig reducedMotion="user">{children}</MotionConfig>
          </AccountSyncProvider>
        </ProfileAvatarProvider>
      </PreferencesProvider>
    </QueryClientProvider>
  );
}
