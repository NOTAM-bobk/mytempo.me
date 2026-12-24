"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type MouseEvent,
} from "react";
import { CircleCheck, LoaderCircle, Trash2, X } from "lucide-react";
import { PlannedActivityForm } from "@/components/coach/planned-activity-form";
import { SPORT_COLORS } from "@/components/ui/sport-mark";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { useDeleteCoachEvent } from "@/hooks/use-coach";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { formatDayLong, getEventTimeLabel } from "@/lib/calendar-format";
import type { CoachDayGroup } from "@/lib/coach/agenda";
import type {
  CoachAthleteOption,
  CoachCalendarActivity,
} from "@/lib/coach/types";
import type { DateKey } from "@/lib/date-keys";
import { getEventCategoryLabel } from "@/lib/planning";
import { getSportGroup, getSportLabel } from "@/lib/sports";
import { formatDistanceShort, formatDurationShort } from "@/lib/units";
import { cn } from "@/lib/utils";

function athleteNames(group: CoachDayGroup): string[] {
  return group.entries.map((entry) => entry.athlete.name);
}

function groupLabel(names: readonly string[]): string {
  if (names.length === 0) return "no athletes";
  if (names.length === 1) return names[0]!;
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names[0]}, ${names[1]} +${names.length - 2}`;
}

/**
 * Day panel for the coach calendar. It lists the planned activities and the
 * completed athlete activities for the day, and holds the form that adds one
 * activity to the calendars of every chosen athlete.
 */
export function CoachDayDialog({
  day,
  groups,
  activities = [],
  athletes,
  onClose,
  onSaved,
  onRemoved,
}: {
  day: DateKey;
  groups: readonly CoachDayGroup[];
  activities?: readonly CoachCalendarActivity[];
  athletes: readonly CoachAthleteOption[];
  onClose: () => void;
  onSaved: (message: string) => void;
  onRemoved: (message: string) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const unitSystem = useUnitSystem();
  const deleteEvent = useDeleteCoachEvent();
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const deleting = deletingKey !== null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      if (dialog.open) dialog.close();
      document.documentElement.style.overflow = previousOverflow;
    };
  }, []);

  function requestClose() {
    if (!deleting) onClose();
  }

  async function handleRemove(group: CoachDayGroup) {
    if (deleting) return;
    setRemoveError(null);
    setDeletingKey(group.key);
    try {
      for (const entry of group.entries) {
        await deleteEvent.mutateAsync({ eventId: entry.id });
      }
      setConfirmKey(null);
      const names = athleteNames(group);
      onRemoved(
        names.length === 1
          ? `Removed "${group.event.name}" from ${names[0]}'s calendar.`
          : `Removed "${group.event.name}" from ${names.length} calendars.`,
      );
    } catch (caught) {
      setRemoveError(
        caught instanceof Error
          ? caught.message
          : "Could not remove the planned activity. Try again.",
      );
      setDeletingKey(null);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="sheet-dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      onClick={(event: MouseEvent<HTMLDialogElement>) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <div className="pointer-events-none flex h-full w-full items-end justify-center sm:items-center sm:p-6">
        <div className="sheet-panel pointer-events-auto flex max-h-[92dvh] w-full max-w-[620px] flex-col overflow-hidden rounded-t-2xl border border-outline bg-surface text-on-surface sm:max-h-[88dvh] sm:rounded-xl">
          <div className="flex items-start justify-between gap-4 border-b border-outline px-5 pb-4 pt-5 sm:px-6">
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted">Coach calendar</p>
              <h2
                id={titleId}
                className="display-title mt-0.5 text-[1.35rem] text-on-surface"
              >
                {formatDayLong(day)}
              </h2>
            </div>
            <button
              type="button"
              onClick={requestClose}
              disabled={deleting}
              aria-label="Close day panel"
              className="grid size-9 shrink-0 place-items-center rounded-xl border border-outline-strong bg-surface text-muted transition-colors hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
            >
              <X aria-hidden="true" className="size-4" strokeWidth={1.9} />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6">
            {removeError ? (
              <InlineAlert tone="error" className="mb-3.5 text-xs">
                {removeError}
              </InlineAlert>
            ) : null}

            <section aria-label="Planned for this day">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-on-surface">
                  Planned for this day
                </h3>
                <span className="tnum rounded-full bg-surface-container px-2 py-0.5 text-xs font-semibold text-muted">
                  {groups.length}
                </span>
              </div>

              {groups.length === 0 ? (
                <p className="mt-2.5 rounded-xl border border-dashed border-outline bg-surface-muted/35 px-3.5 py-3 text-xs leading-relaxed text-muted">
                  Nothing planned yet. Add the first activity below.
                </p>
              ) : (
                <ul className="mt-2.5 space-y-2">
                  {groups.map((group) => {
                    const { event } = group;
                    const names = athleteNames(group);
                    const time =
                      getEventTimeLabel(event.startDateLocal) ?? "All day";
                    const category = getEventCategoryLabel(event.category);
                    const sport = event.type
                      ? getSportLabel(event.type)
                      : null;
                    const targets: string[] = [];
                    if (event.plannedTimeSeconds !== null) {
                      targets.push(
                        formatDurationShort(event.plannedTimeSeconds),
                      );
                    }
                    if (event.plannedDistanceMeters !== null) {
                      targets.push(
                        formatDistanceShort(
                          event.plannedDistanceMeters,
                          unitSystem,
                        ),
                      );
                    }
                    if (event.plannedLoad !== null) {
                      targets.push(`${Math.round(event.plannedLoad)} load`);
                    }
                    const confirming = confirmKey === group.key;
                    const busy = deletingKey === group.key;

                    return (
                      <li
                        key={group.key}
                        className="rounded-2xl surface-3d p-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="break-words text-sm font-semibold text-on-surface">
                              {event.name}
                            </p>
                            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
                              <span>{category}</span>
                              {sport ? <span>· {sport}</span> : null}
                              <span>· {time}</span>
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
                            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                              <span className="text-[0.68rem] font-medium text-muted">
                                Shows on
                              </span>
                              {names.map((name) => (
                                <span
                                  key={name}
                                  className="rounded-md border border-outline bg-surface-muted/60 px-2 py-0.5 text-[0.7rem] font-medium text-on-surface"
                                >
                                  {name}
                                </span>
                              ))}
                            </div>
                          </div>
                          {confirming ? null : (
                            <button
                              type="button"
                              onClick={() => {
                                setRemoveError(null);
                                setConfirmKey(group.key);
                              }}
                              disabled={deleting}
                              aria-label={`Remove ${event.name} from ${groupLabel(names)}`}
                              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-medium text-muted transition-colors hover:bg-surface-muted hover:text-error focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
                            >
                              <Trash2
                                aria-hidden="true"
                                className="size-3.5"
                                strokeWidth={1.8}
                              />
                              Remove
                            </button>
                          )}
                        </div>

                        {confirming ? (
                          <div
                            role="group"
                            aria-label="Confirm remove"
                            className={cn(
                              "mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-outline bg-surface-muted/50 px-3 py-2",
                            )}
                          >
                            <span className="mr-auto text-xs leading-relaxed text-muted">
                              Remove from {groupLabel(names)}?
                            </span>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={deleting}
                              onClick={() => setConfirmKey(null)}
                            >
                              Keep
                            </Button>
                            <Button
                              type="button"
                              variant="danger"
                              size="sm"
                              disabled={deleting}
                              onClick={() => void handleRemove(group)}
                            >
                              {busy ? (
                                <LoaderCircle
                                  aria-hidden="true"
                                  className="size-3.5 animate-spin motion-reduce:animate-none"
                                />
                              ) : null}
                              {busy ? "Removing..." : "Remove"}
                            </Button>
                          </div>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section aria-label="Completed activities" className="mt-5">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-on-surface">
                  Completed by athletes
                </h3>
                <span className="tnum rounded-full bg-surface-container px-2 py-0.5 text-xs font-semibold text-muted">
                  {activities.length}
                </span>
              </div>

              {activities.length === 0 ? (
                <p className="mt-2.5 rounded-xl border border-dashed border-outline bg-surface-muted/35 px-3.5 py-3 text-xs leading-relaxed text-muted">
                  No athlete activities have been shared for this day yet.
                </p>
              ) : (
                <ul className="mt-2.5 space-y-2">
                  {activities.map((activity) => {
                    const tone = SPORT_COLORS[getSportGroup(activity.type)];
                    const time = getEventTimeLabel(activity.startDateLocal);
                    const chips: string[] = [];
                    if (
                      activity.distanceMeters !== null &&
                      activity.distanceMeters > 0
                    ) {
                      chips.push(
                        formatDistanceShort(
                          activity.distanceMeters,
                          unitSystem,
                        ),
                      );
                    }
                    if (
                      activity.movingTimeSeconds !== null &&
                      activity.movingTimeSeconds > 0
                    ) {
                      chips.push(
                        formatDurationShort(activity.movingTimeSeconds),
                      );
                    }
                    if (
                      activity.averageHeartRate !== null &&
                      activity.averageHeartRate > 0
                    ) {
                      chips.push(
                        `${Math.round(activity.averageHeartRate)} bpm avg`,
                      );
                    }
                    return (
                      <li
                        key={activity.id}
                        className="flex items-start gap-3 rounded-2xl border border-dashed border-outline bg-surface-muted/30 p-3"
                      >
                        <span
                          aria-hidden="true"
                          className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg"
                          style={{
                            backgroundColor: `color-mix(in oklab, ${tone} 16%, var(--surface))`,
                            color: tone,
                          }}
                        >
                          <CircleCheck className="size-4" strokeWidth={2} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="break-words text-sm font-semibold text-on-surface">
                            {activity.name}
                          </p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
                            <span>{activity.athlete.name}</span>
                            {activity.type ? (
                              <span>· {getSportLabel(activity.type)}</span>
                            ) : null}
                            {time ? <span>· {time}</span> : null}
                          </p>
                          {chips.length > 0 ? (
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {chips.map((chip) => (
                                <span
                                  key={chip}
                                  className="tnum rounded-full bg-surface-container px-2 py-0.5 text-[0.68rem] font-semibold text-on-surface"
                                >
                                  {chip}
                                </span>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <div className="mt-5 border-t border-outline pt-4">
              <PlannedActivityForm
                key={`${day}-new`}
                athletes={athletes}
                initialDate={day}
                editing={null}
                onDone={onSaved}
                onCancel={onClose}
              />
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}
