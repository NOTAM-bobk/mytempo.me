import { describe, expect, it } from "vitest";
import { resolveProxyTarget } from "@/lib/intervals/proxy-policy";

const session = { athleteId: "i12345" };

describe("resolveProxyTarget", () => {
  it("maps the profile shortcut to the connected athlete", () => {
    expect(resolveProxyTarget("GET", ["athlete", "0"], session)).toEqual({
      upstreamPath: "/athlete/i12345",
    });
  });

  it("accepts lowercase get only", () => {
    expect(resolveProxyTarget("get", ["athlete", "0"], session)).toEqual({
      upstreamPath: "/athlete/i12345",
    });
    expect(resolveProxyTarget("POST", ["athlete", "0"], session)).toBeNull();
    expect(resolveProxyTarget("PUT", ["athlete", "0"], session)).toBeNull();
    expect(resolveProxyTarget("DELETE", ["athlete", "0"], session)).toBeNull();
  });

  it("rejects every path that is not on the M0 allowlist", () => {
    const blocked: string[][] = [
      [],
      ["athlete"],
      ["athlete", "0", ""],
      ["athlete", "0", ".."],
      ["athlete", "0", "events"],
      ["athlete", "i99999"],
      ["athlete", "..%2F..%2F"],
      ["athlete", "0?oldest=2026-01-01"],
      ["activity", "a1"],
      ["athlete", "0", "wellness"],
    ];

    for (const segments of blocked) {
      expect(resolveProxyTarget("GET", segments, session)).toBeNull();
    }
  });
});
