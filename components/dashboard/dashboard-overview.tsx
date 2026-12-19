"use client";

import Link from "next/link";
import { useMemo } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarCheck,
  ChevronRight,
  ListChecks,
  Moon,
  Sparkles,
} from "lucide-react";
import { DataError } from "@/components/app/data-error";
import {
  BibTag,
  LaneTape,
  StickerStat,
  ZineCard,
  ZineSection,
} from "@/components/dashboard/zine";
import { buttonClassName } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { SportTile } from "@/components/ui/sport-mark";
import { useAthleteProfile } from "@/hooks/use-athlete";
import { useCalendarData } from "@/hooks/use-calendar-data";
import {
  useFitnessActivities,
  useWellnessRange,
} from "@/hooks/use-fitness-data";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { sortActivities } from "@/lib/activities";
import { getActivityDateKey } from "@/lib/calendar";
import { formatActivityDate, formatDayLong } from "@/lib/calendar-format";
import { addDays } from "@/lib/date-keys";
import {
  describeForm,
  describeRampRate,
  formatOneDecimal,
  formatSigned,
  getFitnessRange,
  getLatestPmc,
} from "@/lib/fitness";
import {
  buildFitnessInsights,
  buildTrainingSnapshot,
  getTrainingFetchRange,
  type InsightTone,
} from "@/lib/insights";
import { getSportGroup, getSportLabel } from "@/lib/sports";
import { formatDistanceShort, formatDurationShort } from "@/lib/units";
import { cn } from "@/lib/utils";

const INSIGHT_TONE: Record<InsightTone, string> = {
  good: "bg-secondary-container text-on-secondary-container",
  watch: "bg-error-surface text-on-error-surface",
  neutral: "bg-surface-container text-muted",
};

function barTier(load: number, max: number): string {
  if (load <= 0) return "h-1.5 bg-surface-strong";
  const ratio = max > 0 ? load / max : 0;
  if (ratio > 0.75) return "h-12 bg-[var(--lane-papaya)]";
  if (ratio > 0.5) return "h-9 bg-[var(--lane-aqua)]";
  if (ratio > 0.25) return "h-6 bg-[var(--lane-citron)]";
  return "h-3.5 bg-[var(--lane-citron)]";
}

function DashboardSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading dashboard">
      <span className="sr-only">Loading dashboard...</span>
      <Skeleton className="h-44 w-full" rounded="2xl" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-28" rounded="2xl" />
        ))}
      </div>
      <Skeleton className="h-64 w-full" rounded="2xl" />
    </div>
  );
}

