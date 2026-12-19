import { Check, Circle, Compass, Flag, Plus, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateRange } from "@/lib/calendar-format";
import type { QuestEvaluation } from "@/lib/progress/quests";
import { cn } from "@/lib/utils";

const STATUS_STYLE: Record<
  QuestEvaluation["status"],
  { label: string; className: string }
> = {
  active: {
    label: "Active quest",
    className: "bg-primary-container text-on-primary-container",
  },
  completed: {
    label: "Quest completed",
    className: "bg-secondary-container text-on-secondary-container",
  },
  ended: {
    label: "Quest ended",
    className: "bg-surface-muted text-muted",
  },
};

export function QuestBanner({
  ready,
  evaluation,
  onStart,
  onChange,
  onClear,
}: {
  ready: boolean;
  evaluation: QuestEvaluation | null;
  onStart: () => void;
  onChange: () => void;
  onClear: () => void;
}) {
  if (!ready) {
    return (
      <section
        aria-busy="true"
        aria-label="Loading quest"
        className="rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6"
      >
        <Skeleton className="h-4 w-28" rounded="md" />
        <Skeleton className="mt-2.5 h-6 w-48" rounded="md" />
        <Skeleton className="mt-4 h-2 w-full" />
      </section>
    );
  }

  if (!evaluation) {
    return (
      <section
        aria-labelledby="quest-cta-heading"
        className="rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-container text-on-primary-container">
              <Compass aria-hidden="true" className="size-[18px]" strokeWidth={1.8} />
            </span>
            <div className="min-w-0">
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted">
                Training quest
              </p>
              <h2
                id="quest-cta-heading"
                className="display-title mt-0.5 text-[1.3rem] text-on-surface"
              >
                Start a Quest
              </h2>
              <p className="mt-1 max-w-xl text-sm leading-relaxed text-muted">
                Choose an 8-week base block, a 12-week build, or a race taper.
                Quests reward consistency, easy days, and recovery, never
                volume.
              </p>
            </div>
          </div>
          <Button onClick={onStart}>
            <Plus aria-hidden="true" className="size-4" strokeWidth={2} />
            Start a Quest
          </Button>
        </div>
      </section>
    );
  }

  const {
    quest,
    milestones,
    completedCount,
    totalCount,
    progress,
    nextMilestone,
    status,
    weeksElapsed,
    totalWeeks,
  } = evaluation;
  const style = STATUS_STYLE[status];
  const percent = Math.round(progress * 100);

  return (
    <section
      aria-labelledby="quest-heading"
      className="rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[0.68rem] font-semibold",
              style.className,
            )}
          >
            <Flag aria-hidden="true" className="size-3" strokeWidth={2} />
            {style.label}
          </span>
          <h2
            id="quest-heading"
            className="display-title mt-2 text-[1.3rem] text-on-surface"
          >
            {quest.name}
          </h2>
          <p className="mt-1 text-sm text-muted">
            {formatDateRange(quest.startDateIso, quest.endDateIso)} · Week{" "}
            {Math.max(1, weeksElapsed)} of {totalWeeks}
            {quest.raceName ? ` · Race: ${quest.raceName}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={onChange}>
            <RotateCcw aria-hidden="true" className="size-3.5" strokeWidth={1.8} />
            {status === "active" ? "Change quest" : "New quest"}
          </Button>
          {status === "active" ? (
            <Button variant="ghost" size="sm" onClick={onClear}>
              End quest
            </Button>
          ) : null}
        </div>
      </div>

      <div className="mt-4">
        <div className="flex items-baseline justify-between gap-3 text-xs">
          <span className="text-muted">
            {completedCount} of {totalCount} milestones
          </span>
          <span className="tnum font-semibold text-on-surface">{percent}%</span>
        </div>
        <div
          aria-hidden="true"
          className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-muted"
        >
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-300"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>

      {nextMilestone ? (
        <p className="mt-3 text-sm leading-relaxed text-muted">
          <span className="font-medium text-on-surface">Next: {nextMilestone.title}.</span>{" "}
          {nextMilestone.description}
        </p>
      ) : (
        <p className="mt-3 text-sm leading-relaxed text-muted">
          Every milestone is done. Strong, patient work.
        </p>
      )}
      {status === "ended" && nextMilestone ? (
        <p className="mt-1 text-xs text-muted">
          This quest ended on {formatDateRange(quest.endDateIso, quest.endDateIso)}.
          Start a new quest when you are ready.
        </p>
      ) : null}

      <ul className="mt-4 grid grid-cols-1 gap-2 border-t border-outline pt-4 sm:grid-cols-2 lg:grid-cols-3">
        {milestones.map((milestone) => (
          <li
            key={milestone.id}
            title={milestone.description}
            className={cn(
              "flex items-start gap-2 rounded-lg border px-2.5 py-2",
              milestone.completed
                ? "border-secondary/30 bg-secondary-container/40"
                : "border-outline bg-surface-muted/40",
            )}
          >
            {milestone.completed ? (
              <Check
                aria-hidden="true"
                className="mt-0.5 size-3.5 shrink-0 text-secondary"
                strokeWidth={2.4}
              />
            ) : (
              <Circle
                aria-hidden="true"
                className="mt-0.5 size-3.5 shrink-0 text-muted"
                strokeWidth={1.8}
              />
            )}
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-on-surface">
                {milestone.title}
              </p>
              <p className="tnum mt-0.5 text-[0.7rem] text-muted">
                {milestone.currentValue} / {milestone.targetValue}
                {milestone.completed ? " · Done" : ""}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
