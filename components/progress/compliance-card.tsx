import { CalendarRange, ShieldCheck, Sparkles } from "lucide-react";
import { formatDayShort } from "@/lib/calendar-format";
import {
  COMPLIANCE_COMPONENT_LABELS,
  COMPLIANCE_WEIGHTS,
  type WeekAnalysis,
} from "@/lib/progress/compliance";
import type { ComplianceComponentKey } from "@/lib/progress/types";
import type { DateKey } from "@/lib/date-keys";
import { cn } from "@/lib/utils";

const COMPONENT_ORDER: readonly ComplianceComponentKey[] = [
  "sessionCompletion",
  "durationAdherence",
  "zoneDiscipline",
  "restDayCompliance",
];

const COMPONENT_HINTS: Record<ComplianceComponentKey, string> = {
  sessionCompletion:
    "Planned sessions done, plus smart swaps when readiness is low.",
  durationAdherence: "Within 15% of planned time scores full marks.",
  zoneDiscipline: "Easy days reward zone 2 and penalize going too hard.",
  restDayCompliance: "Days with no planned session, kept free of hard work.",
};

function clampScore(score: number): number {
  return Math.min(100, Math.max(0, score));
}

function ScoreRow({
  label,
  hint,
  weight,
  score,
  active,
  tone,
}: {
  label: string;
  hint: string;
  weight: number;
  score: number;
  active: boolean;
  tone: "primary" | "secondary" | "neutral";
}) {
  const width = active ? clampScore(score) : 0;
  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium text-on-surface">{label}</span>
        <span className="tnum text-sm font-semibold text-on-surface">
          {active ? Math.round(score) : "—"}
          <span className="ml-0.5 text-xs font-normal text-muted">/100</span>
        </span>
      </div>
      <div className="mt-1.5 flex items-center gap-2.5">
        <div
          aria-hidden="true"
          className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-muted"
        >
          <div
            className={cn(
              "h-full rounded-full transition-[width] duration-300",
              tone === "secondary"
                ? "bg-secondary"
                : tone === "primary"
                  ? "bg-primary"
                  : "bg-outline-strong",
            )}
            style={{ width: `${width}%` }}
          />
        </div>
        <span className="tnum w-9 shrink-0 text-right text-[0.7rem] text-muted">
          {Math.round(weight * 100)}%
        </span>
      </div>
      <p className="mt-1 text-xs leading-relaxed text-muted">{hint}</p>
    </li>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-lg bg-surface-muted/60 px-2.5 py-2">
      <dt className="truncate text-[0.68rem] font-medium text-muted">
        {label}
      </dt>
      <dd className="tnum mt-0.5 text-sm font-semibold text-on-surface">
        {value}
      </dd>
    </div>
  );
}

function ScoreHeader({
  breakdown,
}: {
  breakdown: WeekAnalysis["breakdown"];
}) {
  const hasScore = breakdown.mode !== "empty";
  const badge =
    breakdown.mode === "planned"
      ? { text: "Planned week", className: "bg-primary-container text-on-primary-container" }
      : breakdown.mode === "fallback"
        ? {
            text: "No planned sessions",
            className: "bg-secondary-container text-on-secondary-container",
          }
        : { text: "No data yet", className: "bg-surface-muted text-muted" };

  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted">
          Weekly compliance
        </p>
        <div className="mt-1 flex items-end gap-1.5">
          <span className="display-number text-[3.1rem] leading-[0.9] text-on-surface">
            {hasScore ? breakdown.overallScore : "—"}
          </span>
          {hasScore ? (
            <span className="display-title pb-1 text-lg text-muted">/ 100</span>
          ) : null}
        </div>
      </div>
      <span
        className={cn(
          "inline-flex items-center rounded-full px-2.5 py-1 text-[0.7rem] font-semibold",
          badge.className,
        )}
      >
        {badge.text}
      </span>
    </div>
  );
}

