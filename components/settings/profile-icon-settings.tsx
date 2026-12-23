"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { ImagePlus, LoaderCircle, RotateCcw } from "lucide-react";
import { AthleteAvatar } from "@/components/app/athlete-avatar";
import { useProfileAvatar } from "@/components/providers/profile-avatar-provider";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import {
  fileToAvatarDataUrl,
  PROFILE_AVATAR_ACCEPT,
  validateAvatarFile,
} from "@/lib/profile-avatar";

/**
 * Profile icon picker. Without a custom image, the avatar comes from the free
 * DiceBear avatar API. A chosen image is cropped and resized on the device,
 * then saved to the signed-in zone2 account. Guests keep it in localStorage.
 */
export function ProfileIconSettings({
  name,
  seed,
}: {
  name?: string | null;
  /** Stable account seed so the preview matches the top bar avatar. */
  seed?: string | null;
}) {
  const { avatarUrl, savedToAccount, setAvatar } = useProfileAvatar();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setSaved(false);
    const problem = validateAvatarFile(file);
    if (problem) {
      setError(problem);
      return;
    }

    setError(null);
    setBusy(true);
    try {
      const dataUrl = await fileToAvatarDataUrl(file);
      if (await setAvatar(dataUrl)) {
        setSaved(true);
      } else {
        setError(
          savedToAccount
            ? "The icon could not be saved to your account. Try again."
            : "This browser could not save the icon. It shows until you close this tab.",
        );
      }
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The image could not be saved. Try another image.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function resetAvatar() {
    setSaved(false);
    setBusy(true);
    try {
      const removed = await setAvatar(null);
      setError(
        removed
          ? null
          : savedToAccount
            ? "The icon could not be reset on your account. Try again."
            : "This browser could not reset the saved icon.",
      );
      if (removed) setSaved(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-8 sm:px-6">
      <div className="min-w-0">
        <p id="profile-icon-label" className="text-sm font-medium text-on-surface">
          Profile icon
        </p>
        <p className="mt-0.5 max-w-md text-sm leading-relaxed text-muted">
          {savedToAccount
            ? "Shown in the top bar, account menu, and Progress. You get a free default avatar from DiceBear, or add your own image. The image is resized on this device and saved to your zone2 account."
            : "Shown in the top bar, account menu, and Progress. You get a free default avatar from DiceBear, or add your own image. The image is resized and saved only in this browser's local storage."}
        </p>
        {error ? (
          <InlineAlert tone="error" className="mt-3">
            {error}
          </InlineAlert>
        ) : null}
        {saved && !error ? (
          <p role="status" className="mt-2 text-xs font-medium text-secondary">
            {avatarUrl
              ? savedToAccount
                ? "Profile icon saved to your account."
                : "Profile icon saved on this device."
              : "Profile icon reset to the default avatar."}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-3 sm:justify-self-end">
        <AthleteAvatar name={name} seed={seed ?? name} size="xl" />
        <input
          ref={inputRef}
          type="file"
          accept={PROFILE_AVATAR_ACCEPT}
          className="sr-only"
          tabIndex={-1}
          aria-label="Choose a profile icon image"
          onChange={handleFile}
        />
        <Button
          variant="outline"
          size="sm"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          aria-describedby="profile-icon-label"
        >
          {busy ? (
            <LoaderCircle
              aria-hidden="true"
              className="size-4 animate-spin"
              strokeWidth={1.75}
            />
          ) : (
            <ImagePlus
              aria-hidden="true"
              className="size-4"
              strokeWidth={1.75}
            />
          )}
          {busy ? "Saving..." : avatarUrl ? "Change image" : "Use my image"}
        </Button>
        {avatarUrl ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void resetAvatar()}
            disabled={busy}
            aria-describedby="profile-icon-label"
          >
            <RotateCcw
              aria-hidden="true"
              className="size-4"
              strokeWidth={1.75}
            />
            Reset to default
          </Button>
        ) : null}
      </div>
    </div>
  );
}
