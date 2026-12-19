import { afterEach, describe, expect, it, vi } from "vitest";
import {
  SESSION_TTL_SECONDS,
  clearSessionCookieOptions,
  createSessionToken,
  readSessionToken,
  sessionCookieOptions,
} from "@/lib/session";

const NOW = Date.UTC(2026, 11, 18, 12, 0, 0);
const INPUT = { apiKey: "test-api-key-1234567890", athleteId: "i12345" };

afterEach(() => {
  vi.unstubAllEnvs();
  delete process.env.SESSION_SECRET;
});

describe("session token encryption", () => {
  it("round-trips credentials through an encrypted cookie token with no secret set", async () => {
    delete process.env.SESSION_SECRET;

    const token = await createSessionToken(INPUT, NOW);
    const parts = token.split(".");

    expect(parts).toHaveLength(3);
    expect(parts[0]).toBe("v1");
    expect(token).not.toContain(INPUT.apiKey);
    expect(token).not.toContain(INPUT.athleteId);
    expect(token).not.toContain("API_KEY");

    const session = await readSessionToken(token, NOW + 1_000);
    expect(session).not.toBeNull();
    expect(session?.apiKey).toBe(INPUT.apiKey);
    expect(session?.athleteId).toBe(INPUT.athleteId);
    expect(session?.iat).toBe(Math.floor(NOW / 1_000));
    expect(session?.exp).toBe(Math.floor(NOW / 1_000) + SESSION_TTL_SECONDS);
    expect(session?.sid).toMatch(/^[A-Za-z0-9_-]{16,64}$/);
  });

  it("uses a fresh IV and session id for every token", async () => {
    const first = await createSessionToken(INPUT, NOW);
    const second = await createSessionToken(INPUT, NOW);

    expect(first).not.toBe(second);
    expect(first.split(".")[1]).not.toBe(second.split(".")[1]);
  });

  it("rejects a tampered ciphertext or IV", async () => {
    const token = await createSessionToken(INPUT, NOW);
    const [version, iv, cipher] = token.split(".") as [string, string, string];

    const flipped = (value: string, index: number) => {
      const replacement = value[index] === "A" ? "B" : "A";
      return `${value.slice(0, index)}${replacement}${value.slice(index + 1)}`;
    };

    const tamperedCipher = `${version}.${iv}.${flipped(cipher, 6)}`;
    const tamperedIv = `${version}.${flipped(iv, 2)}.${cipher}`;

    expect(await readSessionToken(tamperedCipher, NOW)).toBeNull();
    expect(await readSessionToken(tamperedIv, NOW)).toBeNull();
  });

  it("rejects an expired token", async () => {
    const token = await createSessionToken(INPUT, NOW);
    const justBeforeExpiry = NOW + (SESSION_TTL_SECONDS - 1) * 1_000;
    const atExpiry = NOW + SESSION_TTL_SECONDS * 1_000;

    expect(await readSessionToken(token, justBeforeExpiry)).not.toBeNull();
    expect(await readSessionToken(token, atExpiry)).toBeNull();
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
      expect(await readSessionToken(token, NOW)).toBeNull();
    }
  });

  it("refuses to create a token from unvalidated credentials", async () => {
    await expect(
      createSessionToken({ apiKey: INPUT.apiKey, athleteId: "12345" }, NOW),
    ).rejects.toThrow();
    await expect(
      createSessionToken({ apiKey: "has spaces inside", athleteId: "i12345" }, NOW),
    ).rejects.toThrow();
  });

  it("uses SESSION_SECRET as the key when it is set to 32+ characters", async () => {
    process.env.SESSION_SECRET = "a-custom-secret-that-is-at-least-32-characters";
    const token = await createSessionToken(INPUT, NOW);
    expect(await readSessionToken(token, NOW)).not.toBeNull();

    delete process.env.SESSION_SECRET;
    expect(await readSessionToken(token, NOW)).toBeNull();
  });

  it("ignores a short SESSION_SECRET and uses the built-in key", async () => {
    process.env.SESSION_SECRET = "too-short";
    const token = await createSessionToken(INPUT, NOW);

    delete process.env.SESSION_SECRET;
    expect(await readSessionToken(token, NOW)).not.toBeNull();
  });

  it("falls back to the built-in key in production when SESSION_SECRET is missing", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    delete process.env.SESSION_SECRET;
    const token = await createSessionToken(INPUT, NOW);
    expect(await readSessionToken(token, NOW)).not.toBeNull();

    process.env.SESSION_SECRET = "too-short";
    const shortToken = await createSessionToken(INPUT, NOW);
    delete process.env.SESSION_SECRET;
    expect(await readSessionToken(shortToken, NOW)).not.toBeNull();

    process.env.SESSION_SECRET = "a-production-secret-that-is-32-chars";
    const secretToken = await createSessionToken(INPUT, NOW);
    expect(await readSessionToken(secretToken, NOW)).not.toBeNull();
    expect(await readSessionToken(token, NOW)).toBeNull();
    warn.mockRestore();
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
