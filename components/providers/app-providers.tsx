"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { useState } from "react";
import { ServiceWorkerRegister } from "@/components/app/service-worker-register";
import { PreferencesProvider } from "@/components/providers/preferences-provider";

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 5 * 60 * 1_000,
            gcTime: 30 * 60 * 1_000,
            refetchOnWindowFocus: false,
            retry: false,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <PreferencesProvider>
        <MotionConfig reducedMotion="user">{children}</MotionConfig>
      </PreferencesProvider>
      <ServiceWorkerRegister />
    </QueryClientProvider>
  );
}
