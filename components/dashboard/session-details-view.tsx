"use client";

import Link from "next/link";
import { useMemo } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  CircleDot,
  CloudSun,
  Compass,
  ListChecks,
  LoaderCircle,
  RefreshCw,
  Shirt,
  Target,
  TrendingUp,
} from "lucide-react";
import { ActivitySplits } from "@/components/activities/activity-splits";
import { ActivityZones } from "@/components/activities/activity-zones";
import { DataError } from "@/components/app/data-error";
import {
  BibTag,
  LaneTape,
  StickerStat,
  ZineCard,
  ZineSection,
  type LaneAccent,
} from "@/components/dashboard/zine";
import { buttonClassName } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { SportTile } from "@/components/ui/sport-mark";
import { useActivitiesRange } from "@/hooks/use-activities";
import {
  useActivitiesAround,
  useActivityDetail,
  useActivityStreams,
} from "@/hooks/use-activity-detail";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { getPresetRange, sortActivities } from "@/lib/activities";
import { buildSplits } from "@/lib/activity-analysis";
import {
  buildHeroStats,
  resolveAdjacentActivities,
} from "@/lib/activity-detail";
import { getActivityDateKey } from "@/lib/calendar";
import {
  formatActivityDate,
  formatDayLong,
  getLocalTimeLabel,
} from "@/lib/calendar-format";
import { getSportGroup, getSportLabel } from "@/lib/sports";
import {
  formatDistanceShort,
  formatDurationShort,
  formatTemperature,
  formatWeight,
} from "@/lib/units";

const HERO_ACCENTS: readonly LaneAccent[] = [
  "papaya",
  "aqua",
  "citron",
  "blue",
];

function intensityLabel(percent: number | null): string | null {
  if (percent === null) return null;
  if (percent >= 100) return "Above threshold";
  if (percent >= 90) return "Threshold";
  if (percent >= 75) return "Tempo";
  if (percent >= 60) return "Endurance";
  return "Easy spin";
}

function DetailSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading session" className="space-y-5">
      <span className="sr-only">Loading session...</span>
      <Skeleton className="h-52 w-full" rounded="2xl" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-24" rounded="2xl" />
        ))}
      </div>
      <Skeleton className="h-40 w-full" rounded="2xl" />
    </div>
  );
}

function KitRow({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Shirt;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface-muted text-muted">
        <Icon aria-hidden="true" className="size-4" strokeWidth={1.75} />
      </span>
      <p className="min-w-0 flex-1 text-[0.78rem] text-muted">{label}</p>
      <p className="max-w-[55%] truncate text-right text-[0.8rem] font-semibold text-on-surface">
        {value}
      </p>
    </div>
  );
}

