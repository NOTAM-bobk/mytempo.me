"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { ImagePlus, LoaderCircle, Trash2 } from "lucide-react";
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
 * Profile icon picker. The image is cropped and resized on the device, then
 * kept in localStorage so it never leaves the browser.
 */
export function ProfileIconSettings({ name }: { name?: string | null }) {
  const { avatarUrl, setAvatar } = useProfileAvatar();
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
      if (setAvatar(dataUrl)) {
        setSaved(true);
      } else {
        setError(
          "This browser could not save the icon. It shows until you close this tab.",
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

  function removeAvatar() {
    setSaved(false);
    setError(
      setAvatar(null)
        ? null
        : "This browser could not remove the saved icon.",
    );
  }

  return (
    <div className="grid gap-4 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-8 sm:px-6">
      <div className="min-w-0">
        <p id="profile-icon-label" className="text-sm font-medium text-on-surface">
          Profile icon
        </p>
        <p className="mt-0.5 max-w-md text-sm leading-relaxed text-muted">
          Shown in the top bar, account menu, and Progress. The image is
          resized and saved only in this browser&apos;s local storage.
        </p>
        {error ? (
          <InlineAlert tone="error" className="mt-3">
            {error}
          </InlineAlert>
        ) : null}
        {saved && !error ? (
          <p role="status" className="mt-2 text-xs font-medium text-secondary">
            Profile icon saved on this device.
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-3 sm:justify-self-end">
        <AthleteAvatar name={name} size="xl" />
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
          {busy ? "Saving..." : avatarUrl ? "Change image" : "Add image"}
        </Button>
        {avatarUrl ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={removeAvatar}
            disabled={busy}
            aria-describedby="profile-icon-label"
          >
            <Trash2
              aria-hidden="true"
              className="size-4"
              strokeWidth={1.75}
            />
            Remove
          </Button>
        ) : null}
      </div>
    </div>
  );
}
