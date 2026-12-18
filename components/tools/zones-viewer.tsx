"use client";

import {
  ArrowUpRight,
  Gauge,
  HeartPulse,
  Timer,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { EmptyPanel } from "@/components/fitness/empty-panel";
import { SectionError } from "@/components/fitness/section-error";
import { buttonClassName } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useSportSettings } from "@/hooks/use-tools-data";
import { useUnitSystem } from "@/hooks/use-unit-system";
import type { SportZoneGroup } from "@/lib/intervals/types";
import {
  formatHeartRateZoneRows,
  formatPaceZoneRows,
  formatPowerZoneRows,
  formatThresholdPace,
  getZoneColorClass,
  type ZoneDisplayRow,
} from "@/lib/tools";
import type { UnitSystem } from "@/lib/units";
import { cn } from "@/lib/utils";

function ZonesSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading training zones"
      className="space-y-4"
    >
      <span className="sr-only">Loading training zones...</span>
      <div aria-hidden="true" className="space-y-4">
        {Array.from({ length: 2 }, (_, index) => (
          <div
            key={index}
            className="rounded-[2rem] border border-outline bg-surface p-4 shadow-lift sm:p-6"
          >
            <Skeleton className="h-6 w-40" rounded="md" />
            <Skeleton className="mt-2 h-3 w-64 max-w-full" rounded="md" />
            <div className="mt-4 flex flex-wrap gap-2">
              <Skeleton className="h-8 w-24" rounded="full" />
              <Skeleton className="h-8 w-28" rounded="full" />
              <Skeleton className="h-8 w-32" rounded="full" />
            </div>
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              <Skeleton className="h-48 w-full" rounded="2xl" />
              <Skeleton className="h-48 w-full" rounded="2xl" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ThresholdChip({ label, value }: { label: string; value: string }) {
  return (
    <div className="inline-flex items-baseline gap-1.5 rounded-full border border-outline bg-surface-container/40 px-3 py-1.5">
      <dt className="text-[0.65rem] font-semibold uppercase tracking-[0.1em] text-muted">
        {label}
      </dt>
      <dd className="tnum text-xs font-semibold text-on-surface">{value}</dd>
    </div>
  );
}

function ZoneList({
  title,
  subtitle,
  icon: Icon,
  rows,
}: {
  title: string;
  subtitle: string;
  icon: LucideIcon;
  rows: ZoneDisplayRow[];
}) {
  if (rows.length === 0) return null;
  return (
    <section
      aria-label={`${title} zones`}
      className="rounded-2xl border border-outline bg-surface-container/25 p-4"
    >
      <div className="flex items-start gap-2.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface-container text-secondary">
          <Icon aria-hidden="true" className="size-4" />
        </span>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-on-surface">{title}</h3>
          <p className="mt-0.5 text-[0.68rem] leading-snug text-muted">
            {subtitle}
          </p>
        </div>
      </div>

      <ol className="mt-4 space-y-3">
        {rows.map((row) => (
          <li
            key={row.zone}
            className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2.5"
          >
            <span
              aria-hidden="true"
              className={cn(
                "mt-1 size-2.5 shrink-0 rounded-full",
                getZoneColorClass(row.zone),
              )}
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <span className="text-xs font-semibold text-on-surface">
                  {row.name}
                </span>
                <span className="tnum text-xs font-semibold text-on-surface">
                  {row.range}
                </span>
              </div>
              {row.hint ? (
                <p className="tnum mt-0.5 text-[0.68rem] text-muted">
                  {row.hint}
                </p>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function SportZoneCard({
  group,
  unitSystem,
}: {
  group: SportZoneGroup;
  unitSystem: UnitSystem;
}) {
  const heartRateRows = formatHeartRateZoneRows(group);
  const powerRows = formatPowerZoneRows(group);
  const paceRows = formatPaceZoneRows(group, unitSystem);
  const thresholdPace = formatThresholdPace(group, unitSystem);
  const showIndoorFtp =
    group.indoorFtpWatts !== null && group.indoorFtpWatts !== group.ftpWatts;

  const thresholds: { label: string; value: string }[] = [];
  if (group.ftpWatts !== null) {
    thresholds.push({ label: "FTP", value: `${Math.round(group.ftpWatts)} W` });
  }
  if (showIndoorFtp && group.indoorFtpWatts !== null) {
    thresholds.push({
      label: "Indoor FTP",
      value: `${Math.round(group.indoorFtpWatts)} W`,
    });
  }
  if (group.lthr !== null) {
    thresholds.push({ label: "LTHR", value: `${Math.round(group.lthr)} bpm` });
  }
  if (group.maxHeartRate !== null) {
    thresholds.push({
      label: "Max HR",
      value: `${Math.round(group.maxHeartRate)} bpm`,
    });
  }
  if (thresholdPace) {
    thresholds.push({ label: "Threshold pace", value: thresholdPace });
  }

  return (
    <section
      aria-labelledby={`zone-group-${group.id}`}
      className="rounded-[2rem] border border-outline bg-surface p-4 shadow-lift sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-secondary">
            Sport settings
          </p>
          <h2
            id={`zone-group-${group.id}`}
            className="display-title mt-1 break-words text-[1.35rem] text-on-surface"
          >
            {group.label}
          </h2>
          {group.types.length > 1 ? (
            <p className="mt-1 text-xs leading-relaxed text-muted">
              {group.types.join(" · ")}
            </p>
          ) : null}
        </div>
        {group.other ? (
          <span className="rounded-full border border-outline px-2.5 py-1 text-[0.62rem] font-semibold uppercase tracking-[0.08em] text-muted">
            Other sports
          </span>
        ) : null}
      </div>

      {thresholds.length > 0 ? (
        <dl className="mt-4 flex flex-wrap gap-2">
          {thresholds.map((item) => (
            <ThresholdChip
              key={item.label}
              label={item.label}
              value={item.value}
            />
          ))}
        </dl>
      ) : null}

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <ZoneList
          title="Heart rate"
          subtitle="Bpm ranges from your heart-rate zones."
          icon={HeartPulse}
          rows={heartRateRows}
        />
        <ZoneList
          title="Power"
          subtitle={
            group.ftpWatts !== null
              ? "Watts from your FTP and power zone percentages."
              : "Percent of FTP. Add an FTP in intervals.icu to see watts."
          }
          icon={Zap}
          rows={powerRows}
        />
        <ZoneList
          title="Pace"
          subtitle={
            group.thresholdPaceMps !== null
              ? "Pace ranges from your threshold pace and zone percentages."
              : "Percent of threshold speed. Add a threshold pace in intervals.icu to see paces."
          }
          icon={Timer}
          rows={paceRows}
        />
      </div>
    </section>
  );
}

export function ZonesViewer() {
  const unitSystem = useUnitSystem();
  const query = useSportSettings();

  if (query.isPending) return <ZonesSkeleton />;

  if (query.isError) {
    return (
      <section
        aria-label="Training zones error"
        className="rounded-[2rem] border border-outline bg-surface p-4 shadow-lift sm:p-6"
      >
        <SectionError
          title="Training zones could not load"
          error={query.error}
          onRetry={() => void query.refetch()}
          isRetrying={query.isFetching}
        />
      </section>
    );
  }

  const groups = query.data ?? [];
  if (groups.length === 0) {
    return (
      <section
        aria-label="No training zones"
        className="rounded-[2rem] border border-outline bg-surface p-4 shadow-lift sm:p-6"
      >
        <EmptyPanel
          icon={Gauge}
          title="No training zones found"
          body="Add heart-rate, power, or pace zones in your intervals.icu sport settings. Splitline reads those zones and thresholds and shows them here."
        >
          <a
            href="https://intervals.icu"
            target="_blank"
            rel="noopener noreferrer"
            className={buttonClassName({ variant: "outline", size: "sm" })}
          >
            Open intervals.icu
            <ArrowUpRight aria-hidden="true" className="size-4" />
          </a>
        </EmptyPanel>
      </section>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      <p className="text-sm leading-relaxed text-muted">
        Zones and thresholds come from your intervals.icu sport settings. Each
        sport group keeps its own zones. Splitline shows them read-only.
      </p>
      {groups.map((group) => (
        <SportZoneCard
          key={group.id}
          group={group}
          unitSystem={unitSystem}
        />
      ))}
    </div>
  );
}
