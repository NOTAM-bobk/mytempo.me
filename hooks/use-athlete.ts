"use client";

import { useQuery } from "@tanstack/react-query";
import { ApiClientError, apiJson } from "@/lib/api-client";
import type { AthleteProfile } from "@/lib/intervals/types";

export const athleteQueryKey = ["athlete", "profile"] as const;

async function fetchAthleteProfile(): Promise<AthleteProfile> {
  const data = await apiJson<{ athlete: AthleteProfile }>(
    "/api/intervals/athlete/0",
  );
  return data.athlete;
}

export function useAthleteProfile() {
  return useQuery<AthleteProfile, Error>({
    queryKey: athleteQueryKey,
    queryFn: fetchAthleteProfile,
    staleTime: 5 * 60 * 1_000,
    retry: (failureCount, error) => {
      if (error instanceof ApiClientError && error.status >= 400 && error.status < 500) {
        return false;
      }
      return failureCount < 1;
    },
  });
}
