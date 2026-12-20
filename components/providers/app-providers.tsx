"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { useState } from "react";
import { PreferencesProvider } from "@/components/providers/preferences-provider";
import { ProfileAvatarProvider } from "@/components/providers/profile-avatar-provider";

export function AppProviders({ children }: { children: React.ReactNode }) {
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
          <MotionConfig reducedMotion="user">{children}</MotionConfig>
        </ProfileAvatarProvider>
      </PreferencesProvider>
    </QueryClientProvider>
  );
}