export function DashboardOverview() {
  const today = useTodayKey();
  const unitSystem = useUnitSystem();
  const athleteQuery = useAthleteProfile();

  const range = useMemo(
    () => (today ? getFitnessRange("3m", today) : null),
    [today],
  );
  const fetchRange = useMemo(
    () => (today && range ? getTrainingFetchRange(range, today) : null),
    [range, today],
  );
  const weekRange = useMemo(
    () => (today ? { from: today, to: addDays(today, 7) } : null),
    [today],
  );

  const wellnessQuery = useWellnessRange(fetchRange);
  const activitiesQuery = useFitnessActivities(range);
  const calendarQuery = useCalendarData(weekRange);

  const activities = useMemo(
    () => activitiesQuery.data ?? [],
    [activitiesQuery.data],
  );
  const wellness = useMemo(
    () => wellnessQuery.data ?? [],
    [wellnessQuery.data],
  );

  const pmc = useMemo(
    () => (today ? getLatestPmc(wellness, today) : null),
    [today, wellness],
  );
  const snapshot = useMemo(
    () =>
      today
        ? buildTrainingSnapshot({ today, wellness, activities })
        : null,
    [activities, today, wellness],
  );
  const insights = useMemo(
    () => (snapshot ? buildFitnessInsights(snapshot).slice(0, 2) : []),
    [snapshot],
  );
  const recent = useMemo(
    () =>
      sortActivities(activities, "date-desc")
        .filter((activity) => !activity.limited)
        .slice(0, 4),
    [activities],
  );
  const weekDays = useMemo(() => {
    if (!today) return [];
    const byDay = new Map<string, { sessions: number; load: number }>();
    for (const activity of activities) {
      const day = getActivityDateKey(activity);
      if (!day) continue;
      const entry = byDay.get(day) ?? { sessions: 0, load: 0 };
      entry.sessions += 1;
      entry.load += activity.trainingLoad ?? 0;
      byDay.set(day, entry);
    }
    return Array.from({ length: 7 }, (_, index) => {
      const day = addDays(today, index - 6);
      const entry = byDay.get(day);
      return {
        day,
        sessions: entry?.sessions ?? 0,
        load: entry?.load ?? 0,
      };
    });
  }, [activities, today]);
  const maxDayLoad = Math.max(0, ...weekDays.map((day) => day.load));
  const onDeck = useMemo(() => {
    if (!today) return [];
    const events = calendarQuery.data?.events ?? [];
    return events
      .filter(
        (event) =>
          event.category !== "NOTE" &&
          event.startDateLocal !== null &&
          event.startDateLocal.slice(0, 10) >= today,
      )
      .sort((a, b) =>
        (a.startDateLocal ?? "").localeCompare(b.startDateLocal ?? ""),
      )
      .slice(0, 3);
  }, [calendarQuery.data, today]);

  if (!today) return <DashboardSkeleton />;

  const firstName =
    athleteQuery.data?.firstName ?? athleteQuery.data?.name?.split(" ")[0];
  const form = describeForm(pmc?.form ?? null);
  const ramp = describeRampRate(pmc?.rampRate ?? null);
  const sessionsThisWeek = snapshot?.load.sessions ?? 0;

  return (
    <div className="space-y-6 sm:space-y-8">
      <header className="sticker relative overflow-hidden rounded-2xl bg-surface p-5 sm:p-7">
        <span
          aria-hidden="true"
          className="lane-tape absolute inset-x-0 top-0 h-1.5"
        />
        <div className="flex flex-wrap items-start justify-between gap-5 pt-1">
          <div className="min-w-0">
            <p className="bib text-muted">{formatDayLong(today)}</p>
            <h1 className="display-title mt-2 text-[1.85rem] leading-tight text-on-surface sm:text-[2.3rem]">
              {firstName ? `Hey, ${firstName}.` : "Hey, athlete."}
            </h1>
            <p className="mt-2 max-w-xl text-[0.85rem] leading-relaxed text-muted">
              Here is the tape for your training. Metrics, recent sessions, and
              what is coming up next.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Link
                href="/training-list"
                className={buttonClassName({ variant: "primary", size: "sm" })}
              >
                Browse training
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
              <Link
                href="/reports"
                className={buttonClassName({ variant: "outline", size: "sm" })}
              >
                Progress reports
              </Link>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <div className="-rotate-2 rounded-xl border border-[color:var(--edge)] bg-[var(--lane-citron)] px-4 py-3 text-[color:var(--on-lane)] shadow-sticker-sm">
              <p className="bib">This week</p>
              <p className="display-number mt-1 text-[2rem] leading-none">
                {sessionsThisWeek}
              </p>
              <p className="mt-0.5 text-[0.68rem] font-semibold uppercase tracking-[0.08em]">
                {sessionsThisWeek === 1 ? "session" : "sessions"}
              </p>
            </div>
          </div>
        </div>
      </header>

      {wellnessQuery.isError ? (
        <DataError
          title="Your training data could not load"
          error={wellnessQuery.error}
          onRetry={() => void wellnessQuery.refetch()}
          isRetrying={wellnessQuery.isFetching}
        />
      ) : null}

      <section aria-label="Core training metrics">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StickerStat
            label="Fitness"
            value={formatOneDecimal(pmc?.ctl ?? null)}
            hint="CTL — your rolling training load"
            accent="aqua"
            status={ramp?.label}
          />
          <StickerStat
            label="Fatigue"
            value={formatOneDecimal(pmc?.atl ?? null)}
            hint="ATL — how tired the last days left you"
            accent="papaya"
          />
          <StickerStat
            label="Form"
            value={pmc?.form === null || pmc?.form === undefined ? "—" : formatSigned(pmc.form)}
            hint="Form = fitness minus fatigue"
            accent="citron"
            status={form?.label}
          />
          <StickerStat
            label="7-day load"
            value={String(Math.round(snapshot?.load.load ?? 0))}
            hint={`${sessionsThisWeek} ${
              sessionsThisWeek === 1 ? "session" : "sessions"
            } · ${snapshot?.load.activeDays ?? 0} active days`}
            accent="blue"
          />
        </div>
      </section>

      {insights.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {insights.map((insight) => (
            <ZineCard key={insight.id} className="p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="bib text-muted">{insight.label}</p>
                <span
                  className={cn(
                    "shrink-0 -rotate-1 rounded-md px-1.5 py-1 text-[0.6rem] font-bold uppercase tracking-[0.08em]",
                    INSIGHT_TONE[insight.tone],
                  )}
                >
                  {insight.value}
                </span>
              </div>
              <p className="mt-2 text-[0.8rem] leading-relaxed text-on-surface">
                {insight.detail}
              </p>
            </ZineCard>
          ))}
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr]">
        <ZineSection kicker="Sticker sheet" title="The last seven days">
          <ZineCard className="p-4 sm:p-5">
            <div className="flex h-28 items-end justify-between gap-1.5">
              {weekDays.map((day) => (
                <div
                  key={day.day}
                  className="flex min-w-0 flex-1 flex-col items-center gap-1.5"
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "w-full rounded-t-md border border-[color:var(--edge)]",
                      barTier(day.load, maxDayLoad),
                    )}
                  />
                  <span className="tnum text-[0.62rem] font-semibold uppercase text-muted">
                    {day.day.slice(8)}
                  </span>
                  <span className="sr-only">
                    {day.sessions} sessions, {Math.round(day.load)} load
                  </span>
                </div>
              ))}
            </div>
            <p className="mt-3 border-t border-dashed border-outline pt-3 text-[0.72rem] text-muted">
              Each bar is a day. Taller means more load; the stripe at the top
              of the page is your lane tape.
            </p>
          </ZineCard>
        </ZineSection>

        <ZineSection
          kicker="On deck"
          title="Coming up"
          action={
            <Link
              href="/calendar"
              className="inline-flex items-center gap-1 text-xs font-semibold text-secondary hover:underline"
            >
              Calendar
              <ChevronRight aria-hidden="true" className="size-3.5" />
            </Link>
          }
        >
          <ZineCard className="divide-y divide-outline">
            {onDeck.length === 0 ? (
              <div className="p-5">
                <CalendarCheck
                  aria-hidden="true"
                  className="size-5 text-muted"
                />
                <p className="mt-2 text-sm font-semibold text-on-surface">
                  Nothing on the calendar yet
                </p>
                <p className="mt-1 text-xs text-muted">
                  Planned sessions from intervals.icu show up here.
                </p>
              </div>
            ) : (
              onDeck.map((event) => {
                const group = getSportGroup(event.type);
                return (
                  <div
                    key={event.id}
                    className="flex items-center gap-3 p-3.5 sm:p-4"
                  >
                    <SportTile group={group} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-on-surface">
                        {event.name}
                      </p>
                      <p className="mt-0.5 text-[0.72rem] text-muted">
                        {event.startDateLocal?.slice(0, 10) ?? "Date TBD"} ·{" "}
                        {getSportLabel(event.type)}
                        {event.plannedLoad !== null
                          ? ` · ${Math.round(event.plannedLoad)} load`
                          : ""}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </ZineCard>
        </ZineSection>
      </div>

      <ZineSection
        kicker="Recent laps"
        title="Latest sessions"
        action={
          <Link
            href="/training-list"
            className="inline-flex items-center gap-1 text-xs font-semibold text-secondary hover:underline"
          >
            All training
            <ArrowUpRight aria-hidden="true" className="size-3.5" />
          </Link>
        }
      >
        <ZineCard className="divide-y divide-outline">
          {recent.length === 0 ? (
            <div className="p-5">
              <ListChecks aria-hidden="true" className="size-5 text-muted" />
              <p className="mt-2 text-sm font-semibold text-on-surface">
                No sessions yet
              </p>
              <p className="mt-1 text-xs text-muted">
                Synced activities appear here as soon as intervals.icu has them.
              </p>
            </div>
          ) : (
            recent.map((activity) => {
              const group = getSportGroup(activity.type);
              const day = getActivityDateKey(activity);
              return (
                <Link
                  key={activity.id}
                  href={`/session-details?id=${encodeURIComponent(activity.id)}`}
                  className="group flex items-center gap-3 p-3.5 transition-colors hover:bg-surface-muted/60 sm:p-4"
                >
                  <SportTile group={group} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-on-surface">
                      {activity.name}
                    </p>
                    <p className="mt-0.5 truncate text-[0.72rem] text-muted">
                      {getSportLabel(activity.type)}
                      {day ? ` · ${formatActivityDate(day, today)}` : ""}
                      {activity.distanceMeters !== null
                        ? ` · ${formatDistanceShort(
                            activity.distanceMeters,
                            unitSystem,
                          )}`
                        : ""}
                      {activity.movingTimeSeconds !== null
                        ? ` · ${formatDurationShort(
                            activity.movingTimeSeconds,
                          )}`
                        : ""}
                    </p>
                  </div>
                  <BibTag className="hidden shrink-0 sm:inline-flex">
                    {activity.trainingLoad !== null
                      ? `${Math.round(activity.trainingLoad)} load`
                      : "—"}
                  </BibTag>
                  <ChevronRight
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5"
                  />
                </Link>
              );
            })
          )}
        </ZineCard>
      </ZineSection>

      <div className="grid gap-3 sm:grid-cols-3">
        <ZineCard className="p-4">
          <div className="flex items-center gap-2">
            <Moon aria-hidden="true" className="size-4 text-muted" />
            <p className="bib text-muted">Sleep · 7 days</p>
          </div>
          <p className="display-number mt-2 text-xl text-on-surface">
            {snapshot?.sleepHours7d !== null && snapshot?.sleepHours7d !== undefined
              ? `${snapshot.sleepHours7d.toFixed(1)} h`
              : "—"}
          </p>
          <p className="mt-1 text-[0.7rem] text-muted">
            {snapshot?.sleepHoursBaseline !== null &&
            snapshot?.sleepHoursBaseline !== undefined
              ? `Baseline ${snapshot.sleepHoursBaseline.toFixed(1)} h`
              : "No baseline yet"}
          </p>
        </ZineCard>
        <ZineCard className="p-4">
          <div className="flex items-center gap-2">
            <Sparkles aria-hidden="true" className="size-4 text-muted" />
            <p className="bib text-muted">HRV · 7 days</p>
          </div>
          <p className="display-number mt-2 text-xl text-on-surface">
            {snapshot?.hrv7d !== null && snapshot?.hrv7d !== undefined
              ? Math.round(snapshot.hrv7d)
              : "—"}
          </p>
          <p className="mt-1 text-[0.7rem] text-muted">
            {snapshot?.hrvBaseline !== null &&
            snapshot?.hrvBaseline !== undefined
              ? `Baseline ${Math.round(snapshot.hrvBaseline)}`
              : "No baseline yet"}
          </p>
        </ZineCard>
        <ZineCard className="p-4">
          <div className="flex items-center gap-2">
            <LaneTape className="w-6" />
            <p className="bib text-muted">Resting HR</p>
          </div>
          <p className="display-number mt-2 text-xl text-on-surface">
            {snapshot?.restingHr7d !== null &&
            snapshot?.restingHr7d !== undefined
              ? `${Math.round(snapshot.restingHr7d)} bpm`
              : "—"}
          </p>
          <p className="mt-1 text-[0.7rem] text-muted">
            {snapshot?.restingHrBaseline !== null &&
            snapshot?.restingHrBaseline !== undefined
              ? `Baseline ${Math.round(snapshot.restingHrBaseline)} bpm`
              : "No baseline yet"}
          </p>
        </ZineCard>
      </div>
    </div>
  );
}
