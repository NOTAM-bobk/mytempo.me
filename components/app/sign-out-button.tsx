"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { LoaderCircle, LogOut } from "lucide-react";
import {
  Button,
  type ButtonSize,
  type ButtonVariant,
} from "@/components/ui/button";
import { clearAccountLocalData } from "@/lib/account/local";
import { clearAccountModeCookie } from "@/lib/account-mode";
import { ApiClientError, apiJson } from "@/lib/api-client";
import { clearOfflineSnapshot } from "@/lib/offline-snapshot";
import { cn } from "@/lib/utils";

export function SignOutButton({
  variant = "outline",
  size = "md",
  className,
  buttonClassName,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  buttonClassName?: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    if (!confirmOpen) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    cancelRef.current?.focus();
    return () => {
      if (dialog.open) dialog.close();
      document.documentElement.style.overflow = previousOverflow;
    };
  }, [confirmOpen]);

  async function handleSignOut() {
    if (isPending) return;
    setIsPending(true);
    setError(null);

    try {
      await apiJson<{ ok: true }>("/api/auth/disconnect", {
        method: "POST",
      });
      await clearOfflineSnapshot();
      // Do not leave one account's progress, brain, automation, or settings
      // behind for the next person who signs in on this device.
      clearAccountLocalData();
      clearAccountModeCookie();
      queryClient.clear();
      router.replace("/");
      router.refresh();
    } catch (caught) {
      setError(
        caught instanceof ApiClientError
          ? caught.message
          : "Could not sign out. Try again.",
      );
      setIsPending(false);
    }
  }

  function openConfirm() {
    if (isPending) return;
    setError(null);
    setConfirmOpen(true);
  }

  function confirmSignOut() {
    if (isPending) return;
    setConfirmOpen(false);
    void handleSignOut();
  }

  return (
    <div className={cn("flex flex-col items-start gap-2", className)}>
      <Button
        variant={variant}
        size={size}
        onClick={openConfirm}
        disabled={isPending}
        className={buttonClassName}
      >
        {isPending ? (
          <LoaderCircle
            aria-hidden="true"
            className="size-4 animate-spin"
          />
        ) : (
          <LogOut aria-hidden="true" className="size-4" strokeWidth={1.75} />
        )}
        {isPending ? "Signing out..." : "Sign out"}
      </Button>
      {error ? (
        <p role="alert" className="text-sm text-error">
          {error}
        </p>
      ) : null}

      {confirmOpen ? (
        <dialog
          ref={dialogRef}
          className="sheet-dialog"
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
          onCancel={(event) => {
            event.preventDefault();
            setConfirmOpen(false);
          }}
          onKeyDown={(event) => event.stopPropagation()}
        >
          <div
            className="flex h-full w-full items-center justify-center p-4"
            onClick={(event) => {
              if (event.target === event.currentTarget) setConfirmOpen(false);
            }}
          >
            <div className="sheet-panel w-full max-w-sm rounded-2xl surface-3d p-5 text-on-surface shadow-panel sm:p-6">
              <span
                aria-hidden="true"
                className="grid size-11 place-items-center rounded-xl bg-error-surface text-on-error-surface"
              >
                <LogOut className="size-5" strokeWidth={1.9} />
              </span>
              <h2
                id={titleId}
                className="display-title mt-4 text-xl text-on-surface"
              >
                Are you sure you want to sign out?
              </h2>
              <p
                id={descriptionId}
                className="mt-1.5 text-sm leading-relaxed text-muted"
              >
                Signing out removes your wearable connections and the local
                copy of Progress, Athlete Brain, Automation, settings, and
                calendar events from this device. Your zone2 account and the
                data saved to the backend stay safe.
              </p>
              <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  ref={cancelRef}
                  type="button"
                  onClick={() => setConfirmOpen(false)}
                  className="inline-flex h-10 items-center justify-center rounded-lg border border-outline-strong bg-surface px-4 text-sm font-medium text-on-surface transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  Cancel
                </button>
                <Button onClick={confirmSignOut}>
                  <LogOut
                    aria-hidden="true"
                    className="size-4"
                    strokeWidth={1.75}
                  />
                  Sign out
                </Button>
              </div>
            </div>
          </div>
        </dialog>
      ) : null}
    </div>
  );
}
