import { ApiClientError } from "@/lib/api-client";

const MAX_RETRY_AFTER_SECONDS = 15;
const MAX_BACKOFF_MS = 8_000;

/**
 * Retry rate-limited reads with backoff, but never retry other 4xx responses.
 * Server errors get one quick retry.
 */
export function shouldRetryApiQuery(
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
export function apiRetryDelay(attemptIndex: number, error: Error): number {
  if (
    error instanceof ApiClientError &&
    error.status === 429 &&
    error.retryAfterSeconds
  ) {
    return Math.min(error.retryAfterSeconds, MAX_RETRY_AFTER_SECONDS) * 1_000;
  }
  return Math.min(1_000 * 2 ** attemptIndex, MAX_BACKOFF_MS);
}
