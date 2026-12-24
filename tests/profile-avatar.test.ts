import { describe, expect, it } from "vitest";
import {
  avatarUpstreamUrl,
  DEFAULT_AVATAR_API_BASE,
  DEFAULT_AVATAR_ROUTE_PREFIX,
  defaultAvatarUrl,
  isValidAvatarDataUrl,
  isValidAvatarKey,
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

  it("builds a stable same-origin default avatar without sending the raw name", () => {
    const url = defaultAvatarUrl("Sawyer Bobk");
    expect(url.startsWith(DEFAULT_AVATAR_ROUTE_PREFIX)).toBe(true);
    const key = url.slice(DEFAULT_AVATAR_ROUTE_PREFIX.length);
    expect(key.length).toBeGreaterThan(0);
    expect(isValidAvatarKey(key)).toBe(true);
    expect(key).not.toContain("sawyer");
    expect(url.toLowerCase()).not.toContain("sawyer");
    // Same input gives the same avatar across browsers and page loads.
    expect(defaultAvatarUrl("Sawyer Bobk")).toBe(url);
    expect(defaultAvatarUrl("  sawyer bobk  ")).toBe(url);
    // Different people get different default avatars.
    expect(defaultAvatarUrl("Someone Else")).not.toBe(url);
    expect(defaultAvatarUrl("Someone Else")).not.toContain("Someone");
    // The server-side proxy builds the upstream DiceBear URL.
    const upstream = new URL(avatarUpstreamUrl(key));
    expect(upstream.origin + upstream.pathname).toBe(DEFAULT_AVATAR_API_BASE);
    expect(upstream.origin + upstream.pathname).toBe(
      "https://api.dicebear.com/11.x/lorelei/svg",
    );
    expect(upstream.searchParams.get("backgroundColor")).toBe(
      "fbe4da,b6f0e6,fbe8dc,dcf5ef",
    );
    // DiceBear rejects percent-encoded commas with HTTP 400.
    expect(avatarUpstreamUrl(key)).toContain(
      "backgroundColor=fbe4da,b6f0e6,fbe8dc,dcf5ef",
    );
    expect(avatarUpstreamUrl(key)).not.toContain("%2C");
    expect(upstream.searchParams.get("seed")).toBe(key);
  });

  it("uses one fallback avatar for empty seeds and rejects odd keys", () => {
    const fallback = defaultAvatarUrl();
    expect(fallback).toBe("/api/avatar/zone2-athlete");
    expect(defaultAvatarUrl(null)).toBe(fallback);
    expect(defaultAvatarUrl("   ")).toBe(fallback);
    expect(isValidAvatarKey("zone2-athlete")).toBe(true);
    expect(isValidAvatarKey("../secret")).toBe(false);
    expect(isValidAvatarKey("UPPER")).toBe(false);
    expect(isValidAvatarKey("a".repeat(41))).toBe(false);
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
