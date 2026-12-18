import { afterEach, describe, expect, it, vi } from "vitest";
import {
  connectFailure,
  proxyFailure,
} from "@/lib/intervals/errors";
import {
  IntervalsRequestError,
  getIntervalsApiBase,
  intervalsGet,
  intervalsWrite,
  validateAthleteConnection,
} from "@/lib/intervals/server";

const API_KEY = "test-api-key-123456";
const BASE = "https://intervals.test/api/v1";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("intervals.icu server client", () => {
  it("uses the official API base by default and trims overrides", () => {
    vi.stubEnv("INTERVALS_API_BASE_URL", "");
    expect(getIntervalsApiBase()).toBe("https://intervals.icu/api/v1");

    vi.stubEnv("INTERVALS_API_BASE_URL", "https://intervals.test/api/v1///");
    expect(getIntervalsApiBase()).toBe(BASE);
  });

  it("sends Basic auth with API_KEY as the username and never follows redirects", async () => {
    vi.stubEnv("INTERVALS_API_BASE_URL", `${BASE}/`);
    const fetchImpl = vi.fn(async () => jsonResponse({ id: "i12345" }));

    const data = await intervalsGet("/athlete/i12345", API_KEY, { fetchImpl });

    expect(data).toEqual({ id: "i12345" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe(`${BASE}/athlete/i12345`);
    const headers = new Headers(init.headers);
    expect(headers.get("authorization")).toBe(
      `Basic ${btoa(`API_KEY:${API_KEY}`)}`,
    );
    expect(headers.get("accept")).toBe("application/json");
    expect(init.redirect).toBe("manual");
    expect(init.cache).toBe("no-store");
    expect(init.method).toBe("GET");
  });

  it("appends validated query parameters and encodes them", async () => {
    vi.stubEnv("INTERVALS_API_BASE_URL", BASE);
    const fetchImpl = vi.fn(async () => jsonResponse([]));

    await intervalsGet("/athlete/i12345/activities", API_KEY, {
      fetchImpl,
      query: { oldest: "2026-09-01", newest: "2026-09-30" },
    });
    const [url] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(
      `${BASE}/athlete/i12345/activities?oldest=2026-09-01&newest=2026-09-30`,
    );

    const encodedFetch = vi.fn(async () => jsonResponse([]));
    await intervalsGet("/athlete/i12345/events", API_KEY, {
      fetchImpl: encodedFetch,
      query: { oldest: "2026-09-01", q: "a b&c" },
    });
    const [encodedUrl] = encodedFetch.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(encodedUrl).toBe(`${BASE}/athlete/i12345/events?oldest=2026-09-01&q=a+b%26c`);
  });

  it.each([
    [401, "unauthorized"],
    [403, "forbidden"],
    [404, "not_found"],
    [429, "rate_limited"],
    [500, "upstream"],
    [503, "upstream"],
  ] as const)("maps HTTP %i to %s", async (status, kind) => {
    vi.stubEnv("INTERVALS_API_BASE_URL", BASE);
    const fetchImpl = vi.fn(async () => jsonResponse({ error: "nope" }, status));

    await expect(
      intervalsGet("/athlete/i12345", API_KEY, { fetchImpl }),
    ).rejects.toMatchObject({ name: "IntervalsRequestError", kind, status });
  });

  it("treats redirects as upstream failures instead of following them", async () => {
    vi.stubEnv("INTERVALS_API_BASE_URL", BASE);
    const fetchImpl = vi.fn(
      async () =>
        new Response(null, {
          status: 302,
          headers: { location: "https://evil.example/collect" },
        }),
    );

    await expect(
      intervalsGet("/athlete/i12345", API_KEY, { fetchImpl }),
    ).rejects.toMatchObject({ kind: "upstream", status: 302 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("maps fetch failures to network errors", async () => {
    vi.stubEnv("INTERVALS_API_BASE_URL", BASE);
    const fetchImpl = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });

    await expect(
      intervalsGet("/athlete/i12345", API_KEY, { fetchImpl }),
    ).rejects.toMatchObject({ kind: "network" });
  });

  it("maps non-JSON success bodies to invalid_response", async () => {
    vi.stubEnv("INTERVALS_API_BASE_URL", BASE);
    const fetchImpl = vi.fn(
      async () => new Response("<html>oops</html>", { status: 200 }),
    );

    await expect(
      intervalsGet("/athlete/i12345", API_KEY, { fetchImpl }),
    ).rejects.toMatchObject({ kind: "invalid_response" });
  });

  it("rejects unsafe or query-bearing paths before fetching", async () => {
    vi.stubEnv("INTERVALS_API_BASE_URL", BASE);
    const fetchImpl = vi.fn(async () => jsonResponse({}));

    for (const path of [
      "athlete/i12345",
      "//evil.example/x",
      "/athlete/i12345?x=1",
      "/athlete/i12345#frag",
      "/athlete/i 12345",
    ]) {
      await expect(
        intervalsGet(path, API_KEY, { fetchImpl }),
      ).rejects.toThrow("Invalid intervals.icu API path.");
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("sends JSON writes with auth, query strings, and no redirect following", async () => {
    vi.stubEnv("INTERVALS_API_BASE_URL", BASE);
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ id: 9010, start_date_local: "2026-12-20" }),
    );
    const body = { name: "New run", moving_time: 1800 };

    const data = await intervalsWrite(
      "POST",
      "/athlete/i12345/events",
      API_KEY,
      { fetchImpl, query: { upsertOnUid: "false" }, body },
    );

    expect(data).toEqual({ id: 9010, start_date_local: "2026-12-20" });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe(`${BASE}/athlete/i12345/events?upsertOnUid=false`);
    expect(init.method).toBe("POST");
    expect(init.redirect).toBe("manual");
    expect(init.cache).toBe("no-store");
    const headers = new Headers(init.headers);
    expect(headers.get("authorization")).toBe(
      `Basic ${btoa(`API_KEY:${API_KEY}`)}`,
    );
    expect(headers.get("content-type")).toBe("application/json");
    expect(init.body).toBe(JSON.stringify(body));
  });

  it("accepts an empty DELETE response and still rejects empty GET responses", async () => {
    vi.stubEnv("INTERVALS_API_BASE_URL", BASE);
    const deleteFetch = vi.fn(
      async () => new Response(null, { status: 204 }),
    );
    await expect(
      intervalsWrite("DELETE", "/athlete/i12345/events/9010", API_KEY, {
        fetchImpl: deleteFetch,
      }),
    ).resolves.toBeNull();
    const [, deleteInit] = deleteFetch.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(deleteInit.method).toBe("DELETE");
    expect(new Headers(deleteInit.headers).get("content-type")).toBeNull();
    expect(deleteInit.body).toBeUndefined();

    const getFetch = vi.fn(async () => new Response("", { status: 200 }));
    await expect(
      intervalsGet("/athlete/i12345", API_KEY, { fetchImpl: getFetch }),
    ).rejects.toMatchObject({ kind: "invalid_response" });
  });

  it("maps write failures to the same error kinds as reads", async () => {
    vi.stubEnv("INTERVALS_API_BASE_URL", BASE);
    const fetchImpl = vi.fn(async () => jsonResponse({ error: "nope" }, 403));
    await expect(
      intervalsWrite("PUT", "/athlete/i12345/events/9010", API_KEY, {
        fetchImpl,
        body: { name: "x" },
      }),
    ).rejects.toMatchObject({ kind: "forbidden", status: 403 });

    await expect(
      intervalsWrite("PUT", "/athlete/i12345/events/9010?x=1", API_KEY, {
        fetchImpl,
        body: {},
      }),
    ).rejects.toThrow("Invalid intervals.icu API path.");
  });

  it("returns a sanitized athlete from validateAthleteConnection", async () => {
    vi.stubEnv("INTERVALS_API_BASE_URL", BASE);
    const fetchImpl = vi.fn(async () =>
      jsonResponse({
        id: "i12345",
        name: "Sawyer Schulz",
        icu_api_key: "must-not-leak",
        email: "hidden@example.com",
      }),
    );

    const athlete = await validateAthleteConnection(API_KEY, "i12345", {
      fetchImpl,
    });

    expect(athlete.name).toBe("Sawyer Schulz");
    expect(athlete.id).toBe("i12345");
    expect(JSON.stringify(athlete)).not.toContain("must-not-leak");
    expect(JSON.stringify(athlete)).not.toContain("hidden@example.com");
  });

  it("rejects an upstream response that is not an athlete", async () => {
    vi.stubEnv("INTERVALS_API_BASE_URL", BASE);
    const fetchImpl = vi.fn(async () => jsonResponse({ message: "unexpected" }));

    await expect(
      validateAthleteConnection(API_KEY, "i12345", { fetchImpl }),
    ).rejects.toMatchObject({ kind: "invalid_response" });
  });
});

describe("error mapping", () => {
  it("gives specific connect errors for bad keys, wrong IDs, and bad setup", () => {
    expect(connectFailure(new IntervalsRequestError("unauthorized"))).toMatchObject({
      status: 401,
      code: "invalid_key",
      field: "apiKey",
    });
    expect(connectFailure(new IntervalsRequestError("not_found"))).toMatchObject({
      status: 404,
      code: "athlete_not_found",
      field: "athleteId",
    });
    expect(connectFailure(new IntervalsRequestError("forbidden"))).toMatchObject({
      status: 403,
      code: "athlete_forbidden",
      field: "athleteId",
    });
    expect(connectFailure(new IntervalsRequestError("rate_limited"))).toMatchObject({
      status: 429,
      code: "rate_limited",
    });
    expect(connectFailure(new Error("boom"))).toMatchObject({
      status: 500,
      code: "internal_error",
    });
  });

  it("clears the session when the upstream rejects the key during a proxy call", () => {
    expect(proxyFailure(new IntervalsRequestError("unauthorized"))).toMatchObject({
      status: 401,
      code: "reauth_required",
      clearSession: true,
    });
    expect(proxyFailure(new IntervalsRequestError("network"))).toMatchObject({
      status: 502,
      code: "upstream_error",
    });
    expect(proxyFailure(new IntervalsRequestError("rate_limited"))).toMatchObject({
      status: 429,
      code: "rate_limited",
    });
  });
});
