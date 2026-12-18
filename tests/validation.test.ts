import { describe, expect, it } from "vitest";
import {
  apiKeySchema,
  athleteIdSchema,
  connectRequestSchema,
  firstFieldError,
  normalizeAthleteId,
} from "@/lib/validation";

describe("athlete ID validation", () => {
  it("lowercases and trims athlete IDs", () => {
    expect(normalizeAthleteId("  I12345 ")).toBe("i12345");
    expect(normalizeAthleteId("i12345")).toBe("i12345");
  });

  it("adds the i prefix when a user enters digits only", () => {
    expect(normalizeAthleteId("12345")).toBe("i12345");
    expect(athleteIdSchema.parse(" 987654 ")).toBe("i987654");
  });

  it("rejects IDs that do not look like i12345", () => {
    const invalid = ["", "i", "iabc", "i1234567890123", "user123", "i12 345"];
    for (const value of invalid) {
      expect(athleteIdSchema.safeParse(value).success).toBe(false);
    }
  });
});

describe("API key validation", () => {
  it("trims surrounding whitespace", () => {
    expect(apiKeySchema.parse("  abcdef123456  ")).toBe("abcdef123456");
  });

  it("rejects short keys, keys with spaces, and non-ASCII keys", () => {
    expect(apiKeySchema.safeParse("short").success).toBe(false);
    expect(apiKeySchema.safeParse("two words here").success).toBe(false);
    expect(apiKeySchema.safeParse("key-with-é").success).toBe(false);
    expect(apiKeySchema.safeParse("x".repeat(257)).success).toBe(false);
  });
});

describe("connect request schema", () => {
  it("normalizes valid input into the stored session shape", () => {
    const parsed = connectRequestSchema.parse({
      apiKey: "  test-key-123456  ",
      athleteId: "12345",
    });
    expect(parsed).toEqual({
      apiKey: "test-key-123456",
      athleteId: "i12345",
    });
  });

  it("reports errors for the right field", () => {
    const parsed = connectRequestSchema.safeParse({
      apiKey: "short",
      athleteId: "12345",
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(firstFieldError(parsed.error, "apiKey")).toBeTruthy();
      expect(firstFieldError(parsed.error, "athleteId")).toBeNull();
    }
  });
});
