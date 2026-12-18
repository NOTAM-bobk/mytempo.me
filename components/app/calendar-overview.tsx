"use client";

import Link from "next/link";
import {
  CalendarDays,
  LoaderCircle,
  RefreshCw,
  TriangleAlert,
} from "lucide-react";
import { EmptyStage } from "@/components/app/empty-stage";
import { PageHeading } from "@/components/app/page-heading";
import { SignOutButton } from "@/components/app/sign-out-button";
import { Button, buttonClassName } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAthleteProfile } from "@/hooks/use-athlete";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { ApiClientError } from "@/lib/api-client";
import type { AthleteProfile } from "@/lib/intervals/types";
import { getFirstName } from "@/lib/utils";

function ProfileBannerSkeleton() {
  return (
    <section
      aria-label="Loading your athlete profile"
      aria-busy="true"
      className="rounded-[2rem] border border-outline bg-surface p-6 shadow-lift sm:p-8"
    >
      <span className="sr-only">Loading your athlete profile...</span>
      <div aria-hidden="true">
        <Skeleton className="h-7 w-44" />
        <Skeleton className="mt-5 h-11 w-72 max-w-full" rounded="2xl" />
        <Skeleton className="mt-4 h-4 w-full max-w-lg" rounded="md" />
        <div className="mt-7 flex flex-wrap gap-6">
          <div>
            <Skeleton className="h-3 w-16" />
            <Skeleton className="mt-2 h-4 w-20" />
          </div>
          <div>
            <Skeleton className="h-3 w-12" />
            <Skeleton className="mt-2 h-4 w-28" />
          </div>
          <div>
            <Skeleton className="h-3 w-14" />
            <Skeleton className="mt-2 h-4 w-24" />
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
      className="rounded-[2rem] border border-[color-mix(in_oklab,var(--error)_35%,transparent)] bg-surface p-6 shadow-lift sm:p-8"
    >
      <div className="flex items-start gap-4">
        <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-error-container text-on-error-container">
          <TriangleAlert aria-hidden="true" className="size-5" />
        </div>
        <div className="min-w-0">
          <h2
            id="profile-error-heading"
            className="display-title text-[1.55rem] text-on-surface"
          >
            {needsReconnect
              ? "Reconnect your intervals.icu account"
              : "Could not load your profile"}
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
            {error.message}
          </p>
          <div className="mt-5 flex flex-wrap items-start gap-3">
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
                  <RefreshCw aria-hidden="true" className="size-4" />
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
      aria-labelledby="welcome-heading"
      className="relative overflow-hidden rounded-[2rem] border border-outline bg-surface p-6 shadow-lift sm:p-8"
    >
      <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-2 rounded-full bg-secondary-container px-3 py-1.5 text-xs font-semibold text-on-secondary-container">
            <span
              aria-hidden="true"
              className="size-1.5 rounded-full bg-secondary"
            />
            intervals.icu connected
          </span>
          <h2
            id="welcome-heading"
            className="display-title mt-4 text-balance text-[clamp(2rem,6vw,2.75rem)] text-on-surface"
          >
            Welcome, {getFirstName(athlete.name)}.
          </h2>
          <p className="mt-2 max-w-xl text-[0.98rem] leading-relaxed text-muted">
            Your account is linked. Splitline now reads your training through
            intervals.icu, and your data stays private.
          </p>
          <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-4 text-sm">
            <div>
              <dt className="text-xs text-muted">Athlete ID</dt>
              <dd className="tnum mt-0.5 font-semibold text-on-surface">
                {athlete.id}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Units</dt>
              <dd className="mt-0.5 font-semibold text-on-surface">
                {unitLabel}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Session</dt>
              <dd className="mt-0.5 font-semibold text-on-surface">
                Encrypted cookie
              </dd>
            </div>
          </dl>
        </div>

        <div
          aria-hidden="true"
          className="hidden shrink-0 items-end gap-2 rounded-[1.5rem] bg-surface-container p-4 lg:flex"
        >
          <span className="h-9 w-4 rounded-full bg-lane-aqua" />
          <span className="h-16 w-4 rounded-full bg-lane-papaya" />
          <span className="h-24 w-4 rounded-full bg-lane-citron" />
          <span className="h-12 w-4 rounded-full bg-lane-aqua/60" />
        </div>
      </div>
    </section>
  );
}

export function CalendarOverview() {
  const { data, isPending, isError, error, refetch, isFetching } =
    useAthleteProfile();

  return (
    <div className="space-y-6 sm:space-y-8">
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
        badge="In progress"
        title="Your training calendar lands here next."
        body="Your secure connection is ready. The next update adds your week: completed work, planned sessions, weekly totals, and a day sheet for every date."
      >
        <div className="flex flex-wrap gap-3">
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
