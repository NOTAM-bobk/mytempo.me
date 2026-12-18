import { describe, expect, it } from "vitest";
import {
  MIN_SESSION_SECRET_LENGTH,
  SESSION_TTL_SECONDS,
  SessionConfigError,
  clearSessionCookieOptions,
  createSessionToken,
  readSessionToken,
  sessionCookieOptions,
  validateSessionSecret,
} from "@/lib/session";

const SECRET = "test-secret-that-is-at-least-32-characters-long";
const OTHER_SECRET = "another-secret-that-is-also-32-characters-long!";
const NOW = Date.UTC(2026, 11, 18, 12, 0, 0);
const INPUT = { apiKey: "test-api-key-1234567890", athleteId: "i12345" };

describe("session token encryption", () => {
  it("round-trips credentials through an encrypted cookie token", async () => {
    const token = await createSessionToken(INPUT, SECRET, NOW);
    const parts = token.split(".");

    expect(parts).toHaveLength(3);
    expect(parts[0]).toBe("v1");
    expect(token).not.toContain(INPUT.apiKey);
    expect(token).not.toContain(INPUT.athleteId);
    expect(token).not.toContain("API_KEY");

    const session = await readSessionToken(token, SECRET, NOW + 1_000);
    expect(session).not.toBeNull();
    expect(session?.apiKey).toBe(INPUT.apiKey);
    expect(session?.athleteId).toBe(INPUT.athleteId);
    expect(session?.iat).toBe(Math.floor(NOW / 1_000));
    expect(session?.exp).toBe(Math.floor(NOW / 1_000) + SESSION_TTL_SECONDS);
    expect(session?.sid).toMatch(/^[A-Za-z0-9_-]{16,64}$/);
  });

  it("uses a fresh IV and session id for every token", async () => {
    const first = await createSessionToken(INPUT, SECRET, NOW);
    const second = await createSessionToken(INPUT, SECRET, NOW);

    expect(first).not.toBe(second);
    expect(first.split(".")[1]).not.toBe(second.split(".")[1]);
  });

  it("rejects a tampered ciphertext or IV", async () => {
    const token = await createSessionToken(INPUT, SECRET, NOW);
    const [version, iv, cipher] = token.split(".") as [string, string, string];

    const flipped = (value: string, index: number) => {
      const replacement = value[index] === "A" ? "B" : "A";
      return `${value.slice(0, index)}${replacement}${value.slice(index + 1)}`;
    };

    const tamperedCipher = `${version}.${iv}.${flipped(cipher, 6)}`;
    const tamperedIv = `${version}.${flipped(iv, 2)}.${cipher}`;

    expect(await readSessionToken(tamperedCipher, SECRET, NOW)).toBeNull();
    expect(await readSessionToken(tamperedIv, SECRET, NOW)).toBeNull();
  });

  it("rejects a token decrypted with a different secret", async () => {
    const token = await createSessionToken(INPUT, SECRET, NOW);
    expect(await readSessionToken(token, OTHER_SECRET, NOW)).toBeNull();
  });

  it("rejects an expired token", async () => {
    const token = await createSessionToken(INPUT, SECRET, NOW);
    const justBeforeExpiry = NOW + (SESSION_TTL_SECONDS - 1) * 1_000;
    const atExpiry = NOW + SESSION_TTL_SECONDS * 1_000;

    expect(await readSessionToken(token, SECRET, justBeforeExpiry)).not.toBeNull();
    expect(await readSessionToken(token, SECRET, atExpiry)).toBeNull();
  });

  it("rejects malformed tokens without throwing", async () => {
    const invalid = [
      null,
      undefined,
      "",
      "not-a-token",
      "v1.abc",
      "v1.abc.def.ghi",
      "v2.abc.def",
      "v1.!!!!.def",
      "v1.AAAA.AAAA",
      "v1.AAAAAAAAAAAAAAAA.AAAAAAAAAAAAAAAAAAAAAA",
    ];

    for (const token of invalid) {
      expect(await readSessionToken(token, SECRET, NOW)).toBeNull();
    }
  });

  it("refuses to create a token from unvalidated credentials", async () => {
    await expect(
      createSessionToken({ apiKey: INPUT.apiKey, athleteId: "12345" }, SECRET, NOW),
    ).rejects.toThrow();
    await expect(
      createSessionToken({ apiKey: "has spaces inside", athleteId: "i12345" }, SECRET, NOW),
    ).rejects.toThrow();
  });
});

describe("session secret validation", () => {
  it("accepts a secret with at least 32 characters", () => {
    expect(validateSessionSecret(SECRET)).toBe(SECRET);
    expect(SECRET.length).toBeGreaterThanOrEqual(MIN_SESSION_SECRET_LENGTH);
  });

  it("throws a config error for short, blank, or missing secrets", () => {
    expect(() => validateSessionSecret("short")).toThrow(SessionConfigError);
    expect(() => validateSessionSecret(" ".repeat(40))).toThrow(SessionConfigError);
    expect(() => validateSessionSecret(undefined)).toThrow(SessionConfigError);
    expect(() => validateSessionSecret(null)).toThrow(SessionConfigError);
  });

  it("refuses to read a token when the secret is invalid", async () => {
    const token = await createSessionToken(INPUT, SECRET, NOW);
    await expect(readSessionToken(token, "short", NOW)).rejects.toThrow(
      SessionConfigError,
    );
  });
});

describe("session cookie options", () => {
  it("sets httpOnly, SameSite=Lax, and a 30 day lifetime", () => {
    const options = sessionCookieOptions();
    expect(options.httpOnly).toBe(true);
    expect(options.sameSite).toBe("lax");
    expect(options.path).toBe("/");
    expect(options.maxAge).toBe(30 * 24 * 60 * 60);
  });

  it("clears the cookie immediately", () => {
    const options = clearSessionCookieOptions();
    expect(options.httpOnly).toBe(true);
    expect(options.sameSite).toBe("lax");
    expect(options.path).toBe("/");
    expect(options.maxAge).toBe(0);
    expect(options.expires.getTime()).toBe(0);
  });
});
