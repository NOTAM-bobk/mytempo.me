import { Flame, Snowflake } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  formatDayNumber,
  formatDayShort,
  formatWeekdayShort,
} from "@/lib/calendar-format";
import { addDays, eachDayKey, type DateKey } from "@/lib/date-keys";
import {
  getActiveWeekFreezeUntil,
  getLastFrozenDay,
  WEEKLY_FREE_STREAK_FREEZES,
  type StreakState,
} from "@/lib/progress/streak";
import { cn } from "@/lib/utils";

type TrailStatus = "active" | "frozen" | "open" | "rest";

const STATUS_LABEL: Record<TrailStatus, string> = {
  active: "activity logged",
  frozen: "covered by a freeze",
  open: "today, no activity yet",
  rest: "no activity",
};

function TrailDay({
  day,
  status,
}: {
  day: DateKey;
  status: TrailStatus;
}) {
  return (
    <li
      aria-label={`${formatDayShort(day)}: ${STATUS_LABEL[status]}`}
      className="flex min-w-0 flex-col items-center gap-1"
    >
      <span
        aria-hidden="true"
        className="text-[0.6rem] font-semibold uppercase leading-none tracking-[0.08em] text-muted"
      >
        {formatWeekdayShort(day).slice(0, 1)}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          "grid size-5 place-items-center rounded-full border sm:size-6",
          status === "active"
            ? "border-transparent bg-streak text-on-primary"
            : status === "frozen"
              ? "border-[color-mix(in_oklab,var(--freeze)_45%,transparent)] bg-freeze-soft text-freeze"
              : status === "open"
                ? "border-dashed border-streak/55 bg-surface text-streak"
                : "border-outline bg-surface-muted/60 text-muted",
        )}
      >
        {status === "active" ? (
          <Flame className="size-2.5 fill-current sm:size-3" strokeWidth={2.2} />
        ) : status === "frozen" ? (
          <Snowflake className="size-2.5 sm:size-3" strokeWidth={2.2} />
        ) : status === "open" ? (
          <span className="size-1.5 rounded-full border border-current" />
        ) : (
          <span className="size-1 rounded-full bg-current opacity-50" />
        )}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          "tnum text-[0.65rem] leading-none",
          status === "active" || status === "frozen"
            ? "font-semibold text-on-surface"
            : "text-muted",
        )}
      >
        {formatDayNumber(day)}
      </span>
    </li>
  );
}

/**
 * Activity streak card for Progress. Shows the current run, the last 14 days
 * with active and frozen markers, and the auto-use freeze inventory.
 */
