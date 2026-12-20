import { ChevronRight, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DAILY_XP_LIMIT,
  MONTHLY_XP_LIMIT,
  RANK_TIERS,
  SILENT_PR_XP,
  WEEKLY_BONUS_THRESHOLD,
  WEEKLY_XP_LIMIT,
  XP_RULES,
} from "@/lib/progress/xp";

const PR_MIN_XP = Math.min(...Object.values(SILENT_PR_XP));
const PR_MAX_XP = Math.max(...Object.values(SILENT_PR_XP));
const WORKOUT_MAX_XP =
  XP_RULES.plannedWorkoutCompletedBase + XP_RULES.plannedWorkoutBonusMax;
const EASY_MAX_XP = XP_RULES.easyDayDisciplineBase + XP_RULES.easyDayBonusMax;

const XP_SOURCES: readonly {
  title: string;
  amount: string;
  detail: string;
}[] = [
  {
    title: "Completed planned workout",
    amount: `${XP_RULES.plannedWorkoutCompletedBase}–${WORKOUT_MAX_XP} XP`,
    detail: `${XP_RULES.plannedWorkoutCompletedBase} XP + 1 XP per ${XP_RULES.plannedWorkoutMinutesPerStep} min (max +${XP_RULES.plannedWorkoutBonusMax}). Up to 2 per day.`,
  },
  {
    title: "Easy day kept easy",
    amount: `${XP_RULES.easyDayDisciplineBase}–${EASY_MAX_XP} XP`,
    detail: `${XP_RULES.easyDayDisciplineBase} XP + 1 XP per ${XP_RULES.easyDayMinutesPerStep} min (max +${XP_RULES.easyDayBonusMax}). 10% or less above target zone.`,
  },
  {
    title: "Rest day honored",
    amount: `${XP_RULES.restDayHonored} XP`,
    detail: "On a planned rest day in a week that has planned sessions.",
  },
  {
    title: "Smart recovery swap",
    amount: `${XP_RULES.smartRecoverySwap} XP`,
    detail: "Swapped a session when readiness was low.",
  },
  {
    title: "Weekly bonus",
    amount: `${XP_RULES.weeklyComplianceBonusBase}–${XP_RULES.weeklyComplianceBonusMax} XP`,
    detail: `${XP_RULES.weeklyComplianceBonusBase} XP at ${WEEKLY_BONUS_THRESHOLD}%, +${XP_RULES.weeklyComplianceBonusPerPoint} XP per point above ${WEEKLY_BONUS_THRESHOLD}.`,
  },
  {
    title: "Silent PR",
    amount: `${PR_MIN_XP}–${PR_MAX_XP} XP`,
    detail: "Depends on the PR type: power, pace, distance, climb, load, swim, or recovery.",
  },
  {
    title: "Badge unlocked",
    amount: "75–200 XP",
    detail: "Set by each achievement Badge.",
  },
];

function LimitBox({
  label,
  value,
  caption,
}: {
  label: string;
  value: string;
  caption: string;
}) {
  return (
    <div className="rounded-lg border border-outline bg-surface px-3 py-2.5">
      <p className="text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-muted">
        {label}
      </p>
      <p className="tnum mt-0.5 text-sm font-semibold text-on-surface">{value}</p>
      <p className="mt-0.5 text-[0.7rem] leading-snug text-muted">{caption}</p>
    </div>
  );
}

/**
 * Plain-language explanation of every XP source, the activity and rank
 * scaling, and the daily, weekly, and monthly limits.
 */
export function XpRulesCard({
  onViewHistory,
}: {
  onViewHistory?: () => void;
}) {
  return (
    <section
      aria-labelledby="xp-rules-heading"
      className="overflow-hidden rounded-xl border border-outline bg-surface shadow-panel"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 px-4 pb-3 pt-4 sm:px-5 sm:pt-5">
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden="true"
            className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary-container text-on-primary-container"
          >
            <Sparkles className="size-4" strokeWidth={1.9} />
          </span>
          <div className="min-w-0">
            <h2
              id="xp-rules-heading"
              className="text-sm font-semibold text-on-surface"
            >
              How you earn XP
            </h2>
            <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-muted">
              Every award starts with a base amount. Longer sessions earn more,
              your rank multiplies the award, and daily, weekly, and monthly
              limits cap how much you can bank.
            </p>
          </div>
        </div>
        {onViewHistory ? (
          <Button
            variant="outline"
            size="sm"
            onClick={onViewHistory}
            className="shrink-0"
          >
            XP history
            <ChevronRight aria-hidden="true" className="size-3.5" />
          </Button>
        ) : null}
      </div>

      <dl className="grid gap-x-6 gap-y-3 border-t border-outline px-4 py-4 sm:grid-cols-2 sm:px-5 lg:grid-cols-3">
        {XP_SOURCES.map((source) => (
          <div key={source.title} className="min-w-0">
            <dt className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
              <span className="text-sm font-medium text-on-surface">
                {source.title}
              </span>
              <span className="tnum text-xs font-semibold text-secondary">
                {source.amount}
              </span>
            </dt>
            <dd className="mt-0.5 text-xs leading-relaxed text-muted">
              {source.detail}
            </dd>
          </div>
        ))}
      </dl>

      <div className="border-t border-outline bg-surface-muted/35 px-4 py-3.5 sm:px-5">
        <p className="text-xs font-semibold text-on-surface">Rank multiplier</p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">
          XP is multiplied by your rank at the moment you earn it. Higher ranks
          make every source worth more.
        </p>
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {RANK_TIERS.map((tier) => (
            <li
              key={tier.id}
              className="tnum inline-flex items-center gap-1 rounded-full border border-outline bg-surface px-2 py-0.5 text-[0.7rem] text-muted"
            >
              <span className="font-medium text-on-surface">{tier.name}</span>
              <span>×{tier.xpMultiplier.toFixed(1)}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="border-t border-outline px-4 py-3.5 sm:px-5">
        <p className="text-xs font-semibold text-on-surface">XP limits</p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">
          If an award is bigger than what is left under a limit, only the
          remaining XP is paid for that period.
        </p>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          <LimitBox
            label="Daily limit"
            value={`${DAILY_XP_LIMIT.toLocaleString("en-US")} XP`}
            caption="Resets every calendar day."
          />
          <LimitBox
            label="Weekly limit"
            value={`${WEEKLY_XP_LIMIT.toLocaleString("en-US")} XP`}
            caption="Resets each Monday."
          />
          <LimitBox
            label="Monthly limit"
            value={`${MONTHLY_XP_LIMIT.toLocaleString("en-US")} XP`}
            caption="Resets on the 1st of each month."
          />
        </div>
      </div>
    </section>
  );
}
