import { describe, expect, it } from "vitest";
import { isSameOriginRequest } from "@/lib/security/same-origin";

function request(headers: Record<string, string>): Request {
  return new Request("https://app.example/api/auth/connect", {
    method: "POST",
    headers,
  });
}

describe("isSameOriginRequest", () => {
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
