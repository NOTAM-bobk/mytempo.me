import type { ReactNode } from "react";
import {
  Bike,
  BedDouble,
  CalendarDays,
  Dumbbell,
  Flag,
  Footprints,
  Gauge,
  Route,
  TrendingUp,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { formatDayShort } from "@/lib/calendar-format";
import {
  PHASE_LABELS,
  type PlanPhase,
  type PlanSession,
  type PlanSessionType,
  type PlanWeek,
} from "@/lib/plan-templates";
import {
  formatDistanceShort,
  formatDurationShort,
  type UnitSystem,
} from "@/lib/units";
import { cn } from "@/lib/utils";

const SESSION_ICONS: Record<PlanSessionType, LucideIcon> = {
  easy: Footprints,
  long: Route,
  tempo: Gauge,
  intervals: Zap,
  cross: Bike,
  rest: BedDouble,
  race: Flag,
  strength: Dumbbell,
};

const PHASE_STYLES: Record<PlanPhase, string> = {
  base: "bg-surface-muted text-muted",
  build: "bg-primary-container/50 text-on-primary-container",
  peak: "bg-primary-container text-on-primary-container",
  taper: "bg-secondary-container/60 text-on-secondary-container",
  race: "bg-primary text-on-primary",
};

export type PlanPreviewData = {
  title?: string;
  summary?: string | null;
  raceDate?: string | null;
  weeks: readonly PlanWeek[];
  notes?: readonly string[];
};

function sessionMeta(session: PlanSession): string[] {
  const parts: string[] = [];
  if (session.distanceMeters !== null && session.distanceMeters > 0) {
    parts.push("distance");
  }
  if (session.durationMinutes !== null && session.durationMinutes > 0) {
    parts.push("duration");
  }
  return parts;
}

function SessionRow({
  session,
  unitSystem,
}: {
  session: PlanSession;
  unitSystem: UnitSystem;
}) {
  const Icon = SESSION_ICONS[session.type];
  const isRest = session.type === "rest";
  const isRace = session.type === "race";
  const meta = sessionMeta(session);
  return (
    <li
      className={cn(
        "flex items-start gap-3 px-4 py-3 sm:px-5",
        isRace && "bg-primary-container/25",
        isRest && "opacity-75",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg",
          isRace
            ? "bg-primary text-on-primary"
            : session.type === "intervals" || session.type === "tempo"
              ? "bg-primary-container/60 text-on-primary-container"
              : "bg-surface-container text-muted",
        )}
      >
        <Icon className="size-4" strokeWidth={1.8} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <p className="text-sm font-semibold text-on-surface">
            {session.name}
          </p>
          <p className="tnum shrink-0 text-[0.7rem] font-medium text-muted">
            {formatDayShort(session.date)}
            {session.sport !== "Run" && !isRest ? ` · ${session.sport}` : ""}
          </p>
        </div>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">
          {session.description}
        </p>
        {meta.length > 0 ? (
          <p className="tnum mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[0.7rem] font-medium text-on-surface">
            {session.distanceMeters !== null && session.distanceMeters > 0 ? (
              <span>{formatDistanceShort(session.distanceMeters, unitSystem)}</span>
            ) : null}
            {session.durationMinutes !== null && session.durationMinutes > 0 ? (
              <span>
                {formatDurationShort(Math.round(session.durationMinutes * 60))}
              </span>
            ) : null}
          </p>
        ) : null}
      </div>
    </li>
  );
}

/**
 * Shared week-by-week view for template plans and AI plans. Shows an overview
 * strip, optional notes, a caller-provided action area, and collapsible weeks.
 */
export function PlanPreview({
  plan,
  unitSystem,
  footer,
  defaultOpenWeeks = 1,
}: {
  plan: PlanPreviewData;
  unitSystem: UnitSystem;
  footer?: ReactNode;
  defaultOpenWeeks?: number;
}) {
  const totalWeeks = plan.weeks.length;
  const totalDistanceMeters = plan.weeks.reduce(
    (sum, week) => sum + week.targetDistanceMeters,
    0,
  );
  const peakWeekMeters = plan.weeks.reduce(
    (max, week) => Math.max(max, week.targetDistanceMeters),
    0,
  );
  const sessionCount = plan.weeks.reduce(
    (sum, week) =>
      sum + week.sessions.filter((session) => session.type !== "rest").length,
    0,
  );
  const raceSession = plan.weeks
    .flatMap((week) => week.sessions)
    .find((session) => session.type === "race");
  const raceDate = plan.raceDate ?? raceSession?.date ?? null;

  return (
    <div className="space-y-4">
      <section className="overflow-hidden rounded-xl border border-outline bg-surface shadow-panel">
        <div className="space-y-4 p-5 sm:p-6">
          <div>
            {plan.title ? (
              <h3 className="text-base font-semibold text-on-surface">
                {plan.title}
              </h3>
            ) : null}
            {plan.summary ? (
              <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted">
                {plan.summary}
              </p>
            ) : null}
          </div>

          <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-lg bg-surface-container/45 px-3.5 py-3">
              <dt className="flex items-center gap-1.5 text-[0.68rem] font-medium text-muted">
                <CalendarDays aria-hidden="true" className="size-3.5" />
                Length
              </dt>
              <dd className="tnum mt-1 text-base font-semibold text-on-surface">
                {totalWeeks} {totalWeeks === 1 ? "week" : "weeks"}
              </dd>
            </div>
            <div className="rounded-lg bg-surface-container/45 px-3.5 py-3">
              <dt className="flex items-center gap-1.5 text-[0.68rem] font-medium text-muted">
                <Route aria-hidden="true" className="size-3.5" />
                Total distance
              </dt>
              <dd className="tnum mt-1 text-base font-semibold text-on-surface">
                {formatDistanceShort(totalDistanceMeters, unitSystem)}
              </dd>
            </div>
            <div className="rounded-lg bg-surface-container/45 px-3.5 py-3">
              <dt className="flex items-center gap-1.5 text-[0.68rem] font-medium text-muted">
                <TrendingUp aria-hidden="true" className="size-3.5" />
                Peak week
              </dt>
              <dd className="tnum mt-1 text-base font-semibold text-on-surface">
                {formatDistanceShort(peakWeekMeters, unitSystem)}
              </dd>
            </div>
            <div className="rounded-lg bg-surface-container/45 px-3.5 py-3">
              <dt className="flex items-center gap-1.5 text-[0.68rem] font-medium text-muted">
                <Flag aria-hidden="true" className="size-3.5" />
                {raceDate ? "Race day" : "Workouts"}
              </dt>
              <dd className="tnum mt-1 text-base font-semibold text-on-surface">
                {raceDate
                  ? formatDayShort(raceDate, true)
                  : `${sessionCount} sessions`}
              </dd>
            </div>
          </dl>

          {plan.notes && plan.notes.length > 0 ? (
            <ul className="space-y-1.5 rounded-lg bg-surface-muted/60 px-3.5 py-3 text-xs leading-relaxed text-muted">
              {plan.notes.map((note, index) => (
                <li key={`${index}-${note}`} className="flex gap-2">
                  <span
                    aria-hidden="true"
                    className="mt-1.5 size-1 shrink-0 rounded-full bg-muted"
                  />
                  <span>{note}</span>
                </li>
              ))}
            </ul>
          ) : null}

          {footer ? <div>{footer}</div> : null}
        </div>
      </section>

      <section
        aria-label="Week by week plan"
        className="overflow-hidden rounded-xl border border-outline bg-surface shadow-panel"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-outline px-4 py-3.5 sm:px-5">
          <h3 className="text-sm font-semibold text-on-surface">
            Week by week
          </h3>
          <p className="text-xs text-muted">
            Select a week to see its sessions
          </p>
        </div>
        <div className="divide-y divide-outline">
          {plan.weeks.map((week, index) => {
            const workoutCount = week.sessions.filter(
              (session) => session.type !== "rest",
            ).length;
            return (
              <details
                key={`${week.weekNumber}-${week.startDate}`}
                open={index < defaultOpenWeeks || week.phase === "race"}
                className="group"
              >
                <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-3.5 transition-colors hover:bg-surface-muted/50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary sm:px-5 [&::-webkit-details-marker]:hidden">
                  <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-sm font-semibold text-on-surface">
                      Week {week.weekNumber}
                    </span>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[0.65rem] font-semibold",
                        PHASE_STYLES[week.phase],
                      )}
                    >
                      {PHASE_LABELS[week.phase]}
                    </span>
                    <span className="tnum text-xs text-muted">
                      {formatDayShort(week.startDate)} –{" "}
                      {formatDayShort(week.endDate)}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-3 text-xs">
                    <span className="tnum font-medium text-on-surface">
                      {formatDistanceShort(week.targetDistanceMeters, unitSystem)}
                    </span>
                    <span className="tnum hidden text-muted sm:inline">
                      {workoutCount}{" "}
                      {workoutCount === 1 ? "session" : "sessions"}
                    </span>
                    <span
                      aria-hidden="true"
                      className="text-muted transition-transform duration-150 group-open:rotate-180"
                    >
                      <svg
                        viewBox="0 0 16 16"
                        className="size-3.5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.75"
                      >
                        <path
                          d="M4 6l4 4 4-4"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </span>
                  </span>
                  <p className="w-full text-xs leading-relaxed text-muted">
                    {week.focus}
                  </p>
                </summary>
                {week.sessions.length > 0 ? (
                  <ul className="divide-y divide-outline border-t border-outline bg-surface-muted/20">
                    {[...week.sessions]
                      .sort((a, b) => a.date.localeCompare(b.date))
                      .map((session, sessionIndex) => (
                        <SessionRow
                          key={`${session.date}-${sessionIndex}-${session.name}`}
                          session={session}
                          unitSystem={unitSystem}
                        />
                      ))}
                  </ul>
                ) : (
                  <p className="border-t border-outline px-4 py-3 text-xs text-muted sm:px-5">
                    No sessions scheduled in this week.
                  </p>
                )}
              </details>
            );
          })}
        </div>
      </section>
    </div>
  );
}
