import { describe, expect, it } from "vitest";
import {
  athleteRetryDelay,
  shouldRetryAthleteQuery,
} from "@/hooks/use-athlete";
import { ApiClientError } from "@/lib/api-client";

describe("athlete query retry policy", () => {
  it("retries 429 responses up to two times", () => {
    const error = new ApiClientError(429, "rate_limited", "Too many requests.");
    expect(shouldRetryAthleteQuery(0, error)).toBe(true);
    expect(shouldRetryAthleteQuery(1, error)).toBe(true);
    expect(shouldRetryAthleteQuery(2, error)).toBe(false);
  });

  it("does not retry other 4xx responses", () => {
    for (const status of [400, 401, 403, 404]) {
      const error = new ApiClientError(status, "client_error", "No.");
      expect(shouldRetryAthleteQuery(0, error)).toBe(false);
    }
  });

  it("retries server and network errors once", () => {
    const upstream = new ApiClientError(502, "upstream_error", "Upstream.");
    const network = new ApiClientError(0, "network", "Offline.");
    expect(shouldRetryAthleteQuery(0, upstream)).toBe(true);
    expect(shouldRetryAthleteQuery(1, upstream)).toBe(false);
    expect(shouldRetryAthleteQuery(0, network)).toBe(true);
    expect(shouldRetryAthleteQuery(1, network)).toBe(false);
  });

  it("honors Retry-After on 429 responses and caps it", () => {
    const shortWait = new ApiClientError(429, "rate_limited", "Wait.", undefined, 3);
    const longWait = new ApiClientError(429, "rate_limited", "Wait.", undefined, 60);
    expect(athleteRetryDelay(0, shortWait)).toBe(3_000);
    expect(athleteRetryDelay(0, longWait)).toBe(15_000);
  });

  it("uses capped exponential backoff otherwise", () => {
    const error = new ApiClientError(502, "upstream_error", "Upstream.");
    expect(athleteRetryDelay(0, error)).toBe(1_000);
    expect(athleteRetryDelay(1, error)).toBe(2_000);
    expect(athleteRetryDelay(2, error)).toBe(4_000);
    expect(athleteRetryDelay(9, error)).toBe(8_000);
  });
});
