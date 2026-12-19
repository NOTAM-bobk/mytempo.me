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

const TONE_DOT: Record<InsightTone, string> = {
  good: "bg-secondary",
  watch: "bg-primary",
  neutral: "bg-outline-strong",
};

const TONE_CHIP: Record<InsightTone, string> = {
  good: "bg-secondary-container text-on-secondary-container",
  watch: "bg-primary-container text-on-primary-container",
  neutral: "bg-surface-container text-muted",
};

function ToneMark({ tone }: { tone: InsightTone }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 -rotate-1 items-center gap-1.5 rounded-full border border-[color:var(--edge)] px-2 py-1 text-[0.6rem] font-bold uppercase leading-none tracking-[0.09em]",
        TONE_CHIP[tone],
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
        <div>
          <span
            aria-hidden="true"
            className="lane-tape mb-2 block h-1 w-9 rounded-full"
          />
          <h2
            id="adaptive-tips-heading"
            className="display-title text-[1.45rem] text-on-surface"
          >
            Adaptive tips
          </h2>
        </div>
        <p className="text-xs text-muted">
          Adjusted from your last 4 weeks of training and recovery.
        </p>
      </div>

      <ul className="stagger mt-4 grid gap-3 sm:grid-cols-2">
        {tips.map((tip) => (
          <li
            key={tip.id}
            className="flex min-w-0 flex-col rounded-xl border border-outline bg-surface-muted/45 p-4 transition-[transform,border-color,background-color] duration-200 ease-out hover:-translate-y-0.5 hover:border-outline-strong hover:bg-surface-muted/70"
          >
            <ToneMark tone={tip.tone} />
            <h3 className="mt-2 text-[0.95rem] font-semibold text-on-surface">
              {tip.title}
            </h3>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              {tip.body}
            </p>
            {tip.href ? (
              <Link
                href={tip.href}
                className="mt-3 inline-flex w-fit items-center gap-1 rounded-md text-xs font-semibold text-secondary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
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
        <span
          aria-hidden="true"
          className="lane-tape mb-2 block h-1 w-9 rounded-full"
        />
        <h2
          id="insights-heading"
          className="display-title text-[1.45rem] text-on-surface"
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
