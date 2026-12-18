"use client";

import Link from "next/link";
import { LoaderCircle, RefreshCw } from "lucide-react";
import { ApiClientError } from "@/lib/api-client";

/**
 * Inline error for one fitness or wellness section, with a retry action and
 * a reconnect path when the session has expired.
 */
export function SectionError({
  title,
  error,
  onRetry,
  isRetrying,
}: {
  title: string;
  error: Error;
  onRetry: () => void;
  isRetrying: boolean;
}) {
  const needsReconnect =
    error instanceof ApiClientError &&
    (error.status === 401 || error.code === "reauth_required");

  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[color-mix(in_oklab,var(--error)_35%,transparent)] bg-error-container/60 px-4 py-3 text-sm text-on-error-container"
    >
      <span>
        <span className="font-semibold">{title}.</span> {error.message}
      </span>
      {needsReconnect ? (
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-full border border-current/30 px-3 py-1.5 text-xs font-semibold transition-colors hover:bg-error-container"
        >
          Reconnect
        </Link>
      ) : (
        <button
          type="button"
          onClick={onRetry}
          disabled={isRetrying}
          className="inline-flex items-center gap-1.5 rounded-full border border-current/30 px-3 py-1.5 text-xs font-semibold transition-colors hover:bg-error-container disabled:opacity-60"
        >
          {isRetrying ? (
            <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />
          ) : (
            <RefreshCw aria-hidden="true" className="size-3.5" />
          )}
          Try again
        </button>
      )}
    </div>
  );
}
