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

  it("maps M2 activity detail, interval and stream routes", () => {
    expect(
      resolveProxyTarget("GET", ["activity", "i203735252"], session),
    ).toEqual({
      resource: "activity",
      upstreamPath: "/activity/i203735252",
    });
    expect(
      resolveProxyTarget(
        "GET",
        ["activity", "i203735252"],
        session,
        new URLSearchParams(),
      ),
    ).toEqual({
      resource: "activity",
      upstreamPath: "/activity/i203735252",
    });
    expect(
      resolveProxyTarget(
        "GET",
        ["activity", "i203735252", "intervals"],
        session,
      ),
    ).toEqual({
      resource: "activity_intervals",
      upstreamPath: "/activity/i203735252/intervals",
    });
    expect(
      resolveProxyTarget(
        "GET",
        ["activity", "i203735252", "streams"],
        session,
        new URLSearchParams({ types: "time,distance,latlng,watts" }),
      ),
    ).toEqual({
      resource: "activity_streams",
      upstreamPath: "/activity/i203735252/streams.json",
      query: { types: "time,distance,latlng,watts" },
    });
    expect(
      resolveProxyTarget("get", ["activity", "16639341172"], session),
    ).not.toBeNull();
  });

  it("rejects invalid activity ids and extra path segments", () => {
    const blocked: string[][] = [
      ["activity"],
      ["activity", ""],
      ["activity", "-start"],
      ["activity", "_start"],
      ["activity", "a b"],
      ["activity", "a/b"],
      ["activity", "a.b"],
      ["activity", "a?types=time"],
      ["activity", "a".repeat(81)],
      ["activity", "i12345", ""],
      ["activity", "i12345", "laps"],
      ["activity", "i12345", "streams", "extra"],
      ["activity", "i12345", "intervals", "extra"],
      ["activity", "..%2F..%2Fathlete"],
    ];
    for (const segments of blocked) {
      expect(
        resolveProxyTarget(
          "GET",
          segments,
          session,
          new URLSearchParams({ types: "time" }),
        ),
      ).toBeNull();
    }
    expect(
      resolveProxyTarget("GET", ["activity", "a".repeat(80)], session),
    ).not.toBeNull();
  });

  it("rejects query strings on detail and interval routes", () => {
    for (const segments of [
      ["activity", "i12345"],
      ["activity", "i12345", "intervals"],
    ]) {
      expect(
        resolveProxyTarget(
          "GET",
          segments,
          session,
          new URLSearchParams({ fields: "all" }),
        ),
      ).toBeNull();
    }
  });

  it("accepts only a clean stream type list", () => {
    const valid = new URLSearchParams({
      types: "time,distance,latlng,altitude,velocity_smooth,watts,heartrate,cadence,temp,grade_smooth",
    });
    expect(
      resolveProxyTarget(
        "GET",
        ["activity", "i12345", "streams"],
        session,
        valid,
      ),
    ).not.toBeNull();

    const invalid: (URLSearchParams | undefined)[] = [
      undefined,
      new URLSearchParams(),
      new URLSearchParams({ type: "time" }),
      new URLSearchParams({ types: "" }),
      new URLSearchParams({ types: "," }),
      new URLSearchParams({ types: "time," }),
      new URLSearchParams({ types: "time,,distance" }),
      new URLSearchParams({ types: "time,time" }),
      new URLSearchParams({ types: "raw_watts" }),
      new URLSearchParams({ types: "time,secret" }),
      new URLSearchParams({ types: "TIME" }),
      new URLSearchParams({
        types: "time,distance,latlng,altitude,velocity_smooth,watts,heartrate,cadence,temp,grade_smooth,time",
      }),
      new URLSearchParams({ types: "time", fields: "all" }),
      new URLSearchParams({ types: "time", types2: "distance" }),
      new URLSearchParams([
        ["types", "time"],
        ["types", "distance"],
      ]),
    ];
    for (const params of invalid) {
      expect(
        resolveProxyTarget(
          "GET",
          ["activity", "i12345", "streams"],
          session,
          params,
        ),
      ).toBeNull();
    }
  });

  it("accepts M2 activity routes with lowercase get only", () => {
    const methodChecks: [string, string[], URLSearchParams | undefined][] = [
      ["activity", ["activity", "i12345"], undefined],
      ["activity", ["activity", "i12345", "intervals"], undefined],
      [
        "activity",
        ["activity", "i12345", "streams"],
        new URLSearchParams({ types: "time" }),
      ],
    ];
    for (const method of ["POST", "PUT", "PATCH", "DELETE", "HEAD"]) {
      for (const [, segments, query] of methodChecks) {
        expect(resolveProxyTarget(method, segments, session, query)).toBeNull();
      }
    }
    for (const [, segments, query] of methodChecks) {
      expect(resolveProxyTarget("get", segments, session, query)).not.toBeNull();
    }
  });
});
