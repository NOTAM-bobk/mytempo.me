import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  ChartSpline,
  HeartPulse,
  ShieldCheck,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { ConnectForm } from "@/components/connect/connect-form";
import { WeekBoard } from "@/components/marketing/week-board";
import BlurText from "@/components/reactbits/blur-text";
import { Brand } from "@/components/ui/brand";

const FEATURES: {
  icon: LucideIcon;
  title: string;
  body: string;
}[] = [
  {
    icon: CalendarDays,
    title: "One calendar",
    body: "Plan sessions and see finished rides, runs, and swims beside them.",
  },
  {
    icon: ChartSpline,
    title: "Every session",
    body: "Open any activity for laps, zones, charts, and the route.",
  },
  {
    icon: HeartPulse,
    title: "Recovery in context",
    body: "Add Garmin to compare sleep, HRV, and daily load with your training.",
  },
];

export function LandingPage() {
  return (
    <div className="relative flex min-h-dvh flex-col">
      <header className="relative z-10 mx-auto flex w-full max-w-[1080px] items-center justify-between px-5 py-5 sm:px-8">
        <Brand href="/" size={30} />
        <Link
          href="/privacy"
          className="rounded-lg px-3 py-2 text-sm font-medium text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface"
        >
          Privacy
        </Link>
      </header>

      <main
        id="main"
        className="relative z-10 mx-auto w-full max-w-[1080px] flex-1 px-5 pb-16 pt-5 sm:px-8 sm:pt-9 lg:pb-20"
      >
        <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)] lg:gap-16">
          <div>
            <h1 className="display-hero max-w-[12ch] text-balance text-[clamp(2.5rem,6vw,4.05rem)] text-on-surface">
              <BlurText
                as="span"
                text="Train with the whole week in view."
                animateBy="words"
                direction="top"
                delay={55}
                stepDuration={0.32}
                className="inline-flex"
              />
            </h1>

            <p className="mt-5 max-w-[46ch] text-base leading-relaxed text-muted">
              Sync intervals.icu, Garmin Connect, or both. See your week,
              sessions, and recovery in one calm place.
            </p>

            <section
              id="connect"
              aria-labelledby="connect-heading"
              className="mt-8 scroll-mt-6 rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6"
            >
              <h2
                id="connect-heading"
                className="display-title text-[1.4rem] text-on-surface"
              >
                Connect your data
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-muted">
                Read-only access. Use one account, or both for recovery
                insights.
              </p>

              <ConnectForm />
            </section>

            <p className="mt-4 flex items-start gap-2 px-1 text-xs leading-relaxed text-muted">
              <ShieldCheck
                aria-hidden="true"
                className="mt-0.5 size-3.5 shrink-0"
                strokeWidth={1.75}
              />
              <span>
                Keys stay in an encrypted cookie on this device.{" "}
                <Link
                  href="/privacy"
                  className="font-medium text-on-surface underline decoration-outline-strong underline-offset-2 hover:decoration-primary"
                >
                  Privacy note
                </Link>
              </span>
            </p>
          </div>

          <div className="lg:pt-2">
            <WeekBoard />
          </div>
        </div>

        <section
          aria-labelledby="features-heading"
          className="mt-14 border-t border-outline pt-8 sm:mt-16 sm:pt-10"
        >
          <h2
            id="features-heading"
            className="display-title max-w-[18ch] text-balance text-[clamp(1.6rem,3vw,2.15rem)] text-on-surface"
          >
            Built for the whole week.
          </h2>
          <div className="mt-6 grid gap-6 sm:grid-cols-3 sm:gap-8">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <article key={feature.title}>
                  <div className="flex items-center gap-2 text-muted">
                    <Icon
                      aria-hidden="true"
                      className="size-4 shrink-0"
                      strokeWidth={1.75}
                    />
                    <h3 className="text-sm font-semibold text-on-surface">
                      {feature.title}
                    </h3>
                  </div>
                  <p className="mt-2 max-w-[32ch] text-sm leading-relaxed text-muted">
                    {feature.body}
                  </p>
                </article>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-outline">
        <div className="mx-auto flex w-full max-w-[1080px] flex-col gap-2 px-5 py-6 text-xs leading-relaxed text-muted sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p>
            Splitline is an independent app. Not affiliated with intervals.icu
            or Garmin.
          </p>
          <Link
            href="/privacy"
            className="inline-flex items-center gap-1.5 font-medium text-on-surface underline decoration-outline-strong underline-offset-4 hover:decoration-primary"
          >
            Privacy
            <ArrowRight
              aria-hidden="true"
              className="size-3.5"
              strokeWidth={1.8}
            />
          </Link>
        </div>
      </footer>
    </div>
  );
}
