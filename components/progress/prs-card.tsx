import { ChevronRight, Trophy } from "lucide-react";
import { PrRow } from "@/components/progress/silent-prs-panel";
import { Button } from "@/components/ui/button";
import type { SilentPr } from "@/lib/progress/types";

/**
 * Personal records shown on the main Progress screen so PRs are visible
 * without opening the PRs tab.
 */
export function PrsCard({
  prs,
  onViewAll,
}: {
  prs: readonly SilentPr[];
  onViewAll: () => void;
}) {
  const latest = prs.slice(0, 3);
  const remaining = prs.length - latest.length;

  return (
    <section
      aria-labelledby="progress-prs-heading"
      className="overflow-hidden rounded-xl border border-outline bg-surface shadow-panel"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 px-4 pb-3 pt-4 sm:px-5 sm:pt-5">
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden="true"
            className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary-container text-on-primary-container"
          >
            <Trophy className="size-4" strokeWidth={1.9} />
          </span>
          <div className="min-w-0">
            <h2
              id="progress-prs-heading"
              className="text-sm font-semibold text-on-surface"
            >
              PRs
            </h2>
            <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-muted">
              Personal records detected from your training: power or pace at a
              low heart rate, fast 5K and 10K blocks, longest run and ride,
              biggest climb, biggest training week, swim pace, resting heart
              rate, and aerobic efficiency.
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={onViewAll}
          className="shrink-0"
        >
          View all{prs.length > 0 ? ` (${prs.length})` : ""}
          <ChevronRight aria-hidden="true" className="size-3.5" />
        </Button>
      </div>

      {latest.length === 0 ? (
        <p className="border-t border-outline px-4 py-4 text-sm leading-relaxed text-muted sm:px-5">
          No PRs yet. Complete a few runs, rides, and wellness days to start
          tracking personal records.
        </p>
      ) : (
        <>
          <ul className="divide-y divide-outline border-t border-outline px-4 sm:px-5">
            {latest.map((pr) => (
              <li key={pr.id}>
                <PrRow pr={pr} />
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline px-4 py-2.5 text-xs text-muted sm:px-5">
            <span>
              {prs.length} personal {prs.length === 1 ? "record" : "records"}{" "}
              saved on this device
            </span>
            {remaining > 0 ? (
              <button
                type="button"
                onClick={onViewAll}
                className="rounded-md font-medium text-secondary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                +{remaining} more
              </button>
            ) : null}
          </div>
        </>
      )}
    </section>
  );
}
