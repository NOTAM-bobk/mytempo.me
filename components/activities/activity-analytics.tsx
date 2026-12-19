import { Gauge } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import {
  buildActivityHighlights,
  buildBestEfforts,
} from "@/lib/activity-analytics";
import type {
  ActivityDetail,
  ActivityStreams,
} from "@/lib/intervals/types";
import type { SportGroupId } from "@/lib/sports";
import type { UnitSystem } from "@/lib/units";

/**
 * Sport-aware analytics for one activity: summary-derived rates plus best
 * efforts from the streams. Each block hides when the activity has no data
 * for it, so strength sessions and GPS activities both get useful numbers.
 */
export function ActivityAnalytics({
  detail,
  streams,
  group,
  unitSystem,
  streamsLoading,
}: {
  detail: ActivityDetail;
  streams: ActivityStreams | null;
  group: SportGroupId;
  unitSystem: UnitSystem;
  streamsLoading: boolean;
}) {
  const highlights = buildActivityHighlights(detail, unitSystem);
  const efforts = buildBestEfforts(detail, streams, group, unitSystem);
  const showEfforts = streamsLoading || efforts.length > 0;

  if (highlights.length === 0 && !showEfforts) return null;

  return (
    <section
      aria-labelledby="activity-analytics-heading"
      className="rounded-xl border border-outline bg-surface p-4 shadow-panel sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-surface-container text-muted">
          <Gauge aria-hidden="true" className="size-4" />
        </span>
        <div className="min-w-0">
          <h2
            id="activity-analytics-heading"
            className="display-title text-[1.35rem] text-on-surface"
          >
            Analytics
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            Derived from this activity summary and streams, adapted to the
            sport.
          </p>
        </div>
      </div>

      {highlights.length > 0 ? (
        <dl className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {highlights.map((item) => (
            <div
              key={item.id}
              className="min-w-0 rounded-xl bg-surface-container/45 px-3.5 py-3"
            >
              <dt className="truncate text-[0.68rem] font-semibold text-muted">
                {item.label}
              </dt>
              <dd className="tnum mt-1 break-words text-[1.05rem] font-semibold leading-tight text-on-surface">
                {item.value}
              </dd>
              <dd className="mt-0.5 truncate text-[0.68rem] text-muted">
                {item.hint}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}

      {showEfforts ? (
        <div className="mt-5 border-t border-outline pt-5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h3 className="text-sm font-semibold text-on-surface">
              Best efforts
            </h3>
            <p className="text-[0.68rem] text-muted">
              From the recorded stream
            </p>
          </div>
          {streamsLoading ? (
            <div
              aria-busy="true"
              aria-label="Loading best efforts"
              className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4"
            >
              <span className="sr-only">Loading best efforts...</span>
              {Array.from({ length: 4 }, (_, index) => (
                <Skeleton key={index} className="h-20 w-full" rounded="xl" />
              ))}
            </div>
          ) : (
            <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {efforts.map((effort) => (
                <div
                  key={effort.id}
                  className="min-w-0 rounded-xl bg-surface-container/45 px-3.5 py-3"
                >
                  <dt className="truncate text-[0.68rem] font-semibold text-muted">
                    {effort.label}
                  </dt>
                  <dd className="tnum mt-1 text-[1.05rem] font-semibold leading-tight text-on-surface">
                    {effort.value}
                  </dd>
                  <dd className="tnum mt-0.5 truncate text-[0.68rem] text-muted">
                    {effort.hint}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      ) : null}
    </section>
  );
}
