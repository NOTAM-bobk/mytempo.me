"use client";

import Link from "next/link";
import { CalendarDays, LoaderCircle, RefreshCw, TriangleAlert } from "lucide-react";
import { EmptyStage } from "@/components/app/empty-stage";
import { PageHeading } from "@/components/app/page-heading";
import { SignOutButton } from "@/components/app/sign-out-button";
import { Button, buttonClassName } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAthleteProfile } from "@/hooks/use-athlete";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { ApiClientError } from "@/lib/api-client";
import type { AthleteProfile } from "@/lib/intervals/types";

function ProfileBannerSkeleton() {
  return (
    <section
      aria-label="Loading your athlete profile"
      aria-busy="true"
      className="rounded-2xl border border-outline bg-surface p-5 sm:p-6"
    >
      <span className="sr-only">Loading your athlete profile...</span>
      <div aria-hidden="true">
        <Skeleton className="h-6 w-40" rounded="md" />
        <Skeleton className="mt-2.5 h-4 w-64 max-w-full" rounded="md" />
        <div className="mt-5 flex flex-wrap gap-8">
          <div>
            <Skeleton className="h-3 w-14" rounded="md" />
            <Skeleton className="mt-2 h-4 w-16" rounded="md" />
          </div>
          <div>
            <Skeleton className="h-3 w-10" rounded="md" />
            <Skeleton className="mt-2 h-4 w-24" rounded="md" />
          </div>
        </div>
      </div>
    </section>
  );
}

function ProfileError({
  error,
  onRetry,
  isRetrying,
}: {
  error: Error;
  onRetry: () => void;
  isRetrying: boolean;
}) {
  const needsReconnect =
    error instanceof ApiClientError &&
    (error.status === 401 || error.code === "reauth_required");

  return (
    <section
      aria-labelledby="profile-error-heading"
      className="rounded-2xl border border-[color-mix(in_oklab,var(--error)_30%,transparent)] bg-surface p-5 sm:p-6"
    >
      <div className="flex items-start gap-3.5">
        <TriangleAlert
          aria-hidden="true"
          className="mt-0.5 size-[18px] shrink-0 text-error"
          strokeWidth={1.75}
        />
        <div className="min-w-0">
          <h2
            id="profile-error-heading"
            className="text-lg font-semibold leading-snug text-on-surface"
          >
            {needsReconnect
              ? "Reconnect your intervals.icu account"
              : "Could not load your profile"}
          </h2>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-muted">
            {error.message}
          </p>
          <div className="mt-4 flex flex-wrap items-start gap-2.5">
            {needsReconnect ? (
              <Link href="/" className={buttonClassName()}>
                Reconnect
              </Link>
            ) : (
              <Button onClick={onRetry} disabled={isRetrying}>
                {isRetrying ? (
                  <LoaderCircle
                    aria-hidden="true"
                    className="size-4 animate-spin"
                  />
                ) : (
                  <RefreshCw aria-hidden="true" className="size-4" strokeWidth={1.75} />
                )}
                Try again
              </Button>
            )}
            <SignOutButton variant="outline" />
          </div>
        </div>
      </div>
    </section>
  );
}

function ProfileBanner({ athlete }: { athlete: AthleteProfile }) {
  const unitSystem = useUnitSystem();
  const unitLabel =
    unitSystem === "metric" ? "Metric (km, m)" : "Imperial (mi, ft)";

  return (
    <section
      aria-labelledby="account-heading"
      className="rounded-2xl border border-outline bg-surface p-5 sm:p-6"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2
            id="account-heading"
            className="text-xl font-semibold tracking-[-0.01em] text-on-surface"
          >
            {athlete.name}
          </h2>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
            <span
              aria-hidden="true"
              className="size-1.5 rounded-full bg-data"
            />
            Connected to intervals.icu
          </p>
        </div>
        <SignOutButton variant="outline" size="sm" className="shrink-0" />
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-outline pt-4 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-xs text-muted">Athlete ID</dt>
          <dd className="tnum mt-0.5 font-medium text-on-surface">
            {athlete.id}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Units</dt>
          <dd className="mt-0.5 font-medium text-on-surface">{unitLabel}</dd>
        </div>
      </dl>
    </section>
  );
}

export function CalendarOverview() {
  const { data, isPending, isError, error, refetch, isFetching } =
    useAthleteProfile();

  return (
    <div className="space-y-6">
      <PageHeading
        title="Calendar"
        description="Your training week, planned sessions, and completed work."
      />

      {isPending ? (
        <ProfileBannerSkeleton />
      ) : isError ? (
        <ProfileError
          error={error}
          onRetry={() => void refetch()}
          isRetrying={isFetching}
        />
      ) : (
        <ProfileBanner athlete={data} />
      )}

      <EmptyStage
        icon={CalendarDays}
        label="Not built yet"
        title="The week view comes next"
        body="Next up: completed sessions, planned workouts, weekly totals, and a day sheet for every date. Your account connection is ready for it."
      >
        <div className="flex flex-wrap gap-2.5">
          <Link href="/settings" className={buttonClassName()}>
            Review settings
          </Link>
          <Link
            href="/privacy"
            className={buttonClassName({ variant: "outline" })}
          >
            Privacy note
          </Link>
        </div>
      </EmptyStage>
    </div>
  );
}