export function ActivityStreakCard({
  streak,
  today,
  activeDays,
  onOpenShop,
}: {
  streak: StreakState;
  today: DateKey;
  activeDays: ReadonlySet<DateKey>;
  onOpenShop: () => void;
}) {
  const days = eachDayKey(addDays(today, -13), today);
  const frozen = new Set(streak.frozenDays);
  const hasStreak = streak.current > 0;
  const activeToday = streak.lastActiveDay === today;
  const weekFreezeUntil = getActiveWeekFreezeUntil(streak, today);
  const lastFrozen = getLastFrozenDay(streak);

  return (
    <section
      aria-labelledby="activity-streak-heading"
      className="overflow-hidden rounded-xl border border-outline bg-surface shadow-panel"
    >
      <div className="grid gap-5 p-4 sm:p-5 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] lg:items-stretch lg:gap-6">
        <div className="flex flex-col justify-between gap-5 rounded-xl bg-streak-soft/70 p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-streak">
                Activity streak
              </p>
              <h2
                id="activity-streak-heading"
                className="display-title mt-2 text-[1.35rem] text-on-surface"
              >
                {hasStreak ? (
                  <>
                    <span className="display-number text-[3.2rem] leading-[0.82] text-streak">
                      {streak.current}
                    </span>{" "}
                    <span>
                      {streak.current === 1 ? "day" : "days"} in a row
                    </span>
                  </>
                ) : (
                  "Start a new streak"
                )}
              </h2>
            </div>
            <span
              aria-hidden="true"
              className="grid size-11 shrink-0 place-items-center rounded-xl bg-surface text-streak shadow-panel"
            >
              <Flame
                className={cn("size-6", hasStreak && "fill-current")}
                strokeWidth={1.8}
              />
            </span>
          </div>

          <div>
            <p className="max-w-sm text-sm leading-relaxed text-on-surface/80">
              {!hasStreak
                ? "Log any activity to start a streak. Freezes cover missed days automatically once a streak is going."
                : activeToday
                  ? "Today's activity is in. Keep the run going at your own pace."
                  : "Today is still open. Log any activity to add a day to your streak."}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="tnum inline-flex items-center rounded-full bg-surface/75 px-2.5 py-1 font-semibold text-on-surface">
                Best: {streak.longest} {streak.longest === 1 ? "day" : "days"}
              </span>
              <span className="inline-flex items-center rounded-full bg-surface/75 px-2.5 py-1 font-medium text-muted">
                {WEEKLY_FREE_STREAK_FREEZES} free freezes every Monday
              </span>
            </div>
          </div>
        </div>

        <div className="flex min-w-0 flex-col justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h3 className="text-sm font-semibold text-on-surface">
                Last 14 days
              </h3>
              <div
                aria-hidden="true"
                className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.68rem] font-medium text-muted"
              >
                <span className="inline-flex items-center gap-1.5">
                  <span className="grid size-4 place-items-center rounded-full bg-streak text-on-primary">
                    <Flame className="size-2.5 fill-current" strokeWidth={2.4} />
                  </span>
                  Active
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="grid size-4 place-items-center rounded-full bg-freeze-soft text-freeze">
                    <Snowflake className="size-2.5" strokeWidth={2.4} />
                  </span>
                  Frozen
                </span>
              </div>
            </div>
            <div className="mt-3 max-lg:overflow-x-auto max-lg:pb-1 lg:overflow-visible">
              <ol
                aria-label="Last 14 days of activity"
                className="grid min-w-[19.25rem] grid-cols-[repeat(14,minmax(0,1fr))] gap-0.5 sm:min-w-[21.5rem] sm:gap-1"
              >
                {days.map((day) => {
                  const status: TrailStatus = activeDays.has(day)
                    ? "active"
                    : frozen.has(day)
                      ? "frozen"
                      : day === today
                        ? "open"
                        : "rest";
                  return <TrailDay key={day} day={day} status={status} />;
                })}
              </ol>
            </div>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <div className="rounded-xl border border-outline bg-surface-muted/35 p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface text-freeze ring-1 ring-outline"
                  >
                    <Snowflake className="size-4" strokeWidth={2} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-on-surface">
                      Streak Freeze
                    </p>
                    <p className="text-[0.65rem] font-medium text-muted">
                      1 missed day
                    </p>
                  </div>
                </div>
                <span className="tnum shrink-0 rounded-full bg-surface px-2 py-0.5 text-sm font-semibold text-on-surface ring-1 ring-outline">
                  {streak.dayFreezes}
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                Auto-used one per missed day, before any Week Freeze.
              </p>
            </div>

            <div
              className={cn(
                "rounded-xl border p-3",
                weekFreezeUntil
                  ? "border-[color-mix(in_oklab,var(--freeze)_50%,transparent)] bg-freeze-soft/80"
                  : "border-[color-mix(in_oklab,var(--freeze)_28%,var(--outline))] bg-freeze-soft/35",
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="grid size-8 shrink-0 place-items-center rounded-lg bg-freeze text-surface"
                  >
                    <Snowflake className="size-4" strokeWidth={2.2} />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <p className="text-xs font-semibold text-on-surface">
                        Week Freeze
                      </p>
                      <span className="rounded-full bg-freeze px-1.5 py-0.5 text-[0.58rem] font-bold uppercase leading-none tracking-[0.08em] text-surface">
                        7-day cover
                      </span>
                    </div>
                    <p className="mt-0.5 text-[0.65rem] font-medium text-freeze">
                      Premium protection
                    </p>
                  </div>
                </div>
                <span className="tnum shrink-0 rounded-full bg-surface px-2 py-0.5 text-sm font-semibold text-on-surface ring-1 ring-outline">
                  {streak.weekFreezes}
                </span>
              </div>
              <div
                aria-hidden="true"
                className="mt-2 flex items-center gap-1"
              >
                {Array.from({ length: 7 }, (_, index) => (
                  <span
                    key={index}
                    className={cn(
                      "h-1.5 flex-1 rounded-full",
                      weekFreezeUntil || streak.weekFreezes > 0
                        ? "bg-freeze"
                        : "bg-freeze/25",
                    )}
                  />
                ))}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                {weekFreezeUntil
                  ? `Active now, covering missed days through ${formatDayShort(weekFreezeUntil)}.`
                  : "Covers 7 missed days in a row. Starts automatically after Streak Freezes run out."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline pt-3">
            <p className="text-xs text-muted">
              {lastFrozen
                ? `Last freeze used on ${formatDayShort(lastFrozen)}.`
                : "No freezes used yet. Missed days are covered after they end."}
            </p>
            <Button variant="outline" size="sm" onClick={onOpenShop}>
              <Snowflake aria-hidden="true" className="size-3.5" />
              Buy freezes in Shop
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
