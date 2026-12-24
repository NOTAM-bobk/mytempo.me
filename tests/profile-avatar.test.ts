import { describe, expect, it } from "vitest";
import {
  DEFAULT_AVATAR_API_BASE,
  defaultAvatarUrl,
  isValidAvatarDataUrl,
  parseStoredAvatar,
  PROFILE_AVATAR_MAX_DATA_URL_LENGTH,
  validateAvatarFile,
} from "@/lib/profile-avatar";

describe("profile avatar helpers", () => {
  it("accepts PNG, JPEG, and WebP data URLs only", () => {
    expect(isValidAvatarDataUrl("data:image/png;base64,iVBORw0KGgo=")).toBe(
      true,
    );
    expect(isValidAvatarDataUrl("data:image/jpeg;base64,/9j/4AAQ")).toBe(true);
    expect(isValidAvatarDataUrl("data:image/webp;base64,UklGRh4AAABX")).toBe(
      true,
    );
    expect(isValidAvatarDataUrl("data:image/gif;base64,R0lGODlhAQAB")).toBe(
      false,
    );
    expect(isValidAvatarDataUrl("https://example.com/avatar.png")).toBe(false);
    expect(isValidAvatarDataUrl("data:text/html;base64,PHNjcmlwdD4=")).toBe(
      false,
    );
    expect(isValidAvatarDataUrl("data:image/png;base64,")).toBe(false);
    expect(isValidAvatarDataUrl(`data:image/png;base64,${"A".repeat(700_000)}`)).toBe(
      false,
    );
    expect(isValidAvatarDataUrl(null)).toBe(false);
  });

  it("parses stored values and rejects corrupt data", () => {
    expect(
      parseStoredAvatar("  data:image/webp;base64,UklGRh4AAABX  "),
    ).toBe("data:image/webp;base64,UklGRh4AAABX");
    expect(parseStoredAvatar(null)).toBeNull();
    expect(parseStoredAvatar("")).toBeNull();
    expect(parseStoredAvatar("not-an-image")).toBeNull();
    expect(parseStoredAvatar("data:image/png;base64,<script>")).toBeNull();
    expect(PROFILE_AVATAR_MAX_DATA_URL_LENGTH).toBe(700_000);
  });

  it("builds a stable DiceBear default avatar without sending the raw name", () => {
    const url = defaultAvatarUrl("Sawyer Bobk");
    const parsed = new URL(url);
    expect(parsed.origin + parsed.pathname).toBe(DEFAULT_AVATAR_API_BASE);
    expect(parsed.origin + parsed.pathname).toBe(
      "https://api.dicebear.com/11.x/lorelei/svg",
    );
    expect(parsed.searchParams.get("backgroundColor")).toBe(
      "fbe4da,b6f0e6,fbe8dc,dcf5ef",
    );
    // DiceBear rejects percent-encoded commas with HTTP 400.
    expect(url).toContain("backgroundColor=fbe4da,b6f0e6,fbe8dc,dcf5ef");
    expect(url).not.toContain("%2C");
    const seed = parsed.searchParams.get("seed") ?? "";
    expect(seed.length).toBeGreaterThan(0);
    expect(seed).not.toContain("Sawyer");
    expect(url.toLowerCase()).not.toContain("sawyer");
    // Same input gives the same avatar across browsers and page loads.
    expect(defaultAvatarUrl("Sawyer Bobk")).toBe(url);
    expect(defaultAvatarUrl("  sawyer bobk  ")).toBe(url);
    // Different people get different default avatars.
    expect(defaultAvatarUrl("Someone Else")).not.toBe(url);
    expect(defaultAvatarUrl("Someone Else")).not.toContain("Someone");
  });

  it("uses one fallback avatar for empty seeds", () => {
    const fallback = defaultAvatarUrl();
    expect(defaultAvatarUrl(null)).toBe(fallback);
    expect(defaultAvatarUrl("   ")).toBe(fallback);
    const parsed = new URL(fallback);
    expect(parsed.searchParams.get("seed")).toBe("zone2-athlete");
    expect(fallback.startsWith("https://api.dicebear.com/11.x/lorelei/svg?")).toBe(
      true,
    );
  });

  it("validates picked files by type and size", () => {
    expect(validateAvatarFile({ type: "image/png", size: 1_000 })).toBeNull();
    expect(validateAvatarFile({ type: "image/jpeg", size: 1_000 })).toBeNull();
    expect(validateAvatarFile({ type: "image/webp", size: 1_000 })).toBeNull();
    expect(validateAvatarFile({ type: "image/gif", size: 1_000 })).toBeNull();
    expect(validateAvatarFile({ type: "image/svg+xml", size: 1_000 })).toBe(
      "Choose a PNG, JPG, WebP, or GIF image.",
    );
    expect(validateAvatarFile({ type: "image/png", size: 0 })).toBe(
      "That file is empty. Choose another image.",
    );
    expect(
      validateAvatarFile({ type: "image/png", size: 8 * 1024 * 1024 + 1 }),
    ).toBe("Choose an image up to 8 MB.");
  });
});
