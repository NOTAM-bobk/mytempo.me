import { describe, expect, it } from "vitest";
import { buildCsp, createNonce } from "@/lib/security/csp";

describe("createNonce", () => {
  it("returns a fresh base64 nonce for each call", () => {
    const first = createNonce();
    const second = createNonce();

    expect(first).toMatch(/^[A-Za-z0-9+/]+={0,2}$/);
    expect(first.length).toBeGreaterThanOrEqual(20);
    expect(first).not.toBe(second);
  });
});

describe("buildCsp", () => {
  it("uses a nonce and strict-dynamic for production scripts", () => {
    const csp = buildCsp("TEST_NONCE", { isDev: false, isHttps: true });

    expect(csp).toContain(
      "script-src 'self' 'nonce-TEST_NONCE' 'strict-dynamic'",
    );
    const directives = csp.split("; ");
    expect(directives).toContain(
      "script-src 'self' 'nonce-TEST_NONCE' 'strict-dynamic'",
    );
    expect(csp).not.toContain("'unsafe-eval'");
    expect(directives).toContain("style-src 'self' 'nonce-TEST_NONCE'");
    expect(directives).toContain("style-src-attr 'unsafe-inline'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("upgrade-insecure-requests");
    expect(csp).not.toContain("\n");
  });

  it("allows same-origin avatars, OpenStreetMap tiles, and Google Tag Manager as images and nothing broader", () => {
    const csp = buildCsp("TEST_NONCE", { isDev: false, isHttps: true });
    const imgSrc = csp
      .split("; ")
      .find((directive) => directive.startsWith("img-src "));
    expect(imgSrc).toBe(
      "img-src 'self' blob: data: https://tile.openstreetmap.org https://*.tile.openstreetmap.org https://www.googletagmanager.com https://*.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com",
    );
    expect(csp).not.toContain("img-src *");
    expect(csp).not.toContain("https:;");
  });

  it("does not upgrade insecure requests for local http testing", () => {
    const csp = buildCsp("N", { isDev: false, isHttps: false });
    expect(csp).not.toContain("upgrade-insecure-requests");
  });

  it("allows development tooling only in dev mode", () => {
    const csp = buildCsp("N", { isDev: true, isHttps: false });
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).toContain("style-src 'self' 'unsafe-inline'");
    expect(csp).toContain(
      "connect-src 'self' https://www.googletagmanager.com https://*.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com https://app.datasite.sh ws: wss:",
    );
    expect(csp).not.toContain("upgrade-insecure-requests");
  });
});
