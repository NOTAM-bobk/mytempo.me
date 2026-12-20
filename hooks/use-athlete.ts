"use client";

import { useQuery } from "@tanstack/react-query";
import { apiJson } from "@/lib/api-client";
import type { AthleteProfile } from "@/lib/intervals/types";
import { apiRetryDelay, shouldRetryApiQuery } from "@/lib/query-retry";

export const athleteQueryKey = ["athlete", "profile"] as const;

/** Kept as named exports for callers and tests from M0. */
export const shouldRetryAthleteQuery = shouldRetryApiQuery;
export const athleteRetryDelay = apiRetryDelay;

async function fetchAthleteProfile(): Promise<AthleteProfile> {
  const data = await apiJson<{ athlete: AthleteProfile }>(
    "/api/intervals/athlete/0",
  );
  return data.athlete;
}

export function useAthleteProfile(enabled = true) {
  return useQuery<AthleteProfile, Error>({
    queryKey: athleteQueryKey,
    queryFn: fetchAthleteProfile,
    enabled,
    staleTime: 30 * 60 * 1_000,
    retry: shouldRetryApiQuery,
    retryDelay: apiRetryDelay,
  });
}
