"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  Award,
  BarChart3,
  CalendarRange,
  Flame,
  Medal,
  TrendingUp,
} from "lucide-react";
import { PageHeading } from "@/components/app/page-heading";
import { FitnessProgressionChart } from "@/components/fitness/fitness-progression-chart";
import { PmcChart } from "@/components/fitness/pmc-chart";
import { SportProgressionChart } from "@/components/fitness/sport-progression-chart";
import { VolumeChart } from "@/components/fitness/volume-chart";
import {
  BibTag,
  StickerStat,
  ZineCard,
  ZineSection,
} from "@/components/dashboard/zine";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { usePreferences } from "@/components/providers/preferences-provider";
import {
  useFitnessActivities,
  useWellnessRange,
} from "@/hooks/use-fitness-data";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { getActivityDateKey } from "@/lib/calendar";
import { dateKeyToUtcMs, MIN_DATE_KEY } from "@/lib/date-keys";
import {
  buildPmcSeries,
  buildVolumeSeries,
  FITNESS_RANGE_OPTIONS,
  formatVolumeValue,
  getFitnessRange,
  type FitnessRangeId,
} from "@/lib/fitness";
import {
  buildFitnessInsights,
  buildTrainingSnapshot,
  getTrainingFetchRange,
  type InsightTone,
} from "@/lib/insights";
import {
  buildFitnessProgression,
  buildSportProgressions,
} from "@/lib/progression";
import { getSportGroup, getSportLabel } from "@/lib/sports";
import {
  formatDistanceShort,
  formatDurationShort,
} from "@/lib/units";
import { cn } from "@/lib/utils";

const INSIGHT_TONE: Record<InsightTone, string> = {
  good: "bg-secondary-container text-on-secondary-container",
  watch: "bg-error-surface text-on-error-surface",
  neutral: "bg-surface-container text-muted",
};

function ReportsSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading reports" className="space-y-5">
      <span className="sr-only">Loading reports...</span>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-28" rounded="2xl" />
        ))}
      </div>
      <Skeleton className="h-80 w-full" rounded="2xl" />
    </div>
  );
}

