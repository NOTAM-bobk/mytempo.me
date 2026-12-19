import { describe, expect, it } from "vitest";
import {
  ACTIVITY_ZONE_FIELDS,
  resolveEventMutationTarget,
  resolveProxyTarget,
  WELLNESS_RANGE_FIELDS,
} from "@/lib/intervals/proxy-policy";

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

  it("maps M3 wellness range and zone summary routes", () => {
    const wellness = resolveProxyTarget(
      "GET",
      ["athlete", "0", "wellness"],
      session,
      range("2026-09-01", "2026-09-30"),
    );
    expect(wellness).toMatchObject({
      resource: "wellnessRange",
      upstreamPath: "/athlete/i12345/wellness",
      query: { oldest: "2026-09-01", newest: "2026-09-30" },
    });
    expect(wellness?.query?.fields).toBe(WELLNESS_RANGE_FIELDS.join(","));
    const wellnessFields = (wellness?.query?.fields ?? "").split(",");
    for (const field of [
      "id",
      "ctl",
      "atl",
      "rampRate",
      "weight",
      "restingHR",
      "hrv",
      "sleepSecs",
      "sleepScore",
      "readiness",
      "steps",
    ]) {
      expect(wellnessFields).toContain(field);
    }
    for (const field of ["comments", "menstrualPhase", "bloodGlucose", "mood"]) {
      expect(wellnessFields).not.toContain(field);
    }

    const zones = resolveProxyTarget(
      "GET",
      ["athlete", "0", "activity-zones"],
      session,
      range("2026-09-01", "2026-09-30"),
    );
    expect(zones).toMatchObject({
      resource: "activityZones",
      upstreamPath: "/athlete/i12345/activities",
      query: { oldest: "2026-09-01", newest: "2026-09-30" },
    });
    expect(zones?.query?.fields).toBe(ACTIVITY_ZONE_FIELDS.join(","));
    const fields = (zones?.query?.fields ?? "").split(",");
    for (const field of [
      "icu_hr_zones",
      "icu_hr_zone_times",
      "icu_zone_times",
      "icu_power_zones",
      "icu_ftp",
      "pace_zones",
      "threshold_pace",
      "pace_zone_times",
      "gap_zone_times",
      "use_gap_zone_times",
    ]) {
      expect(fields).toContain(field);
    }
    expect(fields).not.toContain("icu_api_key");
    expect(fields).not.toContain("email");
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
      ["athlete", "0", "wellness", "2026-12-18", "extra"],
      ["athlete", "i99999"],
      ["athlete", "..%2F..%2F"],
      ["athlete", "0?oldest=2026-01-01"],
      ["athlete", "0", "curves"],
      ["athlete", "0", "curves", "heartrate"],
      ["athlete", "0", "sport-settings", "extra"],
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
      expect(
        resolveProxyTarget("GET", ["athlete", "0", "wellness"], session, params),
      ).toBeNull();
      expect(
        resolveProxyTarget(
          "GET",
          ["athlete", "0", "activity-zones"],
          session,
          params,
        ),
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

  it("maps M2 activity detail, interval, stream, and nearby routes", () => {
    expect(resolveProxyTarget("GET", ["activity", "i123456"], session)).toEqual({
      resource: "activityDetail",
      upstreamPath: "/activity/i123456",
    });
    expect(
      resolveProxyTarget("GET", ["activity", "i123456", "intervals"], session),
    ).toEqual({
      resource: "activityIntervals",
      upstreamPath: "/activity/i123456/intervals",
    });

    const streams = resolveProxyTarget(
      "GET",
      ["activity", "i123456", "streams"],
      session,
    );
    expect(streams).toMatchObject({
      resource: "activityStreams",
      upstreamPath: "/activity/i123456/streams.json",
    });
    expect(streams?.query?.types).toContain("time");
    expect(streams?.query?.types).toContain("latlng");
    expect(streams?.query?.types).not.toContain("secret");

    expect(
      resolveProxyTarget(
        "GET",
        ["athlete", "0", "activities-around", "i123456"],
        session,
      ),
    ).toEqual({
      resource: "activitiesAround",
      upstreamPath: "/athlete/i12345/activities-around",
      query: { activity_id: "i123456", limit: "30" },
    });
  });

  it("rejects invalid activity ids, extra M2 segments, and query strings", () => {
    const badIds = [
      "",
      ".",
      "..",
      "a/b",
      "a?x=1",
      "a b",
      "-leading",
      "%2e%2e",
      "a".repeat(65),
    ];
    for (const id of badIds) {
      expect(resolveProxyTarget("GET", ["activity", id], session)).toBeNull();
      expect(
        resolveProxyTarget("GET", ["activity", id, "intervals"], session),
      ).toBeNull();
      expect(
        resolveProxyTarget("GET", ["activity", id, "streams"], session),
      ).toBeNull();
      expect(
        resolveProxyTarget(
          "GET",
          ["athlete", "0", "activities-around", id],
          session,
        ),
      ).toBeNull();
    }

    const blocked: string[][] = [
      ["activity"],
      ["activity", "i123", ""],
      ["activity", "i123", "file"],
      ["activity", "i123", "map"],
      ["activity", "i123", "streams", "extra"],
      ["activity", "i123", "intervals", "extra"],
      ["athlete", "0", "activities-around"],
      ["activity", "i123", "streams", "extra"],
    ];
    for (const segments of blocked) {
      expect(resolveProxyTarget("GET", segments, session)).toBeNull();
    }

    const query = new URLSearchParams({ types: "watts" });
    expect(
      resolveProxyTarget("GET", ["activity", "i123"], session, query),
    ).toBeNull();
    expect(
      resolveProxyTarget("GET", ["activity", "i123", "intervals"], session, query),
    ).toBeNull();
    expect(
      resolveProxyTarget("GET", ["activity", "i123", "streams"], session, query),
    ).toBeNull();
    expect(
      resolveProxyTarget(
        "GET",
        ["athlete", "0", "activities-around", "i123"],
        session,
        new URLSearchParams({ limit: "500" }),
      ),
    ).toBeNull();
  });

  it("rejects invalid M3 range routes and non-GET methods", () => {
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      expect(
        resolveProxyTarget(
          method,
          ["athlete", "0", "wellness"],
          session,
          range("2026-09-01", "2026-09-30"),
        ),
      ).toBeNull();
      expect(
        resolveProxyTarget(
          method,
          ["athlete", "0", "activity-zones"],
          session,
          range("2026-09-01", "2026-09-30"),
        ),
      ).toBeNull();
    }

    for (const segments of [
      ["athlete", "0", "wellness", "extra"],
      ["athlete", "0", "activity-zones", "extra"],
      ["athlete", "0", "activity-zones", "2026-12-18"],
    ]) {
      expect(
        resolveProxyTarget(
          "GET",
          segments,
          session,
          range("2026-09-01", "2026-09-30"),
        ),
      ).toBeNull();
    }

    expect(
      resolveProxyTarget(
        "GET",
        ["athlete", "0", "activity-zones"],
        session,
        new URLSearchParams({
          oldest: "2026-09-01",
          newest: "2026-09-30",
          fields: "icu_api_key",
        }),
      ),
    ).toBeNull();
  });

  it("maps M5 sport settings and curve routes", () => {
    expect(
      resolveProxyTarget(
        "GET",
        ["athlete", "0", "sport-settings"],
        session,
        new URLSearchParams(),
      ),
    ).toEqual({
      resource: "sportSettings",
      upstreamPath: "/athlete/i12345/sport-settings",
    });

    expect(
      resolveProxyTarget(
        "GET",
        ["athlete", "0", "curves", "power"],
        session,
        new URLSearchParams({
          curves: "r.2026-09-01.2026-11-29,r.2026-06-03.2026-08-31",
        }),
      ),
    ).toEqual({
      resource: "athleteCurves",
      curveKind: "power",
      upstreamPath: "/athlete/i12345/power-curves.json",
      query: {
        type: "Ride",
        curves: "r.2026-09-01.2026-11-29,r.2026-06-03.2026-08-31",
      },
    });

    expect(
      resolveProxyTarget(
        "GET",
        ["athlete", "0", "curves", "pace"],
        session,
        new URLSearchParams({ curves: "all" }),
      ),
    ).toEqual({
      resource: "athleteCurves",
      curveKind: "pace",
      upstreamPath: "/athlete/i12345/pace-curves.json",
      query: { type: "Run", curves: "all" },
    });
  });

  it("rejects invalid M5 curve specs and queries", () => {
    const badParams = [
      undefined,
      new URLSearchParams(),
      new URLSearchParams({ curves: "" }),
      new URLSearchParams({ curves: "all,all" }),
      new URLSearchParams({ curves: "all,r.2026-01-01.2026-02-01,r.2026-03-01.2026-04-01" }),
      new URLSearchParams({ curves: "42d" }),
      new URLSearchParams({ curves: "r.2026-02-30.2026-03-01" }),
      new URLSearchParams({ curves: "r.2026-03-01.2026-02-01" }),
      new URLSearchParams({ curves: "r.1999-12-31.2000-01-31" }),
      new URLSearchParams({ curves: "r.2026-01-01.2101-01-01" }),
      new URLSearchParams({ curves: "r.2000-01-01.2050-01-01" }),
      new URLSearchParams({ curves: "all", type: "Run" }),
      new URLSearchParams([
        ["curves", "all"],
        ["curves", "all"],
      ]),
    ];
    for (const params of badParams) {
      expect(
        resolveProxyTarget(
          "GET",
          ["athlete", "0", "curves", "power"],
          session,
          params,
        ),
      ).toBeNull();
    }

    for (const segments of [
      ["athlete", "0", "curves"],
      ["athlete", "0", "curves", "power", "extra"],
      ["athlete", "0", "curves", "heartrate"],
    ]) {
      expect(
        resolveProxyTarget(
          "GET",
          segments,
          session,
          new URLSearchParams({ curves: "all" }),
        ),
      ).toBeNull();
    }

    expect(
      resolveProxyTarget(
        "GET",
        ["athlete", "0", "sport-settings"],
        session,
        new URLSearchParams({ fields: "all" }),
      ),
    ).toBeNull();

    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      expect(
        resolveProxyTarget(
          method,
          ["athlete", "0", "sport-settings"],
          session,
        ),
      ).toBeNull();
      expect(
        resolveProxyTarget(
          method,
          ["athlete", "0", "curves", "power"],
          session,
          new URLSearchParams({ curves: "all" }),
        ),
      ).toBeNull();
    }
  });

  it("allows only event creates, updates, and deletes for writes", () => {
    expect(
      resolveEventMutationTarget(
        "POST",
        ["athlete", "0", "events"],
        session,
        new URLSearchParams(),
      ),
    ).toEqual({
      method: "POST",
      eventId: null,
      upstreamPath: "/athlete/i12345/events",
      query: { upsertOnUid: "false" },
    });
    expect(
      resolveEventMutationTarget(
        "put",
        ["athlete", "0", "events", "9010"],
        session,
      ),
    ).toEqual({
      method: "PUT",
      eventId: "9010",
      upstreamPath: "/athlete/i12345/events/9010",
    });
    expect(
      resolveEventMutationTarget(
        "DELETE",
        ["athlete", "0", "events", "9010"],
        session,
      ),
    ).toEqual({
      method: "DELETE",
      eventId: "9010",
      upstreamPath: "/athlete/i12345/events/9010",
    });
  });

  it("rejects write queries, bad event ids, and non-event write routes", () => {
    const query = new URLSearchParams({ upsertOnUid: "true" });
    expect(
      resolveEventMutationTarget(
        "POST",
        ["athlete", "0", "events"],
        session,
        query,
      ),
    ).toBeNull();
    for (const id of ["0", "-1", "1.5", "abc", "9001/extra", "9001?x=1", "9001 "] ) {
      expect(
        resolveEventMutationTarget(
          "PUT",
          ["athlete", "0", "events", id],
          session,
        ),
      ).toBeNull();
      expect(
        resolveEventMutationTarget(
          "DELETE",
          ["athlete", "0", "events", id],
          session,
        ),
      ).toBeNull();
    }
    expect(
      resolveEventMutationTarget(
        "POST",
        ["athlete", "0", "events", "9001"],
        session,
      ),
    ).toBeNull();
    expect(
      resolveEventMutationTarget(
        "PUT",
        ["athlete", "0", "events"],
        session,
      ),
    ).toBeNull();
    expect(
      resolveEventMutationTarget(
        "DELETE",
        ["athlete", "0", "events"],
        session,
      ),
    ).toBeNull();
    expect(
      resolveEventMutationTarget(
        "PATCH",
        ["athlete", "0", "events", "9001"],
        session,
      ),
    ).toBeNull();
    expect(
      resolveEventMutationTarget(
        "POST",
        ["athlete", "0", "activities"],
        session,
      ),
    ).toBeNull();
    expect(
      resolveEventMutationTarget(
        "POST",
        ["athlete", "i99999", "events"],
        session,
      ),
    ).toBeNull();
    expect(
      resolveEventMutationTarget(
        "PUT",
        ["athlete", "0", "events", "9001", "extra"],
        session,
      ),
    ).toBeNull();
  });

  it("rejects non-GET methods on M2 routes", () => {
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      expect(
        resolveProxyTarget(method, ["activity", "i123"], session),
      ).toBeNull();
      expect(
        resolveProxyTarget(method, ["activity", "i123", "streams"], session),
      ).toBeNull();
      expect(
        resolveProxyTarget(
          method,
          ["athlete", "0", "activities-around", "i123"],
          session,
        ),
      ).toBeNull();
    }
  });
});