/** Landing board shown when /session-details has no session id. */
export function SessionPicker() {
  const today = useTodayKey();
  const range = useMemo(
    () => (today ? getPresetRange("3m", today) : null),
    [today],
  );
  const activitiesQuery = useActivitiesRange(range);
  const recent = useMemo(
    () =>
      sortActivities(activitiesQuery.data ?? [], "date-desc")
        .filter((activity) => !activity.limited)
        .slice(0, 12),
    [activitiesQuery.data],
  );

  return (
    <div className="space-y-5">
      <header>
        <LaneTape className="mb-3" />
        <h1 className="display-title text-[1.7rem] text-on-surface sm:text-[2.05rem]">
          Pick a session
        </h1>
        <p className="mt-1.5 max-w-2xl text-[0.85rem] leading-relaxed text-muted">
          Choose one of your latest sessions to open its brief, kit, and lap
          sheet.
        </p>
      </header>

      {activitiesQuery.isPending ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-36" rounded="2xl" />
          ))}
        </div>
      ) : recent.length === 0 ? (
        <ZineCard className="p-6 text-center">
          <ListChecks aria-hidden="true" className="mx-auto size-6 text-muted" />
          <p className="display-title mt-3 text-lg text-on-surface">
            No sessions to open yet
          </p>
          <p className="mt-1.5 text-sm text-muted">
            Sync activities in intervals.icu, then come back.
          </p>
        </ZineCard>
      ) : (
        <ul role="list" className="stagger grid list-none grid-cols-2 gap-3 lg:grid-cols-3">
          {recent.map((activity) => {
            const day = getActivityDateKey(activity);
            return (
              <li key={activity.id} className="min-w-0">
                <Link
                  href={`/session-details?id=${encodeURIComponent(activity.id)}`}
                  className="sticker flex h-full flex-col rounded-2xl bg-surface p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <SportTile group={getSportGroup(activity.type)} size="sm" />
                    <ChevronRight
                      aria-hidden="true"
                      className="size-4 shrink-0 text-muted"
                    />
                  </div>
                  <p className="mt-3 line-clamp-2 text-[0.9rem] font-semibold leading-snug text-on-surface">
                    {activity.name}
                  </p>
                  <p className="mt-auto pt-2 text-[0.7rem] text-muted">
                    {day && today ? formatActivityDate(day, today) : "Date unavailable"}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <div>
        <Link
          href="/training-list"
          className={buttonClassName({ variant: "outline", size: "sm" })}
        >
          Open the full catalog
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
    </div>
  );
}

export function SessionDetailsView({ activityId }: { activityId: string }) {
  const today = useTodayKey();
  const unitSystem = useUnitSystem();
  const detailQuery = useActivityDetail(activityId);
  const streamsQuery = useActivityStreams(activityId, true);
  const aroundQuery = useActivitiesAround(activityId);

  const splits = useMemo(
    () => buildSplits(streamsQuery.data ?? null, unitSystem),
    [streamsQuery.data, unitSystem],
  );
  const adjacent = useMemo(() => {
    const detail = detailQuery.data;
    if (!detail) return { previous: null, next: null };
    return resolveAdjacentActivities(
      aroundQuery.data ?? [],
      activityId,
      detail.startDateLocal,
      detail.startDate,
    );
  }, [activityId, aroundQuery.data, detailQuery.data]);

  if (detailQuery.isPending) return <DetailSkeleton />;

  if (detailQuery.isError) {
    return (
      <DataError
        title="This session could not load"
        error={detailQuery.error}
        onRetry={() => void detailQuery.refetch()}
        isRetrying={detailQuery.isFetching}
      />
    );
  }

  const detail = detailQuery.data;
  const group = getSportGroup(detail.type);
  const day = detail.startDateLocal?.slice(0, 10) ?? null;
  const timeLabel = getLocalTimeLabel(detail.startDateLocal);
  const hero = buildHeroStats(detail, unitSystem);
  const focus = intensityLabel(detail.intensityPercent);
  const hasZones = detail.zoneSets.some(
    (set) => set.totalSeconds > 0 && set.buckets.some((b) => b.seconds > 0),
  );
  const tags = [
    detail.race ? "Race" : null,
    detail.trainer ? "Indoor" : null,
    detail.commute ? "Commute" : null,
    detail.limited ? "Strava summary" : null,
  ].filter((tag): tag is string => tag !== null);

  return (
    <div className="space-y-6 sm:space-y-8">
      <header className="sticker relative overflow-hidden rounded-2xl bg-surface p-5 sm:p-7">
        <span
          aria-hidden="true"
          className="lane-tape absolute inset-x-0 top-0 h-1.5"
        />
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <Link
            href="/training-list"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted transition-colors hover:text-on-surface"
          >
            <ArrowLeft aria-hidden="true" className="size-3.5" />
            Training catalog
          </Link>
          <div className="flex items-center gap-1.5">
            {adjacent.previous ? (
              <Link
                href={`/session-details?id=${encodeURIComponent(adjacent.previous.id)}`}
                aria-label={`Previous session: ${adjacent.previous.name}`}
                title={adjacent.previous.name}
                className={buttonClassName({
                  variant: "outline",
                  size: "icon",
                })}
              >
                <ArrowLeft aria-hidden="true" className="size-4" />
              </Link>
            ) : null}
            {adjacent.next ? (
              <Link
                href={`/session-details?id=${encodeURIComponent(adjacent.next.id)}`}
                aria-label={`Next session: ${adjacent.next.name}`}
                title={adjacent.next.name}
                className={buttonClassName({
                  variant: "outline",
                  size: "icon",
                })}
              >
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            ) : null}
          </div>
        </div>

        <div className="mt-5 flex items-start gap-3 sm:gap-4">
          <SportTile group={group} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <BibTag accent="papaya">{getSportLabel(detail.type)}</BibTag>
              {day ? (
                <BibTag>{formatActivityDate(day, today ?? day)}</BibTag>
              ) : null}
              {timeLabel ? <BibTag>{timeLabel}</BibTag> : null}
            </div>
            <h1 className="display-title mt-2 text-[1.6rem] leading-tight text-on-surface sm:text-[2.05rem]">
              {detail.name}
            </h1>
            <p className="mt-1 text-[0.8rem] text-muted">
              {day ? formatDayLong(day) : "Date unavailable"}
              {detail.deviceName ? ` · ${detail.deviceName}` : ""}
            </p>
            {tags.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="bib -rotate-1 rounded-md border border-[color:var(--edge)] bg-surface-muted px-1.5 py-1 text-on-surface"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </header>

      <section aria-label="Session numbers">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {hero.slice(0, 4).map((stat, index) => (
            <StickerStat
              key={stat.label}
              label={stat.label}
              value={stat.value}
              accent={HERO_ACCENTS[index % HERO_ACCENTS.length] ?? "papaya"}
            />
          ))}
          {hero.length === 0 ? (
            <StickerStat
              label="Session"
              value="—"
              hint="No numbers were recorded for this session."
              accent="papaya"
              className="col-span-2"
            />
          ) : null}
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
        <ZineSection kicker="Objectives" title="The brief">
          <ZineCard className="p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[var(--lane-citron)] text-[color:var(--on-lane)]">
                <Target aria-hidden="true" className="size-4" strokeWidth={2} />
              </span>
              <div className="min-w-0">
                {detail.description ? (
                  <p className="whitespace-pre-line text-[0.85rem] leading-relaxed text-on-surface">
                    {detail.description}
                  </p>
                ) : (
                  <p className="text-[0.85rem] leading-relaxed text-muted">
                    No notes were added to this session in intervals.icu. The
                    numbers below are what the session actually asked of you.
                  </p>
                )}
              </div>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-dashed border-outline pt-4">
              <div>
                <dt className="bib text-muted">Focus</dt>
                <dd className="mt-1 text-sm font-semibold text-on-surface">
                  {focus ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="bib text-muted">Intensity</dt>
                <dd className="tnum mt-1 text-sm font-semibold text-on-surface">
                  {detail.intensityPercent !== null
                    ? `${Math.round(detail.intensityPercent)}%`
                    : "—"}
                </dd>
              </div>
              <div>
                <dt className="bib text-muted">Training load</dt>
                <dd className="tnum mt-1 text-sm font-semibold text-on-surface">
                  {detail.trainingLoad !== null
                    ? Math.round(detail.trainingLoad)
                    : "—"}
                </dd>
              </div>
              <div>
                <dt className="bib text-muted">Elapsed</dt>
                <dd className="tnum mt-1 text-sm font-semibold text-on-surface">
                  {detail.elapsedTimeSeconds !== null
                    ? formatDurationShort(detail.elapsedTimeSeconds)
                    : "—"}
                </dd>
              </div>
            </dl>
          </ZineCard>
        </ZineSection>

        <ZineSection kicker="Materials" title="Kit & conditions">
          <ZineCard className="divide-y divide-outline">
            <KitRow
              icon={Shirt}
              label="Recorded on"
              value={detail.deviceName ?? "Not recorded"}
            />
            <KitRow
              icon={Compass}
              label="Setting"
              value={
                detail.trainer
                  ? "Indoor trainer"
                  : detail.commute
                    ? "Commute"
                    : "Outdoors"
              }
            />
            <KitRow
              icon={TrendingUp}
              label="Distance"
              value={
                detail.distanceMeters !== null
                  ? formatDistanceShort(detail.distanceMeters, unitSystem)
                  : "—"
              }
            />
            {detail.weightKg !== null ? (
              <KitRow
                icon={CircleDot}
                label="Body weight"
                value={formatWeight(detail.weightKg, unitSystem)}
              />
            ) : null}
            {detail.hasWeather &&
            detail.averageWeatherTempC !== null ? (
              <KitRow
                icon={CloudSun}
                label="Weather"
                value={formatTemperature(
                  detail.averageWeatherTempC,
                  unitSystem,
                )}
              />
            ) : detail.averageTempC !== null ? (
              <KitRow
                icon={CloudSun}
                label="Average temp"
                value={formatTemperature(detail.averageTempC, unitSystem)}
              />
            ) : null}
            {detail.ftpWatts !== null ? (
              <KitRow
                icon={TrendingUp}
                label="FTP"
                value={`${Math.round(detail.ftpWatts)} W`}
              />
            ) : null}
          </ZineCard>
        </ZineSection>
      </div>

      <ZineSection kicker="Progress" title="How it went">
        <div className="space-y-4">
          {splits.length > 0 ? (
            <ZineCard className="p-4 sm:p-5">
              <h3 className="display-title text-base text-on-surface">
                Splits
              </h3>
              <p className="mt-1 text-xs text-muted">
                Lap by lap, with the fastest one marked.
              </p>
              <div className="mt-3">
                <ActivitySplits splits={splits} unitSystem={unitSystem} />
              </div>
            </ZineCard>
          ) : null}

          {hasZones ? (
            <ZineCard className="p-4 sm:p-5">
              <h3 className="display-title text-base text-on-surface">
                Time in zones
              </h3>
              <p className="mt-1 text-xs text-muted">
                Where the work actually landed.
              </p>
              <div className="mt-3">
                <ActivityZones
                  zoneSets={detail.zoneSets}
                  unitSystem={unitSystem}
                  group={group}
                />
              </div>
            </ZineCard>
          ) : null}

          {splits.length === 0 && !hasZones ? (
            <ZineCard className="p-5">
              <LoaderCircle
                aria-hidden="true"
                className="size-4 text-muted"
              />
              <p className="mt-2 text-sm font-semibold text-on-surface">
                No lap or zone detail
              </p>
              <p className="mt-1 text-xs text-muted">
                This session was recorded without streams, so there is nothing
                to break down. The summary numbers above still count.
              </p>
            </ZineCard>
          ) : null}

          {streamsQuery.isError ? (
            <div className="flex items-center gap-2 text-xs text-muted">
              <RefreshCw aria-hidden="true" className="size-3.5" />
              Stream data did not load, so splits may be missing.
            </div>
          ) : null}
        </div>
      </ZineSection>

      <div className="flex flex-wrap items-center gap-2 border-t border-outline pt-4">
        <Link
          href="/training-list"
          className={buttonClassName({ variant: "outline", size: "sm" })}
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Back to catalog
        </Link>
        {adjacent.next ? (
          <Link
            href={`/session-details?id=${encodeURIComponent(adjacent.next.id)}`}
            className={buttonClassName({
              variant: "ghost",
              size: "sm",
              className: "max-w-full",
            })}
          >
            <span className="truncate">Next: {adjacent.next.name}</span>
            <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
          </Link>
        ) : null}
      </div>
    </div>
  );
}
