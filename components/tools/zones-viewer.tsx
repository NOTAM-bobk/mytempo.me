"use client";

import { useMemo, useState } from "react";
import { ArrowUpRight, Gauge, Pencil, X } from "lucide-react";
import { usePreferences } from "@/components/providers/preferences-provider";
import { EmptyPanel } from "@/components/fitness/empty-panel";
import { SectionError } from "@/components/fitness/section-error";
import {
  DEFAULT_HR_ZONE_SETTINGS,
  HrZoneEditor,
  type HrZoneFeedback,
} from "@/components/tools/hr-zone-editor";
import { buttonClassName } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useSportSettings } from "@/hooks/use-tools-data";
import { useUnitSystem } from "@/hooks/use-unit-system";
import {
  applySportHrZonesToGroups,
  getZoneSportGroup,
  suggestHrZones,
  type HrZoneSettings,
} from "@/lib/hr-zones";
import type { SportZoneGroup } from "@/lib/intervals/types";
import { SPORT_GROUPS } from "@/lib/sports";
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
    <div aria-busy="true" aria-label="Loading training zones" className="space-y-4">
      <span className="sr-only">Loading training zones...</span>
      <div aria-hidden="true" className="space-y-4">
        {Array.from({ length: 2 }, (_, index) => (
          <div
            key={index}
            className="rounded-xl border border-outline bg-surface p-4 shadow-panel sm:p-6"
          >
            <Skeleton className="h-6 w-40" rounded="md" />
            <div className="mt-4 flex flex-wrap gap-2">
              <Skeleton className="h-8 w-24" rounded="lg" />
              <Skeleton className="h-8 w-28" rounded="lg" />
              <Skeleton className="h-8 w-32" rounded="lg" />
            </div>
            <div className="mt-5 grid gap-4 md:grid-cols-3">
              <Skeleton className="h-44 w-full" rounded="lg" />
              <Skeleton className="h-44 w-full" rounded="lg" />
              <Skeleton className="h-44 w-full" rounded="lg" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ThresholdChip({ label, value }: { label: string; value: string }) {
  return (
    <div className="inline-flex items-baseline gap-1.5 rounded-lg border border-outline bg-surface-muted/60 px-2.5 py-1.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="tnum text-xs font-semibold text-on-surface">{value}</dd>
    </div>
  );
}

function ZoneList({ title, rows }: { title: string; rows: ZoneDisplayRow[] }) {
  if (rows.length === 0) return null;
  return (
    <section aria-label={`${title} zones`}>
      <h3 className="text-sm font-semibold text-on-surface">{title}</h3>
      <ol className="mt-3 space-y-2.5">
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
                <span className="text-xs font-medium text-on-surface">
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
  const { preferences, setPreference } = usePreferences();
  const [editing, setEditing] = useState(false);
  const [feedback, setFeedback] = useState<HrZoneFeedback | null>(null);
  const sport = getZoneSportGroup(group);
  const sportLabel = SPORT_GROUPS[sport].label;
  const customZones = preferences.sportHrZones[sport] ?? null;
  const editorSettings: HrZoneSettings =
    customZones ??
    suggestHrZones([group]) ??
    preferences.hrZones ??
    DEFAULT_HR_ZONE_SETTINGS;
  const editorKey = `${group.id}:${sport}:${JSON.stringify(editorSettings)}`;

  function toggleEditor() {
    setEditing((open) => !open);
    setFeedback(null);
  }

  function handleSave(settings: HrZoneSettings) {
    setPreference({
      sportHrZones: { ...preferences.sportHrZones, [sport]: settings },
    });
    setFeedback({
      tone: "success",
      text: `${sportLabel} heart-rate zones saved. They now apply here and on ${sportLabel} activity zone charts.`,
    });
  }

  function handleReset() {
    const next = { ...preferences.sportHrZones };
    delete next[sport];
    setPreference({ sportHrZones: next });
    setFeedback({
      tone: "success",
      text: `Custom ${sportLabel} zones removed. Default zones are back.`,
    });
  }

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
      className="rounded-xl border border-outline bg-surface p-4 shadow-panel sm:p-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2
            id={`zone-group-${group.id}`}
            className="display-title break-words text-[1.35rem] text-on-surface"
          >
            {group.label}
          </h2>
          {group.types.length > 1 ? (
            <p className="mt-0.5 text-xs text-muted">{group.types.join(" · ")}</p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {group.other ? (
            <span className="text-xs font-medium text-muted">Other sports</span>
          ) : null}
          <button
            type="button"
            onClick={toggleEditor}
            aria-expanded={editing}
            aria-controls={`zone-editor-${group.id}`}
            aria-label={`Edit heart-rate zones for ${sportLabel}`}
            className={buttonClassName({
              variant: editing ? "outline" : "ghost",
              size: "sm",
              className: "h-8 px-2.5 text-xs",
            })}
          >
            {editing ? (
              <X aria-hidden="true" className="size-3.5" strokeWidth={1.9} />
            ) : (
              <Pencil
                aria-hidden="true"
                className="size-3.5"
                strokeWidth={1.9}
              />
            )}
            {editing ? "Close" : "Edit HR zones"}
          </button>
        </div>
      </div>

      {thresholds.length > 0 ? (
        <dl className="mt-4 flex flex-wrap gap-2">
          {thresholds.map((item) => (
            <ThresholdChip key={item.label} label={item.label} value={item.value} />
          ))}
        </dl>
      ) : null}

      {editing ? (
        <div
          id={`zone-editor-${group.id}`}
          className="mt-5 border-t border-outline pt-5"
        >
          <p className="max-w-2xl text-xs leading-relaxed text-muted">
            Edit heart-rate zones for {sportLabel} in beats per minute. Saved
            zones apply here and on {sportLabel} activity zone charts. Power
            and pace zones stay in intervals.icu.
          </p>
          <HrZoneEditor
            key={editorKey}
            settings={editorSettings}
            customActive={customZones !== null}
            feedback={feedback}
            onFeedback={setFeedback}
            onSave={handleSave}
            onReset={handleReset}
            resetLabel="Reset to default"
            className="mt-4"
          />
        </div>
      ) : null}

      <div className="mt-5 grid gap-x-6 gap-y-6 border-t border-outline pt-5 md:grid-cols-3">
        <ZoneList title="Heart rate" rows={heartRateRows} />
        <ZoneList title="Power" rows={powerRows} />
        <ZoneList title="Pace" rows={paceRows} />
      </div>
    </section>
  );
}

export function ZonesViewer() {
  const unitSystem = useUnitSystem();
  const { preferences } = usePreferences();
  const query = useSportSettings();
  const groups = useMemo(
    () =>
      applySportHrZonesToGroups(query.data ?? [], {
        hrZones: preferences.hrZones,
        sportHrZones: preferences.sportHrZones,
      }),
    [query.data, preferences.hrZones, preferences.sportHrZones],
  );

  if (query.isPending) return <ZonesSkeleton />;

  if (query.isError) {
    return (
      <section
        aria-label="Training zones error"
        className="rounded-xl border border-outline bg-surface p-4 shadow-panel sm:p-6"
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

  if (groups.length === 0) {
    return (
      <section
        aria-label="No training zones"
        className="rounded-xl border border-outline bg-surface p-4 shadow-panel sm:p-6"
      >
        <EmptyPanel
          pose="search"
          icon={Gauge}
          title="No training zones found"
          body="Add heart-rate zones in Garmin Connect, or add zones in intervals.icu sport settings."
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
    <div className="space-y-4 sm:space-y-5">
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
