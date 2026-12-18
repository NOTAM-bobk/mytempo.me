import Link from "next/link";
import { LoaderCircle, RefreshCw, TriangleAlert } from "lucide-react";
import { SignOutButton } from "@/components/app/sign-out-button";
import { Button, buttonClassName } from "@/components/ui/button";
import { ApiClientError } from "@/lib/api-client";
import { cn } from "@/lib/utils";

/** Full error panel for a failed data load, with retry and reconnect paths. */
export function DataError({
  title,
  error,
  onRetry,
  isRetrying = false,
  className,
}: {
  title: string;
  error: Error;
  onRetry?: () => void;
  isRetrying?: boolean;
  className?: string;
}) {
  const needsReconnect =
    error instanceof ApiClientError &&
    (error.status === 401 || error.code === "reauth_required");

  return (
    <section
      aria-label={title}
      className={cn(
        "rounded-[2rem] border border-[color-mix(in_oklab,var(--error)_35%,transparent)] bg-surface p-6 shadow-lift sm:p-8",
        className,
      )}
    >
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:gap-6">
        <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-error-container text-on-error-container">
          <TriangleAlert aria-hidden="true" className="size-5" />
        </div>
        <div className="min-w-0">
          <h2 className="display-title text-[1.5rem] text-on-surface">
            {needsReconnect
              ? "Reconnect your intervals.icu account"
              : title}
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
            {error.message}
          </p>
          <div className="mt-5 flex flex-wrap items-start gap-3">
            {needsReconnect ? (
              <Link href="/" className={buttonClassName()}>
                Reconnect
              </Link>
            ) : onRetry ? (
              <Button onClick={onRetry} disabled={isRetrying}>
                {isRetrying ? (
                  <LoaderCircle
                    aria-hidden="true"
                    className="size-4 animate-spin"
                  />
                ) : (
                  <RefreshCw aria-hidden="true" className="size-4" />
                )}
                Try again
              </Button>
            ) : null}
            <SignOutButton variant="outline" />
          </div>
        </div>
      </div>
    </section>
  );
}