export function ComplianceCard({
  analysis,
  weekStart,
}: {
  analysis: WeekAnalysis | null;
  weekStart: DateKey;
}) {
  if (!analysis) {
    return (
      <section
        aria-labelledby="compliance-heading"
        className="flex flex-col rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6"
      >
        <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted">
          Weekly compliance
        </p>
        <h2
          id="compliance-heading"
          className="display-title mt-0.5 text-[1.3rem] text-on-surface"
        >
          No week data
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          This week is outside the loaded history. Pick a week inside the last
          24 weeks.
        </p>
        {weekStart ? (
          <p className="mt-4 text-xs text-muted">
            Week starts {formatDayShort(weekStart, true)}
          </p>
        ) : null}
      </section>
    );
  }

  const breakdown = analysis.breakdown;
  const isPlanned = breakdown.mode === "planned";
  const isFallback = breakdown.mode === "fallback";
  const inProgress =
    !analysis.isComplete &&
    analysis.today >= analysis.weekStart &&
    analysis.today <= analysis.weekEnd;
  const upcoming = analysis.today < analysis.weekStart;

  return (
    <section
      aria-labelledby="compliance-heading"
      className="flex flex-col rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6"
    >
      <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted">
        Weekly compliance
      </p>
      <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <h2
          id="compliance-heading"
          className="display-title text-[1.3rem] text-on-surface"
        >
          {formatDayShort(breakdown.weekStartIso, true)} –{" "}
          {formatDayShort(breakdown.weekEndIso, true)}
        </h2>
        <span className="inline-flex items-center gap-1 text-xs text-muted">
          <CalendarRange aria-hidden="true" className="size-3.5" />
          {inProgress
            ? `In progress · scored through ${
                analysis.evaluatedThrough
                  ? formatDayShort(analysis.evaluatedThrough)
                  : "today"
              }`
            : upcoming
              ? "Upcoming week"
              : "Completed week"}
        </span>
      </div>

      <div className="mt-4">
        <ScoreHeader breakdown={breakdown} />
      </div>

      <div className="mt-4 flex-1">
        {breakdown.mode === "empty" ? (
          <div className="rounded-xl border border-dashed border-outline bg-surface-muted/40 px-4 py-5">
            <p className="text-sm font-medium text-on-surface">
              {breakdown.hasPlannedSessions
                ? "Nothing due yet"
                : "No sessions or readings this week"}
            </p>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              {breakdown.summaryNote}
            </p>
          </div>
        ) : isPlanned ? (
          <div>
            <ul className="divide-y divide-outline border-t border-outline">
              {COMPONENT_ORDER.map((key) => (
                <ScoreRow
                  key={key}
                  label={COMPLIANCE_COMPONENT_LABELS[key]}
                  hint={COMPONENT_HINTS[key]}
                  weight={COMPLIANCE_WEIGHTS[key]}
                  score={
                    key === "sessionCompletion"
                      ? breakdown.sessionCompletion
                      : key === "durationAdherence"
                        ? breakdown.durationAdherence
                        : key === "zoneDiscipline"
                          ? breakdown.zoneDiscipline
                          : breakdown.restDayCompliance
                  }
                  active={breakdown.activeComponents.includes(key)}
                  tone={key === "restDayCompliance" ? "secondary" : "primary"}
                />
              ))}
            </ul>
            <p className="mt-3 text-[0.7rem] leading-relaxed text-muted">
              Weights rebalance across the parts that have data. Rest days,
              easy days, and low-readiness recovery swaps earn full credit.
            </p>
          </div>
        ) : isFallback ? (
          <div>
            <ul className="divide-y divide-outline border-t border-outline">
              <ScoreRow
                label="Active-day consistency"
                hint={`Active on ${breakdown.activeDays} of ${
                  breakdown.evaluatedDays
                } scored days. Five days a week fills the bar.`}
                weight={0.7}
                score={breakdown.consistencyScore ?? 0}
                active={breakdown.consistencyScore !== null}
                tone="primary"
              />
              <ScoreRow
                label="Recovery"
                hint="Sleep, HRV, and resting heart rate. Connect Garmin for the full score."
                weight={0.3}
                score={breakdown.recoveryScore ?? 0}
                active={breakdown.recoveryScore !== null}
                tone="secondary"
              />
            </ul>
            <p className="mt-3 text-[0.7rem] leading-relaxed text-muted">
              No planned sessions this week, so consistency and recovery fill
              in. This is never shown as 0% just because nothing was planned.
            </p>
          </div>
        ) : null}
      </div>

      <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-primary-container/60 px-3.5 py-3 text-on-primary-container">
        {isFallback ? (
          <ShieldCheck
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0"
            strokeWidth={1.8}
          />
        ) : (
          <Sparkles
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0"
            strokeWidth={1.8}
          />
        )}
        <p className="text-sm leading-relaxed">{breakdown.summaryNote}</p>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        <Stat
          label="Sessions done"
          value={`${breakdown.completedSessions} / ${breakdown.plannedSessions}`}
        />
        <Stat label="Smart swaps" value={String(breakdown.smartSwaps)} />
        <Stat
          label="Rest days kept"
          value={`${breakdown.restDaysHonored} / ${breakdown.restDaysPlanned}`}
        />
        <Stat label="Active days" value={String(breakdown.activeDays)} />
      </dl>
    </section>
  );
}
