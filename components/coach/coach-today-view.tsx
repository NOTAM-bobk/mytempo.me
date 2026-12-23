"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Clock, Plus } from "lucide-react";
import { AthleteAvatar } from "@/components/app/athlete-avatar";
import { PageHeading } from "@/components/app/page-heading";
import { CoachSetupPanel } from "@/components/coach/athletes-view";
import { CoachDayDialog } from "@/components/coach/coach-day-dialog";
import { Button, buttonClassName } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { MascotBadge } from "@/components/ui/mascot";
import { Skeleton } from "@/components/ui/skeleton";
import { SPORT_COLORS } from "@/components/ui/sport-mark";
import { useCoachCalendarPlan, useCoachOverview } from "@/hooks/use-coach";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import type { DateRange } from "@/lib/calendar";
import { formatDayLong, getEventTimeLabel } from "@/lib/calendar-format";
import {
  buildCoachDayRoster,
  type CoachAthleteDayPlan,
} from "@/lib/coach/agenda";
import type {
  CoachAthlete,
  CoachAthleteOption,
  CoachCalendarEvent,
} from "@/lib/coach/types";
import { getEventCategoryLabel } from "@/lib/planning";
import { getSportGroup, getSportLabel } from "@/lib/sports";
import {
  formatDistanceShort,
  formatDurationShort,
  type UnitSystem,
} from "@/lib/units";

function pageError(caught: unknown, fallback: string): string {
  return caught instanceof Error ? caught.message : fallback;
}

function sessionColor(category: string, type: string | null): string {
  if (category === "NOTE") return "var(--sport-other)";
  return SPORT_COLORS[getSportGroup(type)];
}

function todaySessionsLabel(count: number): string {
  return count === 1 ? "1 session" : `${count} sessions`;
}

function SectionHeading({
  id,
  title,
  count,
}: {
  id: string;
  title: string;
  count: number;
}) {
  return (
    <div className="flex items-center gap-2 pb-2">
      <h2 id={id} className="text-sm font-semibold text-on-surface">
        {title}
      </h2>
      <span className="tnum rounded-full bg-surface-container px-2 py-0.5 text-xs font-semibold text-muted">
        {count}
      </span>
    </div>
  );
}

function TodaySkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading today"
      className="space-y-5"
    >
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-8 w-32" rounded="md" />
        <Skeleton className="h-9 w-32" rounded="md" />
      </div>
      <Skeleton className="h-4 w-52" rounded="md" />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="space-y-3">
          <Skeleton className="h-5 w-36" rounded="md" />
          <Skeleton className="h-32 w-full" rounded="lg" />
          <Skeleton className="h-28 w-full" rounded="lg" />
        </div>
        <div className="space-y-3">
          <Skeleton className="h-5 w-40" rounded="md" />
          <Skeleton className="h-16 w-full" rounded="lg" />
        </div>
      </div>
    </div>
  );
}

