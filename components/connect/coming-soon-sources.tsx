import {
  Check,
  FileUp,
  Footprints,
  Gauge,
  Heart,
  Timer,
  Watch,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

type DataSource = {
  id: string;
  name: string;
  detail: string;
  icon: LucideIcon;
};

export const AVAILABLE_SOURCES: readonly DataSource[] = [
  {
    id: "garmin",
    name: "Garmin Connect",
    detail: "Sleep, HRV, steps, and recovery",
    icon: Watch,
  },
  {
    id: "strava",
    name: "Strava",
    detail: "Connect in Automation for renaming, descriptions, and gear",
    icon: Footprints,
  },
  {
    id: "activity-upload",
    name: "Upload activity",
    detail: "FIT, TCX, GPX, or ZIP, or a manual session",
    icon: FileUp,
  },
];

export const COMING_SOON_SOURCES: readonly DataSource[] = [
  {
    id: "coros",
    name: "COROS",
    detail: "Sync workouts and recovery",
    icon: Timer,
  },
  {
    id: "whoop",
    name: "WHOOP",
    detail: "Recovery, sleep, and strain",
    icon: Gauge,
  },
  {
    id: "apple-health",
    name: "Apple Health",
    detail: "Sleep, HRV, and workouts",
    icon: Heart,
  },
];

function SourceList({
  sources,
  listClassName,
  tone,
}: {
  sources: readonly DataSource[];
  listClassName?: string;
  tone: "available" | "soon";
}) {
  return (
    <ul
      role="list"
      className={cn(
        "mt-3 grid list-none gap-x-5 gap-y-3 sm:grid-cols-2",
        listClassName,
      )}
    >
      {sources.map((source) => {
        const Icon = tone === "available" ? Check : source.icon;
        return (
          <li key={source.id} className="flex min-w-0 items-start gap-2.5">
            <span
              aria-hidden="true"
              className={cn(
                "mt-px grid size-7 shrink-0 place-items-center rounded-md border",
                tone === "available"
                  ? "border-secondary/30 bg-secondary-container text-secondary"
                  : "border-outline bg-surface-muted text-muted",
              )}
            >
              <Icon className="size-3.5" strokeWidth={1.75} />
            </span>
            <span className="min-w-0">
              <span className="block text-[0.8125rem] font-medium leading-tight text-on-surface">
                {source.name}
              </span>
              <span className="mt-0.5 block text-xs leading-snug text-muted">
                {source.detail}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Data sources that work today. Used on the landing page and in Settings so
 * Garmin Connect, Strava automations, and activity upload are not hidden in
 * the "coming soon" list.
 */
export function AvailableSources({
  id,
  listClassName,
}: {
  id: string;
  listClassName?: string;
}) {
  const headingId = `${id}-heading`;
  return (
    <section aria-labelledby={headingId}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <h3 id={headingId} className="text-sm font-semibold text-on-surface">
          Available now
        </h3>
        <p className="text-xs text-muted">These work today.</p>
      </div>
      <SourceList
        sources={AVAILABLE_SOURCES}
        listClassName={listClassName}
        tone="available"
      />
    </section>
  );
}

/**
 * Informational list of planned data sources. Shared by the landing page so
 * every place shows the same remaining roadmap.
 */
export function ComingSoonSources({
  id,
  listClassName,
}: {
  id: string;
  listClassName?: string;
}) {
  const headingId = `${id}-heading`;

  return (
    <section aria-labelledby={headingId}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <h3 id={headingId} className="text-sm font-semibold text-on-surface">
          Coming soon
        </h3>
        <p className="text-xs text-muted">
          Automation for these sources is on the way.
        </p>
      </div>

      <SourceList
        sources={COMING_SOON_SOURCES}
        listClassName={listClassName}
        tone="soon"
      />
    </section>
  );
}
