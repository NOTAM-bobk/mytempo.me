"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import {
  Check,
  ChevronRight,
  HeartPulse,
  ListChecks,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  StickyNote,
  X,
} from "lucide-react";
import { ComplianceBadge } from "@/components/calendar/compliance-badge";
import { buttonClassName } from "@/components/ui/button";
import { LimitedBadge } from "@/components/ui/limited-badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  SPORT_TONES,
  SportGlyph,
  SportTile,
} from "@/components/ui/sport-mark";
import { getSecondaryMetric } from "@/lib/activities";
import {
  isFutureDateKey,
  useWellnessDay,
} from "@/hooks/use-calendar-data";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import {
  formatDayLong,
  formatEventCategory,
  getEventTimeLabel,
  getLocalTimeLabel,
} from "@/lib/calendar-format";
import type { DayMetrics } from "@/lib/day-metrics";
import {
  GOOGLE_TASK_EVENT_CATEGORY,
  isExternalCalendarCategory,
} from "@/lib/external-calendar";
import type {
  ActivitySummary,
  CalendarEventSummary,
  WellnessDay,
} from "@/lib/intervals/types";
import {
  getComplianceDetail,
  isComplianceEvent,
  isManageableEvent,
  type EventCompliance,
} from "@/lib/planning";
import { getSportGroup, getSportLabel } from "@/lib/sports";
import {
  formatDistanceShort,
  formatDuration,
  formatDurationShort,
  formatElevation,
  formatWeight,
  type UnitSystem,
} from "@/lib/units";
import { cn } from "@/lib/utils";

type WellnessItem = { label: string; value: string; hint?: string };

const wholeNumber = new Intl.NumberFormat("en-US");

function buildWellnessItems(
  wellness: WellnessDay | null,
  metrics: DayMetrics | null,
  unitSystem: UnitSystem,
): WellnessItem[] {
  const items: WellnessItem[] = [];

  const restingHeartRate =
    metrics?.restingHeartRate ?? wellness?.restingHeartRate ?? null;
  const hrv = metrics?.hrv ?? wellness?.hrv ?? null;
  const sleepSeconds =
    metrics?.sleepSeconds ?? wellness?.sleepSeconds ?? null;
  const steps = metrics?.steps ?? wellness?.steps ?? null;
  const floors = metrics?.floors ?? null;
  const calories = metrics?.calories ?? null;

  if (restingHeartRate !== null) {
    items.push({
      label: "Resting HR",
      value: `${Math.round(restingHeartRate)} bpm`,
    });
  }
  if (hrv !== null) {
    items.push({ label: "HRV", value: `${Math.round(hrv)} ms` });
  }
  if (sleepSeconds !== null) {
    items.push({
      label: "Sleep",
      value: formatDurationShort(sleepSeconds),
      hint:
        wellness?.sleepScore !== null && wellness?.sleepScore !== undefined
          ? `Score ${Math.round(wellness.sleepScore)}`
          : undefined,
    });
  }
  if (steps !== null) {
    items.push({
      label: "Steps",
      value: wholeNumber.format(Math.round(steps)),
    });
  }
  if (floors !== null) {
    items.push({ label: "Floors", value: String(Math.round(floors)) });
  }
  if (calories !== null) {
    items.push({
      label: "Calories",
      value: wholeNumber.format(Math.round(calories)),
      hint: "kcal",
    });
  }
  if (wellness && wellness.weightKg !== null) {
    items.push({
      label: "Weight",
      value: formatWeight(wellness.weightKg, unitSystem),
    });
  }
  if (wellness && wellness.ctl !== null) {
    items.push({
      label: "Fitness",
      value: wellness.ctl.toFixed(1),
      hint: "CTL",
    });
  }
  if (wellness && wellness.atl !== null) {
    items.push({
      label: "Fatigue",
      value: wellness.atl.toFixed(1),
      hint: "ATL",
    });
  }
  if (wellness && wellness.ctl !== null && wellness.atl !== null) {
    const form = wellness.ctl - wellness.atl;
    items.push({
      label: "Form",
      value: `${form > 0 ? "+" : ""}${form.toFixed(1)}`,
      hint: "CTL − ATL",
    });
  }
  if (wellness && wellness.readiness !== null) {
    items.push({
      label: "Readiness",
      value: String(Math.round(wellness.readiness)),
    });
  }

  return items;
}

function WellnessSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading wellness"
      className="grid grid-cols-2 gap-2.5 sm:grid-cols-3"
    >
      <span className="sr-only">Loading wellness data...</span>
      {Array.from({ length: 4 }, (_, index) => (
        <div
          key={index}
          aria-hidden="true"
          className="rounded-2xl bg-surface-container/55 px-3.5 py-3"
        >
          <Skeleton className="h-2.5 w-16" rounded="md" />
          <Skeleton className="mt-2.5 h-4 w-20" rounded="md" />
        </div>
      ))}
    </div>
  );
}

function SheetActivityCard({
  activity,
  unitSystem,
}: {
  activity: ActivitySummary;
  unitSystem: UnitSystem;
}) {
  const group = getSportGroup(activity.type);
  const limited = activity.limited;
  const time = getLocalTimeLabel(activity.startDateLocal);

  const metrics: { label: string; value: string }[] = [];
  if (!limited) {
    if (activity.distanceMeters !== null) {
      metrics.push({
        label: "Distance",
        value: formatDistanceShort(activity.distanceMeters, unitSystem),
      });
    }
    if (activity.movingTimeSeconds !== null) {
      metrics.push({
        label: "Time",
        value: formatDuration(activity.movingTimeSeconds),
      });
    }
    if (activity.trainingLoad !== null) {
      metrics.push({
        label: "Load",
        value: String(Math.round(activity.trainingLoad)),
      });
    }
    if (activity.averageHeartRate !== null) {
      metrics.push({
        label: "Avg HR",
        value: `${Math.round(activity.averageHeartRate)} bpm`,
      });
    }
    const secondary = getSecondaryMetric(activity, unitSystem);
    if (secondary) metrics.push(secondary);
    if (activity.elevationGainMeters !== null) {
      metrics.push({
        label: "Elevation",
        value: formatElevation(activity.elevationGainMeters, unitSystem),
      });
    }
  }

  return (
    <Link
      href={`/activities/${encodeURIComponent(activity.id)}`}
      aria-label={`${activity.name}. Open activity insights`}
      className={cn(
        "group block rounded-2xl border p-4 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        limited
          ? "border-dashed border-outline-strong bg-transparent hover:bg-surface-muted/60"
          : "border-outline bg-surface-muted/60 hover:border-outline-strong hover:bg-surface-muted",
      )}
    >
      <div className="flex items-start gap-3">
        <SportTile group={group} size="md" muted={limited} />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h4 className="min-w-0 break-words text-[0.95rem] font-semibold text-on-surface transition-colors group-hover:text-primary">
              {activity.name}
            </h4>
            {limited ? <LimitedBadge /> : null}
          </div>
          <p className="mt-0.5 text-xs text-muted">
            {[getSportLabel(activity.type), time]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <ChevronRight
          aria-hidden="true"
          className="mt-1 size-4 shrink-0 text-muted transition-colors group-hover:text-on-surface"
        />
      </div>

      {limited ? (
        <p className="mt-3 rounded-xl bg-surface-container/60 px-3 py-2 text-xs leading-relaxed text-muted">
          Strava does not share the details of this activity with other apps.
          It stays visible here as a limited entry.
        </p>
                ) : metrics.length > 0 ? (
            <dl className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {metrics.map((metric) => (
                <div
                  key={metric.label}
                  className="min-w-0 rounded-xl bg-surface px-3 py-2"
                >
                  <dt className="text-[0.62rem] font-semibold text-muted">
                    {metric.label}
                  </dt>
                  <dd className="tnum mt-0.5 truncate text-sm font-semibold text-on-surface">
                    {metric.value}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}

      <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-secondary">
        Open activity insights
        <ChevronRight aria-hidden="true" className="size-3.5" />
      </span>
    </Link>
  );
}

function SheetEventCard({
  event,
  unitSystem,
  compliance,
  onEdit,
  onCompleteTask,
  onEditTask,
  taskBusy = false,
}: {
  event: CalendarEventSummary;
  unitSystem: UnitSystem;
  compliance?: EventCompliance;
  onEdit?: () => void;
  onCompleteTask?: () => void;
  onEditTask?: () => void;
  taskBusy?: boolean;
}) {
  const isNote = event.category === "NOTE";
  const isExternal = isExternalCalendarCategory(event.category);
  const group = getSportGroup(event.type);
  const time = getEventTimeLabel(event.startDateLocal);
  const complianceForEvent =
    compliance && isComplianceEvent(event) ? compliance : undefined;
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
  const meta = [
    time ?? "All day",
    !isNote && event.type ? getSportLabel(event.type) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <article className="rounded-2xl border border-dashed border-outline-strong p-4">
      <div className="flex items-start gap-3">
        {isNote ? (
          <span
            aria-hidden="true"
            className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-container text-muted"
          >
            <StickyNote className="size-4" />
          </span>
        ) : (
          <span
            aria-hidden="true"
            className={cn(
              "grid size-10 shrink-0 place-items-center rounded-xl border border-dashed border-outline-strong",
              SPORT_TONES[group].text,
            )}
          >
            <SportGlyph group={group} />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h4 className="min-w-0 break-words text-[0.95rem] font-semibold text-on-surface">
              {event.name}
            </h4>
            <span className="rounded-md border border-outline bg-surface-muted px-1.5 py-0.5 text-[0.68rem] font-medium leading-none text-muted">
              {formatEventCategory(event.category)}
            </span>
            {event.fromCoach ? (
              <span className="rounded-md border border-outline bg-surface-muted px-1.5 py-0.5 text-[0.68rem] font-medium leading-none text-muted">
                From coach {event.fromCoach.name}
              </span>
            ) : null}
            {!isNote && complianceForEvent ? (
              <ComplianceBadge
                state={complianceForEvent.state}
                percent={complianceForEvent.percent}
              />
            ) : null}
          </div>
          <p className="mt-0.5 text-xs text-muted">{meta}</p>
          {!isNote && complianceForEvent ? (
            <p className="mt-1 text-xs leading-relaxed text-muted">
              {getComplianceDetail(complianceForEvent)}
            </p>
          ) : null}
        </div>
      </div>

      {event.description ? (
        <p className="mt-3 whitespace-pre-line rounded-xl bg-surface-container/45 px-3 py-2 text-xs leading-relaxed text-muted">
          {event.description}
        </p>
      ) : null}

      {targets.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {targets.map((target) => (
            <span
              key={target}
              className="tnum rounded-full bg-surface-container px-2.5 py-1 text-xs font-semibold text-on-surface"
            >
              {target}
            </span>
          ))}
        </div>
      ) : null}

      {event.category === GOOGLE_TASK_EVENT_CATEGORY &&
      (onCompleteTask || onEditTask) ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {onCompleteTask ? (
            <button
              type="button"
              onClick={onCompleteTask}
              disabled={taskBusy}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-outline-strong bg-surface px-3.5 text-xs font-medium text-on-surface transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
            >
              {taskBusy ? (
                <LoaderCircle
                  aria-hidden="true"
                  className="size-3.5 animate-spin"
                />
              ) : (
                <Check aria-hidden="true" className="size-3.5" />
              )}
              Complete
            </button>
          ) : null}
          {onEditTask ? (
            <button
              type="button"
              onClick={onEditTask}
              disabled={taskBusy}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-outline-strong bg-surface px-3.5 text-xs font-medium text-on-surface transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
            >
              <Pencil aria-hidden="true" className="size-3.5" />
              Edit task
            </button>
          ) : null}
        </div>
      ) : null}

      {event.fromCoach ? (
        <p className="mt-3 text-xs font-medium text-muted">
          Planned by your coach. Message {event.fromCoach.name} to change it.
        </p>
      ) : isExternal ? null : event.canEdit === false ? (
        <p className="mt-3 text-xs text-muted">
          Locked in intervals.icu. Edit it there.
        </p>
      ) : onEdit ? (
        <div className="mt-3">
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-outline-strong bg-surface px-3.5 text-xs font-medium text-on-surface transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:h-9"
          >
            <Pencil aria-hidden="true" className="size-3.5" />
            Edit event
          </button>
        </div>
      ) : null}
    </article>
  );
}

export function DaySheet({
  dateKey,
  activities,
  events,
  metrics,
  showWellness = true,
  complianceByEvent,
  onClose,
  onEditEvent,
  onAddEvent,
  onAddTask,
  onCompleteTask,
  onEditTask,
  taskBusyId = null,
}: {
  dateKey: string;
  activities: readonly ActivitySummary[];
  events: readonly CalendarEventSummary[];
  metrics?: DayMetrics | null;
  showWellness?: boolean;
  complianceByEvent?: ReadonlyMap<string, EventCompliance>;
  onClose: () => void;
  onEditEvent?: (event: CalendarEventSummary) => void;
  onAddEvent?: (dateKey: string) => void;
  onAddTask?: (dateKey: string) => void;
  onCompleteTask?: (event: CalendarEventSummary) => void;
  onEditTask?: (event: CalendarEventSummary) => void;
  taskBusyId?: string | null;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const unitSystem = useUnitSystem();
  const todayKey = useTodayKey();
  // Future days have no wellness readings yet. Hide the whole block so
  // projected Fitness, Fatigue, and Form stats never show for them.
  const isFutureDay = isFutureDateKey(dateKey, todayKey);
  const showWellnessSection = showWellness && !isFutureDay;
  const {
    data: wellness,
    isPending: wellnessPending,
    isError: wellnessIsError,
    error: wellnessError,
    refetch: refetchWellness,
    isFetching: wellnessFetching,
  } = useWellnessDay(showWellnessSection ? dateKey : null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = previousOverflow;
    };
  }, []);

  const wellnessItems = showWellnessSection
    ? buildWellnessItems(wellness ?? null, metrics ?? null, unitSystem)
    : [];
  const hasMetrics = showWellnessSection && Boolean(metrics);
  const wellnessSkeleton = showWellnessSection && wellnessPending && !hasMetrics;
  const wellnessBlocked = showWellnessSection && wellnessIsError && !hasMetrics;
  const hasContent = activities.length > 0 || events.length > 0;
  const summaryBits = [
    activities.length > 0
      ? `${activities.length} completed`
      : null,
    events.length > 0 ? `${events.length} planned` : null,
  ].filter(Boolean) as string[];

  return (
    <dialog
      ref={dialogRef}
      className="sheet-dialog"
      aria-labelledby="day-sheet-heading"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          dialogRef.current?.close();
        }
      }}
    >
      <div className="pointer-events-none flex h-full w-full items-end justify-center sm:items-center sm:p-6">
        <div className="sheet-panel pointer-events-auto flex max-h-[90dvh] w-full max-w-[600px] flex-col overflow-hidden rounded-t-2xl bg-surface text-on-surface shadow-panel sm:max-h-[85dvh] sm:rounded-xl">
          <div className="flex items-start justify-between gap-4 border-b border-outline px-5 pb-4 pt-5 sm:px-6">
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted">
                Day insights
              </p>
              <h2
                id="day-sheet-heading"
                className="display-title mt-0.5 text-[clamp(1.45rem,5vw,1.85rem)] text-on-surface"
              >
                {formatDayLong(dateKey)}
              </h2>
              {summaryBits.length > 0 ? (
                <p className="mt-1 text-xs text-muted">
                  {summaryBits.join(" · ")}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Close day insights"
              className="grid size-10 shrink-0 place-items-center rounded-xl border border-outline-strong bg-surface text-muted transition-colors hover:bg-surface-muted hover:text-on-surface"
            >
              <X aria-hidden="true" className="size-5" />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
            {showWellnessSection ? (
            <section aria-labelledby="day-sheet-wellness">
              <div className="flex items-center gap-2">
                <HeartPulse
                  aria-hidden="true"
                  className="size-4 text-secondary"
                />
                <h3
                  id="day-sheet-wellness"
                  className="text-sm font-semibold text-on-surface"
                >
                  Wellness
                </h3>
              </div>
              <div className="mt-3">
                {wellnessSkeleton ? (
                  <WellnessSkeleton />
                ) : wellnessBlocked ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-outline bg-surface-muted/60 px-4 py-3 text-sm text-muted">
                    <span>
                      Wellness could not load.{" "}
                      {wellnessError instanceof Error
                        ? wellnessError.message
                        : ""}
                    </span>
                    <button
                      type="button"
                      onClick={() => void refetchWellness()}
                      disabled={wellnessFetching}
                      className="inline-flex items-center gap-1.5 rounded-full border border-outline px-3 py-1.5 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-muted disabled:opacity-60"
                    >
                      {wellnessFetching ? (
                        <LoaderCircle
                          aria-hidden="true"
                          className="size-3.5 animate-spin"
                        />
                      ) : (
                        <RefreshCw aria-hidden="true" className="size-3.5" />
                      )}
                      Try again
                    </button>
                  </div>
                ) : wellnessItems.length > 0 ? (
                  <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {wellnessItems.map((item) => (
                      <div
                        key={item.label}
                        className="min-w-0 rounded-2xl bg-surface-container/55 px-3.5 py-3"
                      >
                        <dt className="text-xs font-medium text-muted">
                          {item.label}
                        </dt>
                        <dd className="tnum mt-1 truncate text-base font-semibold text-on-surface">
                          {item.value}
                          {item.hint ? (
                            <span className="ml-1.5 text-[0.65rem] font-medium tracking-normal text-muted">
                              {item.hint}
                            </span>
                          ) : null}
                        </dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <p className="rounded-2xl border border-dashed border-outline px-4 py-3 text-sm text-muted">
                    No wellness data for this day.
                  </p>
                )}
              </div>
            </section>
            ) : null}

            {hasContent ? (
              <div className="mt-6 space-y-6">
                {activities.length > 0 ? (
                  <section aria-labelledby="day-sheet-completed">
                    <div className="flex items-center justify-between gap-2">
                      <h3
                        id="day-sheet-completed"
                        className="display-title text-[1.25rem] text-on-surface"
                      >
                        Completed
                      </h3>
                      <span className="tnum rounded-full bg-surface-container px-2.5 py-1 text-xs font-semibold text-muted">
                        {activities.length}
                      </span>
                    </div>
                    <div className="mt-3 space-y-2.5">
                      {activities.map((activity) => (
                        <SheetActivityCard
                          key={activity.id}
                          activity={activity}
                          unitSystem={unitSystem}
                        />
                      ))}
                    </div>
                  </section>
                ) : null}

                {events.length > 0 ? (
                  <section aria-labelledby="day-sheet-planned">
                    <div className="flex items-center justify-between gap-2">
                      <h3
                        id="day-sheet-planned"
                        className="display-title text-[1.25rem] text-on-surface"
                      >
                        Planned
                      </h3>
                      <span className="tnum rounded-full bg-surface-container px-2.5 py-1 text-xs font-semibold text-muted">
                        {events.length}
                      </span>
                    </div>
                    <div className="mt-3 space-y-2.5">
                      {events.map((event) => (
                        <SheetEventCard
                          key={event.id}
                          event={event}
                          unitSystem={unitSystem}
                          compliance={complianceByEvent?.get(event.id)}
                          onEdit={
                            onEditEvent && isManageableEvent(event)
                              ? () => onEditEvent(event)
                              : undefined
                          }
                          onCompleteTask={
                            onCompleteTask &&
                            event.category === GOOGLE_TASK_EVENT_CATEGORY
                              ? () => onCompleteTask(event)
                              : undefined
                          }
                          onEditTask={
                            onEditTask &&
                            event.category === GOOGLE_TASK_EVENT_CATEGORY
                              ? () => onEditTask(event)
                              : undefined
                          }
                          taskBusy={taskBusyId === event.id}
                        />
                      ))}
                    </div>
                  </section>
                ) : null}
              </div>
            ) : (
              <div className="mt-6 rounded-2xl border border-dashed border-outline px-4 py-5 text-center">
                <p className="text-sm font-semibold text-on-surface">
                  Nothing logged on this day.
                </p>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  Completed sessions and planned workouts will show here.
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-outline bg-surface px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 sm:px-6">
            {onAddEvent || onAddTask ? (
              <div className="mr-auto flex flex-wrap items-center gap-2">
                {onAddEvent ? (
                  <button
                    type="button"
                    onClick={() => onAddEvent(dateKey)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-outline-strong bg-surface px-4 text-sm font-medium text-on-surface transition-colors hover:bg-surface-muted"
                  >
                    <Plus aria-hidden="true" className="size-4" />
                    Add event
                  </button>
                ) : null}
                {onAddTask ? (
                  <button
                    type="button"
                    onClick={() => onAddTask(dateKey)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-outline-strong bg-surface px-4 text-sm font-medium text-on-surface transition-colors hover:bg-surface-muted"
                  >
                    <ListChecks aria-hidden="true" className="size-4" />
                    Add task
                  </button>
                ) : null}
              </div>
            ) : null}
            <Link
              href={`/activities?from=${encodeURIComponent(
                dateKey,
              )}&to=${encodeURIComponent(dateKey)}`}
              className={buttonClassName()}
            >
              View day in Activities
            </Link>
          </div>
        </div>
      </div>
    </dialog>
  );
}
