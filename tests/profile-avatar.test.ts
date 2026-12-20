import { describe, expect, it } from "vitest";
import {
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
