import Link from "next/link";
import { ComingSoonSources } from "@/components/connect/coming-soon-sources";
import { ConnectForm } from "@/components/connect/connect-form";
import { WeekBoard } from "@/components/marketing/week-board";
import { Brand } from "@/components/ui/brand";

const FEATURES = [
  {
    title: "One calendar",
    body: "Plan sessions in intervals.icu and see the finished rides, runs, and swims beside them.",
  },
  {
    title: "Every session",
    body: "Open any activity for laps, zones, charts, and the route.",
  },
  {
    title: "Recovery in context",
    body: "Add Garmin to compare sleep, HRV, and daily load with your training week.",
  },
];

export function LandingPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-[1160px] items-center justify-between px-5 py-4 sm:px-8 sm:py-5">
        <Brand href="/" size={28} />
        <Link
          href="/privacy"
          className="rounded-lg px-2.5 py-1.5 text-[0.8125rem] font-medium text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface"
        >
          Privacy
        </Link>
      </header>

      <main
        id="main"
        className="mx-auto w-full max-w-[1160px] flex-1 px-5 pb-16 pt-3 sm:px-8 sm:pt-6 lg:pb-20"
      >
        <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,0.86fr)_minmax(0,1.14fr)] lg:gap-14">
          <div className="lg:pt-3">
            <span
              aria-hidden="true"
              className="lane-tape mb-4 block h-1.5 w-16 rounded-full"
            />
            <h1 className="display-hero max-w-[11ch] text-balance text-[clamp(2.6rem,5.6vw,4.25rem)] text-on-surface">
              Train with the whole week in view.
            </h1>

            <p className="mt-5 max-w-[40ch] text-[0.98rem] leading-relaxed text-muted">
              Plan sessions in intervals.icu and read Garmin recovery beside
              them. One calendar for the week, every finished session, and the
              training load behind it.
            </p>

            <section
              id="connect"
              aria-labelledby="connect-heading"
              className="sticker mt-7 max-w-[30rem] scroll-mt-6 rounded-2xl bg-surface p-5 sm:p-6"
            >
              <h2
                id="connect-heading"
                className="text-[0.95rem] font-semibold text-on-surface"
              >
                Connect an account
              </h2>
              <p className="mt-1 text-[0.8125rem] leading-relaxed text-muted">
                Read-only access. Use one account, or both for recovery
                context.
              </p>

              <ConnectForm />

              <div className="mt-5 border-t border-outline pt-4">
                <ComingSoonSources id="start-coming-soon" />
              </div>
            </section>

            <p className="mt-3.5 max-w-[34rem] px-0.5 text-xs leading-relaxed text-muted">
              Keys stay in an encrypted cookie on this device.{" "}
              <Link
                href="/privacy"
                className="font-medium text-on-surface underline decoration-outline-strong underline-offset-2 transition-colors hover:decoration-primary"
              >
                Privacy note
              </Link>
            </p>
          </div>

          <div className="min-w-0">
            <WeekBoard />
          </div>
        </div>

        <section
          aria-labelledby="features-heading"
          className="mt-14 border-t border-outline pt-8 sm:mt-16"
        >
          <span
            aria-hidden="true"
            className="lane-tape mb-3 block h-1.5 w-12 rounded-full"
          />
          <h2
            id="features-heading"
            className="display-title text-[clamp(1.45rem,2.6vw,1.85rem)] text-on-surface"
          >
            Built for the whole week.
          </h2>
          <div className="mt-6 grid gap-x-10 gap-y-6 sm:grid-cols-3">
            {FEATURES.map((feature) => (
              <article key={feature.title}>
                <h3 className="text-[0.875rem] font-semibold text-on-surface">
                  {feature.title}
                </h3>
                <p className="mt-1.5 max-w-[32ch] text-[0.85rem] leading-relaxed text-muted">
                  {feature.body}
                </p>
              </article>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-outline">
        <div className="mx-auto w-full max-w-[1160px] px-5 py-5 text-xs leading-relaxed text-muted sm:px-8">
          Splitline is an independent app. Not affiliated with intervals.icu or
          Garmin.
        </div>
      </footer>
    </div>
  );
}