function SessionRow({
  entry,
  unitSystem,
}: {
  entry: CoachCalendarEvent;
  unitSystem: UnitSystem;
}) {
  const { event } = entry;
  const time = getEventTimeLabel(event.startDateLocal) ?? "All day";
  const targets: string[] = [];
  if (event.plannedTimeSeconds !== null) {
    targets.push(formatDurationShort(event.plannedTimeSeconds));
  }
  if (event.plannedDistanceMeters !== null) {
    targets.push(formatDistanceShort(event.plannedDistanceMeters, unitSystem));
  }
  if (event.plannedLoad !== null) {
    targets.push(`${Math.round(event.plannedLoad)} load`);
  }

  return (
    <li className="flex min-w-0 gap-3 px-4 py-3 sm:px-5">
      <span
        aria-hidden="true"
        className="w-1 shrink-0 self-stretch rounded-full"
        style={{ backgroundColor: sessionColor(event.category, event.type) }}
      />
      <div className="min-w-0 flex-1">
        <p className="break-words text-sm font-medium text-on-surface">
          {event.name}
        </p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
          <span className="inline-flex items-center gap-1">
            <Clock aria-hidden="true" className="size-3.5" strokeWidth={1.8} />
            {time}
          </span>
          <span>{getEventCategoryLabel(event.category)}</span>
          {event.type ? <span>{getSportLabel(event.type)}</span> : null}
        </p>
        {targets.length > 0 ? (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {targets.map((target) => (
              <span
                key={target}
                className="tnum rounded-full bg-surface-container px-2 py-0.5 text-[0.68rem] font-semibold text-on-surface"
              >
                {target}
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </li>
  );
}

function AthleteSessionsCard({
  plan,
  unitSystem,
}: {
  plan: CoachAthleteDayPlan;
  unitSystem: UnitSystem;
}) {
  const { athlete, sessions } = plan;
  return (
    <li className="overflow-hidden rounded-2xl surface-3d shadow-panel">
      <div className="flex items-center gap-3 border-b border-outline px-4 py-3 sm:px-5">
        <AthleteAvatar name={athlete.name} seed={athlete.publicId} size="sm" />
        <div className="min-w-0 flex-1">
          <Link
            href={`/athletes/${encodeURIComponent(athlete.publicId)}`}
            className="block truncate rounded-md text-sm font-semibold text-on-surface underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {athlete.name}
          </Link>
          <p className="mt-0.5 text-xs text-muted">
            {todaySessionsLabel(sessions.length)}
          </p>
        </div>
      </div>
      <ul className="divide-y divide-outline">
        {sessions.map((entry) => (
          <SessionRow key={entry.id} entry={entry} unitSystem={unitSystem} />
        ))}
      </ul>
    </li>
  );
}

function PendingRequestRow({ athlete }: { athlete: CoachAthlete }) {
  return (
    <li className="flex items-center gap-2.5 rounded-2xl surface-3d px-3 py-2.5 shadow-panel">
      <span
        aria-hidden="true"
        className="grid size-8 shrink-0 place-items-center rounded-full bg-surface-container text-muted"
      >
        <Clock className="size-4" strokeWidth={1.75} />
      </span>
      <div className="min-w-0 flex-1">
        <Link
          href={`/athletes/${encodeURIComponent(athlete.publicId)}`}
          className="block truncate rounded-md text-sm font-medium text-on-surface underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {athlete.name}
        </Link>
        <p className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 text-[0.7rem] leading-tight text-muted">
          <code className="truncate font-mono tracking-wide">
            {athlete.publicId}
          </code>
          <span>Waiting to accept</span>
        </p>
      </div>
    </li>
  );
}

/**
 * Coach Today home: the landing page in Coach mode. It lists each accepted
 * athlete's sessions for today, the athletes with nothing planned yet, and
 * coach requests that are still pending.
 */
export function CoachTodayView() {
  const todayKey = useTodayKey();
  const unitSystem = useUnitSystem();
  const overviewQuery = useCoachOverview();
  const overview = overviewQuery.data ?? null;
  const accepted = useMemo(
    () => (overview?.athletes ?? []).filter((item) => item.status === "accepted"),
    [overview],
  );
  const pending = useMemo(
    () => (overview?.athletes ?? []).filter((item) => item.status === "pending"),
    [overview],
  );

  const todayRange = useMemo<DateRange | null>(
    () => (todayKey ? { from: todayKey, to: todayKey } : null),
    [todayKey],
  );
  const planEnabled = Boolean(overview?.configured) && accepted.length > 0;
  const planQuery = useCoachCalendarPlan(todayRange, planEnabled);
  const events = useMemo(() => planQuery.data ?? [], [planQuery.data]);
  const roster = useMemo(
    () => (todayKey ? buildCoachDayRoster(accepted, events, todayKey) : null),
    [accepted, events, todayKey],
  );

  const [planFor, setPlanFor] = useState<CoachAthleteOption | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 5_000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  if (overviewQuery.isPending && !overview) {
    return <TodaySkeleton />;
  }

  if (overviewQuery.isError && !overview) {
    return (
      <div className="space-y-4">
        <PageHeading title="Today" />
        <InlineAlert tone="error">
          {pageError(
            overviewQuery.error,
            "Could not load your athletes. Try again.",
          )}
        </InlineAlert>
        <Button
          variant="outline"
          onClick={() => void overviewQuery.refetch()}
          disabled={overviewQuery.isFetching}
        >
          {overviewQuery.isFetching ? "Trying again..." : "Try again"}
        </Button>
      </div>
    );
  }

  if (overview && !overview.configured) {
    return (
      <div className="space-y-5">
        <PageHeading title="Today" />
        <CoachSetupPanel />
      </div>
    );
  }

  if (!todayKey) {
    return <TodaySkeleton />;
  }

  const planLoading = planEnabled && planQuery.isPending && !planQuery.data;
  const planFailed = planQuery.isError && !planQuery.data;

  return (
    <div className="space-y-5">
      <div className="space-y-0.5">
        <PageHeading title="Today">
          <Link
            href="/coach/calendar"
            className={buttonClassName({ variant: "outline" })}
          >
            <CalendarDays
              aria-hidden="true"
              className="size-4"
              strokeWidth={1.8}
            />
            Open calendar
          </Link>
        </PageHeading>
        <p className="text-sm text-muted">{formatDayLong(todayKey)}</p>
      </div>

      {notice ? (
        <InlineAlert tone="success" role="status" className="text-sm">
          {notice}
        </InlineAlert>
      ) : null}

      {accepted.length === 0 && pending.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-outline bg-surface-muted/40 px-5 py-9 text-center">
          <MascotBadge pose="plan" size={56} className="mx-auto" />
          <h2 className="display-title mt-3 text-xl text-on-surface">
            Add an athlete to start planning
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-muted">
            Add an athlete by public ID or public name. When they accept, their
            sessions for today show here.
          </p>
          <Link
            href="/athletes"
            className={buttonClassName({ className: "mt-4" })}
          >
            Open athletes
          </Link>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start">
          <div className="min-w-0 space-y-5">
            {accepted.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-outline bg-surface-muted/40 px-5 py-8 text-center">
                <MascotBadge pose="rest" size={52} className="mx-auto" />
                <p className="mt-3 text-sm font-semibold text-on-surface">
                  No accepted athletes yet
                </p>
                <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-muted">
                  Your requests are pending. As soon as an athlete accepts,
                  their sessions for today show here.
                </p>
              </div>
            ) : (
              <section aria-labelledby="today-sessions-heading">
                <SectionHeading
                  id="today-sessions-heading"
                  title="Today's sessions"
                  count={roster?.withSessions.length ?? 0}
                />
                {planLoading ? (
                  <div
                    aria-busy="true"
                    aria-label="Loading today's sessions"
                    className="space-y-3"
                  >
                    {[0, 1].map((item) => (
                      <span
                        key={item}
                        className="skeleton block h-32 w-full rounded-2xl"
                      />
                    ))}
                  </div>
                ) : planFailed ? (
                  <div className="space-y-3">
                    <InlineAlert tone="error">
                      {pageError(
                        planQuery.error,
                        "Could not load today's sessions. Try again.",
                      )}
                    </InlineAlert>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void planQuery.refetch()}
                      disabled={planQuery.isFetching}
                    >
                      {planQuery.isFetching ? "Trying again..." : "Try again"}
                    </Button>
                  </div>
                ) : roster && roster.withSessions.length > 0 ? (
                  <ul className="space-y-3">
                    {roster.withSessions.map((plan) => (
                      <AthleteSessionsCard
                        key={plan.athlete.publicId}
                        plan={plan}
                        unitSystem={unitSystem}
                      />
                    ))}
                  </ul>
                ) : (
                  <p className="rounded-2xl border border-dashed border-outline bg-surface-muted/40 px-4 py-5 text-sm text-muted">
                    No sessions are planned for today yet.
                  </p>
                )}
              </section>
            )}
          </div>

          <aside aria-label="Needs attention" className="min-w-0 space-y-5">
            {accepted.length > 0 && planLoading ? (
              <div
                aria-busy="true"
                aria-label="Loading athletes without a plan"
                className="space-y-2.5"
              >
                <span className="skeleton block h-5 w-40 rounded-md" />
                <span className="skeleton block h-16 w-full rounded-2xl" />
              </div>
            ) : roster && !planFailed && roster.withoutSessions.length > 0 ? (
              <section aria-labelledby="no-plan-heading">
                <SectionHeading
                  id="no-plan-heading"
                  title="Nothing planned yet"
                  count={roster.withoutSessions.length}
                />
                <ul className="space-y-2.5">
                  {roster.withoutSessions.map((athlete) => (
                    <li
                      key={athlete.publicId}
                      className="flex items-center gap-2.5 rounded-2xl surface-3d px-3 py-2.5 shadow-panel"
                    >
                      <AthleteAvatar
                        name={athlete.name}
                        seed={athlete.publicId}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/athletes/${encodeURIComponent(athlete.publicId)}`}
                          className="block truncate rounded-md text-sm font-medium text-on-surface underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        >
                          {athlete.name}
                        </Link>
                        <p className="mt-0.5 text-xs text-muted">
                          No sessions today
                        </p>
                      </div>
                      <Button
                        variant="tonal"
                        size="sm"
                        onClick={() => setPlanFor(athlete)}
                        aria-label={`Add a session for ${athlete.name} today`}
                      >
                        <Plus
                          aria-hidden="true"
                          className="size-3.5"
                          strokeWidth={2}
                        />
                        Add
                      </Button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {pending.length > 0 ? (
              <section aria-labelledby="pending-requests-heading">
                <SectionHeading
                  id="pending-requests-heading"
                  title="Pending requests"
                  count={pending.length}
                />
                <ul className="space-y-2.5">
                  {pending.map((athlete) => (
                    <PendingRequestRow key={athlete.id} athlete={athlete} />
                  ))}
                </ul>
              </section>
            ) : null}
          </aside>
        </div>
      )}

      {planFor ? (
        <CoachDayDialog
          key={`${todayKey}:${planFor.publicId}`}
          day={todayKey}
          groups={[]}
          athletes={[planFor]}
          onClose={() => setPlanFor(null)}
          onSaved={(message) => {
            setPlanFor(null);
            setNotice(message);
          }}
          onRemoved={(message) => {
            setPlanFor(null);
            setNotice(message);
          }}
        />
      ) : null}
    </div>
  );
}
