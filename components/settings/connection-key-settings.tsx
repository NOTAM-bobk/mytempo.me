"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Cloud, HardDrive, KeyRound, LoaderCircle, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { ApiClientError, apiJson } from "@/lib/api-client";
import { cn } from "@/lib/utils";

type KeyStorage = "account" | "local";

const STORAGE_OPTIONS: readonly {
  id: KeyStorage;
  title: string;
  description: string;
  icon: typeof Cloud;
}[] = [
  {
    id: "account",
    title: "Save to my account",
    description:
      "Log in on any device and your connections load. Only keys are saved, never activities or fitness data.",
    icon: Cloud,
  },
  {
    id: "local",
    title: "Only this device",
    description:
      "Keys stay in this browser's encrypted cookie. The account copy is deleted, and other devices need to connect again.",
    icon: HardDrive,
  },
];

/**
 * Key storage control in Settings. Account storage is the default. People can
 * switch to this-device-only storage or delete every saved key from the
 * account and this browser. Removing one connection still has its own Remove
 * button beside that connection.
 */
export function ConnectionKeySettings({
  storage,
  hasKeys,
}: {
  storage: KeyStorage;
  hasKeys: boolean;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<"storage" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  async function changeStorage(next: KeyStorage) {
    if (busy || next === storage) return;
    setBusy("storage");
    setError(null);
    setNotice(null);
    try {
      await apiJson<{ ok: true; keyStorage: KeyStorage }>("/api/auth/keys", {
        method: "POST",
        body: JSON.stringify({ action: "setStorage", storage: next }),
      });
      queryClient.clear();
      setNotice(
        next === "account"
          ? "Connection keys now save to your account."
          : "Connection keys now stay on this device only. The account copy was deleted.",
      );
      router.refresh();
    } catch (caught) {
      setError(
        caught instanceof ApiClientError
          ? caught.message
          : "Could not change where keys are saved. Try again.",
      );
    } finally {
      setBusy(null);
    }
  }

  async function deleteKeys() {
    if (busy) return;
    setBusy("delete");
    setError(null);
    setNotice(null);
    try {
      await apiJson<{ ok: true }>("/api/auth/keys", {
        method: "POST",
        body: JSON.stringify({ action: "delete" }),
      });
      queryClient.clear();
      setConfirmingDelete(false);
      setNotice("Saved connection keys were deleted from your account and this device.");
      router.refresh();
    } catch (caught) {
      setError(
        caught instanceof ApiClientError
          ? caught.message
          : "Could not delete saved keys. Try again.",
      );
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="rounded-xl border border-outline bg-surface-muted/40 p-4">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface text-secondary"
        >
          <KeyRound className="size-4" strokeWidth={1.85} />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-medium text-on-surface">
            Where connection keys are saved
          </p>
          <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-muted">
            Keys are encrypted. Only keys are saved, never your activities,
            wellness, or streams.
          </p>
        </div>
      </div>

      <div
        role="radiogroup"
        aria-label="Where connection keys are saved"
        className="mt-3 grid gap-2 sm:grid-cols-2"
      >
        {STORAGE_OPTIONS.map((option) => {
          const selected = storage === option.id;
          const Icon = option.icon;
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={busy !== null}
              onClick={() => void changeStorage(option.id)}
              className={cn(
                "flex items-start gap-3 rounded-xl border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60",
                selected
                  ? "border-primary/60 bg-primary-container/30"
                  : "border-outline bg-surface hover:border-outline-strong hover:bg-surface-muted/60",
              )}
            >
              <Icon
                aria-hidden="true"
                className={cn(
                  "mt-0.5 size-4 shrink-0",
                  selected ? "text-primary" : "text-muted",
                )}
                strokeWidth={1.85}
              />
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-on-surface">
                  {option.title}
                  {selected ? (
                    <span className="rounded-full bg-primary-container px-2 py-0.5 text-[0.65rem] font-semibold leading-none text-on-primary-container">
                      {busy === "storage" ? "Saving..." : "In use"}
                    </span>
                  ) : null}
                </span>
                <span className="mt-1 block text-xs leading-relaxed text-muted">
                  {option.description}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs leading-relaxed text-muted">
          {storage === "account"
            ? hasKeys
              ? "Your connection keys are saved to your account."
              : "No keys are saved to your account yet. Connect a service below to save its key."
            : "Connection keys are saved on this device only."}
        </p>
        {confirmingDelete ? (
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-error">
              Delete every saved key?
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy !== null}
              onClick={() => setConfirmingDelete(false)}
            >
              Cancel
            </Button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void deleteKeys()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-error px-3 text-xs font-semibold text-on-error transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {busy === "delete" ? (
                <LoaderCircle
                  aria-hidden="true"
                  className="size-3.5 animate-spin motion-reduce:animate-none"
                />
              ) : (
                <Trash2 aria-hidden="true" className="size-3.5" />
              )}
              Delete keys
            </button>
          </span>
        ) : (
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => setConfirmingDelete(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-outline px-3 text-xs font-medium text-muted transition-colors hover:border-error/50 hover:text-error focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50"
          >
            <Trash2 aria-hidden="true" className="size-3.5" />
            Delete saved keys
          </button>
        )}
      </div>

      {error ? (
        <InlineAlert tone="error" className="mt-3">
          {error}
        </InlineAlert>
      ) : null}
      {notice ? (
        <p role="status" className="mt-3 text-xs font-medium text-secondary">
          {notice}
        </p>
      ) : null}
    </div>
  );
}
