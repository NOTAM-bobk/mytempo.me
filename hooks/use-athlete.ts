"use client";

import { useQuery } from "@tanstack/react-query";
import { ApiClientError, apiJson } from "@/lib/api-client";
import type { AthleteProfile } from "@/lib/intervals/types";

export const athleteQueryKey = ["athlete", "profile"] as const;

const MAX_RETRY_AFTER_SECONDS = 15;
const MAX_BACKOFF_MS = 8_000;

async function fetchAthleteProfile(): Promise<AthleteProfile> {
  const data = await apiJson<{ athlete: AthleteProfile }>(
    "/api/intervals/athlete/0",
  );
  return data.athlete;
}

/**
 * Retry rate-limited reads with backoff, but never retry other 4xx responses.
 * Server errors get one quick retry.
 */
export function shouldRetryAthleteQuery(
  failureCount: number,
  error: Error,
): boolean {
  if (error instanceof ApiClientError) {
    if (error.status === 429) return failureCount < 2;
    if (error.status >= 400 && error.status < 500) return false;
  }
  return failureCount < 1;
}

/**
 * Honor Retry-After on 429 responses (capped), otherwise use capped
 * exponential backoff: 1s, 2s, 4s, then 8s.
 */
export function athleteRetryDelay(attemptIndex: number, error: Error): number {
  if (
    error instanceof ApiClientError &&
    error.status === 429 &&
    error.retryAfterSeconds
  ) {
    return Math.min(error.retryAfterSeconds, MAX_RETRY_AFTER_SECONDS) * 1_000;
  }
  return Math.min(1_000 * 2 ** attemptIndex, MAX_BACKOFF_MS);
}

export function useAthleteProfile() {
  return useQuery<AthleteProfile, Error>({
    queryKey: athleteQueryKey,
    queryFn: fetchAthleteProfile,
    staleTime: 5 * 60 * 1_000,
    retry: shouldRetryAthleteQuery,
    retryDelay: athleteRetryDelay,
  });
}
