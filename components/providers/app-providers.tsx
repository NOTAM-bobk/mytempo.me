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
  initialAccountData = null,
  keysNeedSync = false,
}: {
  children: React.ReactNode;
  account?: AccountInfo | null;
  initialAccountData?: AccountDataSnapshot | null;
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
        <ProfileAvatarProvider>
          <AccountSyncProvider account={account} initialData={initialAccountData}>
            <ConnectionKeysSync needed={keysNeedSync} />
            <MotionConfig reducedMotion="user">{children}</MotionConfig>
          </AccountSyncProvider>
        </ProfileAvatarProvider>
      </PreferencesProvider>
    </QueryClientProvider>
  );
}
