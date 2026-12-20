import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type {
  AdaptiveTip,
  FitnessInsight,
  InsightTone,
} from "@/lib/insights";
import { cn } from "@/lib/utils";

const TONE_LABEL: Record<InsightTone, string> = {
  good: "On track",
  watch: "Watch",
  neutral: "Note",
};

const TONE_BADGE: Record<InsightTone, string> = {
  good: "bg-[color-mix(in_oklab,var(--secondary)_15%,transparent)] text-secondary",
  watch: "bg-[color-mix(in_oklab,var(--primary)_15%,transparent)] text-primary",
  neutral:
    "bg-[color-mix(in_oklab,var(--sport-swim)_15%,transparent)] text-[color:var(--sport-swim)]",
};

const TONE_DOT: Record<InsightTone, string> = {
  good: "bg-secondary",
  watch: "bg-primary",
  neutral: "bg-[color:var(--sport-swim)]",
};

function ToneMark({ tone }: { tone: InsightTone }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[0.7rem] font-semibold leading-none",
        TONE_BADGE[tone],
      )}
    >
      <span
        aria-hidden="true"
        className={cn("size-1.5 rounded-full", TONE_DOT[tone])}
      />
      {TONE_LABEL[tone]}
    </span>
  );
}

/** Short coaching tips that adapt to the athlete's recent load and recovery. */
export function AdaptiveTips({ tips }: { tips: readonly AdaptiveTip[] }) {
  if (tips.length === 0) return null;

  return (
    <section
      aria-labelledby="adaptive-tips-heading"
      className="rounded-xl border border-outline bg-surface p-4 shadow-panel sm:p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2
          id="adaptive-tips-heading"
          className="display-title text-[1.2rem] text-on-surface"
        >
          Adaptive tips
        </h2>
        <p className="text-xs text-muted">
          From your last 4 weeks of training and recovery.
        </p>
      </div>

      <ul className="stagger mt-3 flex flex-col gap-2">
        {tips.map((tip) => (
          <li
            key={tip.id}
            className="flex min-w-0 flex-col gap-2 rounded-lg border border-outline bg-surface-muted/60 px-4 py-3 sm:flex-row sm:items-start sm:gap-4"
          >
            <div className="shrink-0 sm:w-[5.5rem] sm:pt-0.5">
              <ToneMark tone={tip.tone} />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-[0.92rem] font-semibold leading-snug text-on-surface">
                {tip.title}
              </h3>
              <p className="mt-0.5 max-w-[72ch] text-sm leading-relaxed text-muted">
                {tip.body}
              </p>
            </div>
            {tip.href ? (
              <Link
                href={tip.href}
                className="inline-flex w-fit shrink-0 items-center gap-1 rounded-md text-xs font-semibold text-secondary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:pt-0.5"
              >
                {tip.linkLabel ?? "Open"}
                <ArrowRight aria-hidden="true" className="size-3.5" />
              </Link>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Factual readings from recent training and recovery against the athlete's baseline. */
export function FitnessInsights({
  insights,
}: {
  insights: readonly FitnessInsight[];
}) {
  if (insights.length === 0) return null;

  return (
    <section aria-labelledby="insights-heading" className="space-y-3">
      <div>
        <h2
          id="insights-heading"
          className="display-title text-[1.35rem] text-on-surface"
        >
          Training insights
        </h2>
        <p className="mt-0.5 text-xs text-muted">
          Recent training and recovery compared with your own baseline.
        </p>
      </div>

      <ul className="stagger grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {insights.map((insight) => (
          <li
            key={insight.id}
            className="min-w-0 rounded-xl border border-outline bg-surface p-4 shadow-panel transition-[transform,border-color] duration-200 ease-out hover:-translate-y-0.5 hover:border-outline-strong"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-medium text-muted">
                {insight.label}
              </p>
              <ToneMark tone={insight.tone} />
            </div>
            <p className="display-number mt-2 break-words text-[1.35rem] leading-none text-on-surface">
              {insight.value}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-muted">
              {insight.detail}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
