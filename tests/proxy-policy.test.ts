import { describe, expect, it } from "vitest";
import { resolveProxyTarget } from "@/lib/intervals/proxy-policy";

const session = { athleteId: "i12345" };

function range(oldest: string, newest: string): URLSearchParams {
  return new URLSearchParams({ oldest, newest });
}

describe("resolveProxyTarget", () => {
  it("maps the profile shortcut to the connected athlete", () => {
    expect(resolveProxyTarget("GET", ["athlete", "0"], session)).toEqual({
      resource: "athlete",
      upstreamPath: "/athlete/i12345",
    });
    expect(
      resolveProxyTarget(
        "GET",
        ["athlete", "0"],
        session,
        new URLSearchParams(),
      ),
    ).toEqual({
      resource: "athlete",
      upstreamPath: "/athlete/i12345",
    });
  });

  it("maps activity and event range requests", () => {
    expect(
      resolveProxyTarget(
        "GET",
        ["athlete", "0", "activities"],
        session,
        range("2026-09-01", "2026-09-30"),
      ),
    ).toEqual({
      resource: "activities",
      upstreamPath: "/athlete/i12345/activities",
      query: { oldest: "2026-09-01", newest: "2026-09-30" },
    });

    expect(
      resolveProxyTarget(
        "GET",
        ["athlete", "0", "events"],
        session,
        range("2026-09-01", "2026-09-30"),
      ),
    ).toEqual({
      resource: "events",
      upstreamPath: "/athlete/i12345/events",
      query: { oldest: "2026-09-01", newest: "2026-09-30" },
    });
  });

  it("maps a wellness request for one valid day", () => {
    expect(
      resolveProxyTarget(
        "GET",
        ["athlete", "0", "wellness", "2026-12-18"],
        session,
        new URLSearchParams(),
      ),
    ).toEqual({
      resource: "wellness",
      upstreamPath: "/athlete/i12345/wellness/2026-12-18",
    });
  });

  it("accepts lowercase get only", () => {
    const query = range("2026-09-01", "2026-09-30");
    expect(
      resolveProxyTarget("get", ["athlete", "0"], session),
    ).toEqual({
      resource: "athlete",
      upstreamPath: "/athlete/i12345",
    });
    expect(
      resolveProxyTarget("get", ["athlete", "0", "activities"], session, query),
    ).not.toBeNull();

    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      expect(resolveProxyTarget(method, ["athlete", "0"], session)).toBeNull();
      expect(
        resolveProxyTarget(method, ["athlete", "0", "activities"], session, query),
      ).toBeNull();
      expect(
        resolveProxyTarget(
          method,
          ["athlete", "0", "wellness", "2026-12-18"],
          session,
        ),
      ).toBeNull();
    }
  });

  it("rejects every path that is not on the M1 allowlist", () => {
    const blocked: string[][] = [
      [],
      ["athlete"],
      ["athlete", "0", ""],
      ["athlete", "0", ".."],
      ["athlete", "0", "activities", "extra"],
      ["athlete", "0", "events", "12"],
      ["athlete", "0", "wellness"],
      ["athlete", "0", "wellness", "2026-12-18", "extra"],
      ["athlete", "i99999"],
      ["athlete", "..%2F..%2F"],
      ["athlete", "0?oldest=2026-01-01"],
      ["activity", "a1"],
      ["athlete", "0", "curves"],
      ["athlete", "0", "sport-settings"],
    ];

    for (const segments of blocked) {
      expect(
        resolveProxyTarget(
          "GET",
          segments,
          session,
          range("2026-09-01", "2026-09-30"),
        ),
      ).toBeNull();
    }
  });

  it("requires both range parameters for activities and events", () => {
    for (const params of [
      undefined,
      new URLSearchParams(),
      new URLSearchParams({ oldest: "2026-09-01" }),
      new URLSearchParams({ newest: "2026-09-30" }),
      new URLSearchParams({
        oldest: "2026-09-01",
        newest: "2026-09-30",
        fields: "icu_api_key",
      }),
      new URLSearchParams({
        oldest: "2026-09-01",
        newest: "2026-09-30",
        limit: "500",
      }),
      new URLSearchParams([
        ["oldest", "2026-09-01"],
        ["oldest", "2026-09-02"],
        ["newest", "2026-09-30"],
      ]),
    ]) {
      expect(
        resolveProxyTarget("GET", ["athlete", "0", "activities"], session, params),
      ).toBeNull();
      expect(
        resolveProxyTarget("GET", ["athlete", "0", "events"], session, params),
      ).toBeNull();
    }
  });

  it("rejects invalid dates, reversed ranges, and oversized ranges", () => {
    const badRanges: [string, string][] = [
      ["2026-02-30", "2026-03-01"],
      ["2026-13-01", "2026-12-31"],
      ["2026-9-1", "2026-09-30"],
      ["1999-12-31", "2000-01-31"],
      ["2026-01-01", "2101-01-01"],
      ["2026-09-30", "2026-09-01"],
      ["2000-01-01", "2050-01-01"],
      ["2026-09-01T00:00:00", "2026-09-30"],
    ];

    for (const [oldest, newest] of badRanges) {
      expect(
        resolveProxyTarget(
          "GET",
          ["athlete", "0", "activities"],
          session,
          range(oldest, newest),
        ),
      ).toBeNull();
    }

    expect(
      resolveProxyTarget(
        "GET",
        ["athlete", "0", "activities"],
        session,
        range("2026-01-01", "2026-12-31"),
      ),
    ).not.toBeNull();
  });

  it("rejects query strings on profile and wellness routes", () => {
    expect(
      resolveProxyTarget(
        "GET",
        ["athlete", "0"],
        session,
        new URLSearchParams({ x: "1" }),
      ),
    ).toBeNull();
    expect(
      resolveProxyTarget(
        "GET",
        ["athlete", "0", "wellness", "2026-12-18"],
        session,
        new URLSearchParams({ fields: "all" }),
      ),
    ).toBeNull();
  });

  it("rejects invalid wellness dates", () => {
    for (const date of [
      "2026-02-30",
      "2026-12-18T00:00:00",
      "2026-12-18?x=1",
      "1999-12-31",
      "2101-01-01",
      "today",
    ]) {
      expect(
        resolveProxyTarget(
          "GET",
          ["athlete", "0", "wellness", date],
          session,
        ),
      ).toBeNull();
    }
  });
});
