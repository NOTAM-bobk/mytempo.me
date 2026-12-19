import {
  Activity,
  FileUp,
  Gauge,
  Heart,
  Timer,
  Watch,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

type ComingSoonSource = {
  id: string;
  name: string;
  detail: string;
  icon: LucideIcon;
};

export const COMING_SOON_SOURCES: readonly ComingSoonSource[] = [
  {
    id: "strava",
    name: "Strava",
    detail: "Auto-import rides and runs",
    icon: Activity,
  },
  {
    id: "garmin",
    name: "Garmin",
    detail: "Automatic Garmin Connect sync",
    icon: Watch,
  },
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
  {
    id: "upload-csv",
    name: "Upload CSV",
    detail: "Import activities from a file",
    icon: FileUp,
  },
];

/**
 * Informational list of planned data sources. Used on the landing page and in
 * Settings so both places show the same Automation roadmap.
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
        <h3
          id={headingId}
          className="text-sm font-semibold text-on-surface"
        >
          Coming soon
        </h3>
        <p className="text-xs text-muted">
          Automation for these sources is on the way.
        </p>
      </div>

      <ul
        role="list"
        className={cn(
          "mt-3 grid list-none gap-x-5 gap-y-3 sm:grid-cols-2",
          listClassName,
        )}
      >
        {COMING_SOON_SOURCES.map((source) => {
          const Icon = source.icon;
          return (
            <li key={source.id} className="flex min-w-0 items-start gap-2.5">
              <span
                aria-hidden="true"
                className="mt-px grid size-7 shrink-0 place-items-center rounded-md border border-outline bg-surface-muted text-muted"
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
    </section>
  );
}
