import { afterEach, describe, expect, it, vi } from "vitest";
import { isSameOriginRequest } from "@/lib/security/same-origin";

function request(headers: Record<string, string>): Request {
  return new Request("https://app.example/api/auth/connect", {
    method: "POST",
    headers,
  });
}

describe("isSameOriginRequest", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("accepts an Origin that matches the Host header", () => {
    expect(
      isSameOriginRequest(
        request({
          origin: "https://app.example",
          host: "app.example",
          "x-forwarded-proto": "https",
        }),
      ),
    ).toBe(true);
  });

  it("accepts a public proxy host from x-forwarded-host", () => {
    expect(
      isSameOriginRequest(
        request({
          origin: "https://training.example.com",
          host: "internal:3000",
          "x-forwarded-host": "training.example.com",
          "x-forwarded-proto": "https",
        }),
      ),
    ).toBe(true);
  });

  it("compares ports and lowercase host names", () => {
    expect(
      isSameOriginRequest(
        request({
          origin: "http://localhost:3000",
          host: "LOCALHOST:3000",
        }),
      ),
    ).toBe(true);
    expect(
      isSameOriginRequest(
        request({
          origin: "http://localhost:3001",
          host: "localhost:3000",
        }),
      ),
    ).toBe(false);
  });

  it("rejects cross-site origins", () => {
    expect(
      isSameOriginRequest(
        request({
          origin: "https://evil.example",
          host: "app.example",
        }),
      ),
    ).toBe(false);
    expect(
      isSameOriginRequest(
        request({
          origin: "https://app.example.evil.com",
          host: "app.example",
        }),
      ),
    ).toBe(false);
  });

  it("rejects protocol mismatches and opaque origins", () => {
    expect(
      isSameOriginRequest(
        request({
          origin: "http://app.example",
          host: "app.example",
          "x-forwarded-proto": "https",
        }),
      ),
    ).toBe(false);
    expect(
      isSameOriginRequest(
        request({
          origin: "null",
          host: "app.example",
        }),
      ),
    ).toBe(false);
  });

  it("uses Sec-Fetch-Site only when Origin is missing", () => {
    expect(
      isSameOriginRequest(
        request({
          host: "app.example",
          "sec-fetch-site": "same-origin",
        }),
      ),
    ).toBe(true);
    expect(
      isSameOriginRequest(
        request({
          host: "app.example",
          "sec-fetch-site": "cross-site",
        }),
      ),
    ).toBe(false);
    expect(isSameOriginRequest(request({ host: "app.example" }))).toBe(false);
  });

  it("accepts an allowlisted dev preview origin when the proxy rewrites Host", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv(
      "ALLOWED_DEV_ORIGINS",
      "pv-demo.freebuff.site, https://second-preview.example",
    );
    const previewRequest = request({
      origin: "https://pv-demo.freebuff.site",
      host: "10.0.0.5:3000",
      "x-forwarded-host": "10.0.0.5:3000",
      "x-forwarded-proto": "https",
    });

    expect(isSameOriginRequest(previewRequest)).toBe(true);
    expect(
      isSameOriginRequest(
        request({
          origin: "https://second-preview.example",
          host: "10.0.0.5:3000",
          "x-forwarded-host": "10.0.0.5:3000",
        }),
      ),
    ).toBe(true);
    expect(
      isSameOriginRequest(
        request({
          origin: "https://evil.example",
          host: "10.0.0.5:3000",
          "x-forwarded-host": "10.0.0.5:3000",
        }),
      ),
    ).toBe(false);
    expect(
      isSameOriginRequest(
        request({
          origin: "https://pv-demo.freebuff.site.evil.example",
          host: "10.0.0.5:3000",
          "x-forwarded-host": "10.0.0.5:3000",
        }),
      ),
    ).toBe(false);
  });

  it("ignores the dev origin list outside development", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ALLOWED_DEV_ORIGINS", "pv-demo.freebuff.site");
    expect(
      isSameOriginRequest(
        request({
          origin: "https://pv-demo.freebuff.site",
          host: "10.0.0.5:3000",
          "x-forwarded-host": "10.0.0.5:3000",
        }),
      ),
    ).toBe(false);
  });

  it("rejects requests when no host header is present", () => {
    expect(
      isSameOriginRequest(
        new Request("https://app.example/api/auth/connect", {
          method: "POST",
          headers: { origin: "https://app.example" },
        }),
      ),
    ).toBe(false);
  });
});