export function ReportsView() {
  const today = useTodayKey();
  const unitSystem = useUnitSystem();
  const { preferences } = usePreferences();
  const [rangeId, setRangeId] = useState<FitnessRangeId>("3m");

  const range = useMemo(
    () => (today ? getFitnessRange(rangeId, today) : null),
    [rangeId, today],
  );
  const fetchRange = useMemo(
    () => (today && range ? getTrainingFetchRange(range, today) : null),
    [range, today],
  );
  const wellnessQuery = useWellnessRange(fetchRange);
  const activitiesQuery = useFitnessActivities(range);

  const wellness = useMemo(
    () => wellnessQuery.data ?? [],
    [wellnessQuery.data],
  );
  const activities = useMemo(
    () => activitiesQuery.data ?? [],
    [activitiesQuery.data],
  );

  const pmcPoints = useMemo(
    () => (range ? buildPmcSeries(wellness, range) : []),
    [range, wellness],
  );
  const progression = useMemo(
    () =>
      range
        ? buildFitnessProgression(
            wellness,
            activities,
            range,
            preferences.firstDayOfWeek,
          )
        : null,
    [activities, preferences.firstDayOfWeek, range, wellness],
  );
  const volume = useMemo(
    () =>
      range
        ? buildVolumeSeries(
            activities,
            range,
            "week",
            preferences.firstDayOfWeek,
            "time",
          )
        : null,
    [activities, preferences.firstDayOfWeek, range],
  );
  const sportProgressions = useMemo(
    () =>
      range
        ? buildSportProgressions(
            activities,
            range,
            preferences.firstDayOfWeek,
          )
        : [],
    [activities, preferences.firstDayOfWeek, range],
  );
  const snapshot = useMemo(
    () =>
      today
        ? buildTrainingSnapshot({ today, wellness, activities })
        : null,
    [activities, today, wellness],
  );
  const insights = useMemo(
    () => (snapshot ? buildFitnessInsights(snapshot) : []),
    [snapshot],
  );

  const inRange = useMemo(() => {
    if (!range) return [];
    return activities.filter((activity) => {
      if (activity.limited) return false;
      const day = getActivityDateKey(activity);
      return day !== null && day >= range.from && day <= range.to;
    });
  }, [activities, range]);

  const totals = useMemo(() => {
    let time = 0;
    let distance = 0;
    let load = 0;
    for (const activity of inRange) {
      time += activity.movingTimeSeconds ?? 0;
      distance += activity.distanceMeters ?? 0;
      load += activity.trainingLoad ?? 0;
    }
    return { time, distance, load };
  }, [inRange]);

  const longest = useMemo(() => {
    let best: (typeof inRange)[number] | null = null;
    for (const activity of inRange) {
      const seconds = activity.movingTimeSeconds ?? 0;
      if (!best || seconds > (best.movingTimeSeconds ?? 0)) best = activity;
    }
    return best;
  }, [inRange]);

  const biggestWeek = useMemo(() => {
    if (!volume) return null;
    let best = null as (typeof volume.buckets)[number] | null;
    for (const bucket of volume.buckets) {
      if (!best || bucket.total > best.total) best = bucket;
    }
    return best && best.total > 0 ? best : null;
  }, [volume]);

  const topSport = useMemo(() => {
    const counts = new Map<string, number>();
    for (const activity of inRange) {
      const group = getSportGroup(activity.type);
      counts.set(group, (counts.get(group) ?? 0) + 1);
    }
    let best: { group: string; count: number } | null = null;
    for (const [group, count] of counts) {
      if (!best || count > best.count) best = { group, count };
    }
    return best;
  }, [inRange]);

  if (!today || !range) return <ReportsSkeleton />;

  const todayMs = dateKeyToUtcMs(today);
  const pmcRangeStartMs =
    range.from === MIN_DATE_KEY && pmcPoints.length > 0
      ? (pmcPoints[0]?.timeMs ?? todayMs)
      : dateKeyToUtcMs(range.from);
  const hasCharts = pmcPoints.length > 0 || inRange.length > 0;

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeading
        title="Progress reports"
        description="The season so far, on one sheet. Charts first, bragging rights second."
      >
        <div>
          <span id="reports-range-label" className="sr-only">
            Report range
          </span>
          <SegmentedControl
            name="reports-range"
            value={rangeId}
            options={FITNESS_RANGE_OPTIONS}
            onChange={setRangeId}
            labelledBy="reports-range-label"
          />
        </div>
      </PageHeading>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StickerStat
          label="Sessions"
          value={String(inRange.length)}
          hint="Recorded in this window"
          accent="papaya"
        />
        <StickerStat
          label="Time"
          value={formatDurationShort(totals.time)}
          hint="Moving time"
          accent="aqua"
        />
        <StickerStat
          label="Distance"
          value={formatDistanceShort(totals.distance, unitSystem)}
          hint="Across every sport"
          accent="blue"
        />
        <StickerStat
          label="Load"
          value={String(Math.round(totals.load))}
          hint={
            progression?.ctlChange !== null &&
            progression?.ctlChange !== undefined
              ? `Fitness ${progression.ctlChange >= 0 ? "+" : ""}${progression.ctlChange.toFixed(1)} in range`
              : "Total training load"
          }
          accent="citron"
        />
      </div>

      {!hasCharts ? (
        <ZineCard className="p-6 text-center sm:p-10">
          <BarChart3 aria-hidden="true" className="mx-auto size-6 text-muted" />
          <p className="display-title mt-3 text-lg text-on-surface">
            No progress to chart yet
          </p>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-muted">
            Sync activities and wellness data in intervals.icu, then come back
            to see the season build.
          </p>
          <Link
            href="/fitness"
            className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-secondary hover:underline"
          >
            Open fitness & wellness
            <ArrowUpRight aria-hidden="true" className="size-3.5" />
          </Link>
        </ZineCard>
      ) : (
        <>
          {insights.length > 0 ? (
            <ZineSection kicker="Highlights" title="What the numbers say">
              <ul role="list" className="stagger grid list-none gap-3 sm:grid-cols-2">
                {insights.map((insight) => (
                  <li key={insight.id} className="min-w-0">
                    <ZineCard className="h-full p-4">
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
                  </li>
                ))}
              </ul>
            </ZineSection>
          ) : null}

          {pmcPoints.length > 0 ? (
            <ZineSection kicker="Chart one" title="Fitness, fatigue, form">
              <ZineCard className="p-4 sm:p-5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <BibTag accent="aqua">Fitness</BibTag>
                  <BibTag accent="papaya">Fatigue</BibTag>
                  <BibTag accent="citron">Form</BibTag>
                </div>
                <div className="mt-3">
                  <PmcChart
                    points={pmcPoints}
                    rangeStartMs={pmcRangeStartMs}
                    todayMs={todayMs}
                  />
                </div>
              </ZineCard>
            </ZineSection>
          ) : null}

          {progression && progression.points.length > 0 ? (
            <ZineSection kicker="Chart two" title="Load against fitness">
              <ZineCard className="p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-muted">
                    Bars are training load per bucket. The line is fitness.
                  </p>
                  {progression.bestLoad ? (
                    <BibTag accent="papaya">
                      Best: {progression.bestLoad.fullLabel} ·{" "}
                      {Math.round(progression.bestLoad.load)}
                    </BibTag>
                  ) : null}
                </div>
                <div className="mt-3">
                  <FitnessProgressionChart progression={progression} />
                </div>
              </ZineCard>
            </ZineSection>
          ) : null}

          {volume && volume.total > 0 ? (
            <ZineSection kicker="Chart three" title="Training volume">
              <ZineCard className="p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-muted">
                    Time per week, stacked by sport.
                  </p>
                  <BibTag accent="citron">
                    {formatVolumeValue("time", volume.total, unitSystem)} total
                  </BibTag>
                </div>
                <div className="mt-3">
                  <VolumeChart
                    series={volume}
                    metric="time"
                    unitSystem={unitSystem}
                  />
                </div>
              </ZineCard>
            </ZineSection>
          ) : null}

          {sportProgressions.length > 0 ? (
            <ZineSection kicker="Chart four" title="By sport">
              <div className="space-y-4">
                {sportProgressions.slice(0, 2).map((sport) => (
                  <ZineCard key={sport.group} className="p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="bib text-muted">
                          {getSportLabel(sport.group)}
                        </p>
                        <p className="mt-1 text-sm font-semibold text-on-surface">
                          {sport.totalSessions}{" "}
                          {sport.totalSessions === 1 ? "session" : "sessions"} ·{" "}
                          {sport.volumeKind === "distance"
                            ? formatDistanceShort(
                                sport.totalVolume,
                                unitSystem,
                              )
                            : formatDurationShort(sport.totalVolume)}
                        </p>
                      </div>
                      {sport.metricLabel ? (
                        <BibTag accent="blue">{sport.metricLabel}</BibTag>
                      ) : null}
                    </div>
                    <div className="mt-3">
                      <SportProgressionChart
                        progression={sport}
                        unitSystem={unitSystem}
                      />
                    </div>
                  </ZineCard>
                ))}
              </div>
            </ZineSection>
          ) : null}

          <ZineSection kicker="Podium" title="Season stickers">
            <div className="grid gap-3 sm:grid-cols-3">
              <ZineCard className="p-4">
                <div className="flex items-center gap-2">
                  <Medal aria-hidden="true" className="size-4 text-muted" />
                  <p className="bib text-muted">Longest session</p>
                </div>
                <p className="mt-2 text-sm font-semibold text-on-surface">
                  {longest ? longest.name : "—"}
                </p>
                <p className="tnum mt-1 text-xs text-muted">
                  {longest?.movingTimeSeconds !== null &&
                  longest?.movingTimeSeconds !== undefined
                    ? formatDurationShort(longest.movingTimeSeconds)
                    : "No sessions in range"}
                </p>
              </ZineCard>
              <ZineCard className="p-4">
                <div className="flex items-center gap-2">
                  <Flame aria-hidden="true" className="size-4 text-muted" />
                  <p className="bib text-muted">Biggest week</p>
                </div>
                <p className="mt-2 text-sm font-semibold text-on-surface">
                  {biggestWeek ? biggestWeek.fullLabel : "—"}
                </p>
                <p className="tnum mt-1 text-xs text-muted">
                  {biggestWeek
                    ? formatVolumeValue(
                        "time",
                        biggestWeek.total,
                        unitSystem,
                      )
                    : "No volume yet"}
                </p>
              </ZineCard>
              <ZineCard className="p-4">
                <div className="flex items-center gap-2">
                  <Award aria-hidden="true" className="size-4 text-muted" />
                  <p className="bib text-muted">Most sessions</p>
                </div>
                <p className="mt-2 text-sm font-semibold text-on-surface">
                  {topSport ? getSportLabel(topSport.group) : "—"}
                </p>
                <p className="tnum mt-1 text-xs text-muted">
                  {topSport
                    ? `${topSport.count} in this window`
                    : "No sessions in range"}
                </p>
              </ZineCard>
            </div>
          </ZineSection>
        </>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-outline pt-4">
        <Link
          href="/fitness"
          className="inline-flex items-center gap-1 text-sm font-semibold text-secondary hover:underline"
        >
          <TrendingUp aria-hidden="true" className="size-4" />
          Full fitness & wellness
        </Link>
        <Link
          href="/calendar"
          className="inline-flex items-center gap-1 text-sm font-semibold text-secondary hover:underline"
        >
          <CalendarRange aria-hidden="true" className="size-4" />
          Calendar
        </Link>
      </div>
    </div>
  );
}
