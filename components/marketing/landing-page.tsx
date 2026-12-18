import Link from "next/link";
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  HeartPulse,
  Link2,
  ShieldCheck,
} from "lucide-react";
import { ConnectForm } from "@/components/connect/connect-form";
import { WeekBoard } from "@/components/marketing/week-board";
import { Brand } from "@/components/ui/brand";

const highlights = [
  "Calendar first",
  "Deep activity detail",
  "Encrypted session",
];

export function LandingPage({ serverReady }: { serverReady: boolean }) {
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden">
      <div
        aria-hidden="true"
        className="lane-lines pointer-events-none absolute inset-x-0 top-0 h-[520px] opacity-60 [mask-image:linear-gradient(to_bottom,black,transparent)]"
      />

      <header className="relative mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-5 sm:px-6 lg:px-8">
        <Brand href="/" size={36} />
        <Link
          href="/privacy"
          className="rounded-full px-3 py-2 text-sm font-medium text-muted transition-colors hover:bg-surface-container hover:text-on-surface"
        >
          Privacy
        </Link>
      </header>

      <main
        id="main"
        className="relative mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-4 sm:px-6 sm:pt-8 lg:px-8 lg:pb-20"
      >
        <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1.04fr)_minmax(0,0.96fr)] lg:gap-12 xl:gap-16">
          <div className="reveal">
            <p className="text-sm font-semibold text-secondary">
              Training dashboard for intervals.icu
            </p>
            <h1 className="display-hero mt-4 max-w-[13ch] text-balance text-[clamp(2.7rem,9vw,4.5rem)] text-on-surface">
              Your training week, at a glance.
            </h1>
            <p className="mt-5 max-w-xl text-[1.02rem] leading-relaxed text-muted sm:text-lg">
              Splitline gives your intervals.icu data a faster, phone-first
              home. See your calendar, dig into every activity, and follow
              fitness and wellness without juggling screens.
            </p>

            <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted">
              {highlights.map((item) => (
                <li key={item} className="inline-flex items-center gap-1.5">
                  <Check
                    aria-hidden="true"
                    className="size-4 text-secondary"
                    strokeWidth={2.4}
                  />
                  {item}
                </li>
              ))}
            </ul>

            <section
              id="connect"
              aria-labelledby="connect-heading"
              className="mt-8 scroll-mt-6 rounded-[2rem] border border-outline bg-surface p-5 shadow-lift sm:mt-10 sm:p-7"
            >
              <div className="flex items-start gap-3.5">
                <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary-container text-on-primary-container">
                  <Link2 aria-hidden="true" className="size-5" />
                </div>
                <div>
                  <h2
                    id="connect-heading"
                    className="display-title text-[1.65rem] text-on-surface"
                  >
                    Connect intervals.icu
                  </h2>
                  <p className="mt-1 text-sm leading-relaxed text-muted">
                    Use your API key and athlete ID. It takes about 30 seconds.
                  </p>
                </div>
              </div>

              <ConnectForm serverReady={serverReady} />

              <details className="group mt-5 rounded-2xl border border-outline bg-surface-container/60">
                <summary className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl px-4 py-3 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container">
                  How to find your API key and athlete ID
                  <ChevronDown
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted transition-transform duration-200 group-open:rotate-180"
                  />
                </summary>
                <ol className="list-decimal space-y-2.5 px-4 pb-4 pl-8 text-sm leading-relaxed text-muted">
                  <li>
                    Sign in at{" "}
                    <a
                      href="https://intervals.icu"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-on-surface underline decoration-outline-strong underline-offset-4 hover:decoration-primary"
                    >
                      intervals.icu
                    </a>{" "}
                    and open Settings.
                  </li>
                  <li>
                    Open Developer Settings. Copy the API key shown there.
                  </li>
                  <li>
                    Copy your athlete ID. It starts with{" "}
                    <span className="font-medium text-on-surface">i</span> and
                    ends with numbers, like i12345.
                  </li>
                  <li>
                    Paste both values above. Splitline checks them with
                    intervals.icu before it creates your session.
                  </li>
                </ol>
              </details>
            </section>
          </div>

          <div className="reveal-late space-y-5 lg:sticky lg:top-8">
            <WeekBoard />

            <section
              aria-labelledby="garmin-heading"
              className="rounded-[1.75rem] border border-outline bg-surface p-5 sm:p-6"
            >
              <div className="flex gap-3.5">
                <div className="grid size-10 shrink-0 place-items-center rounded-2xl bg-secondary-container text-on-secondary-container">
                  <HeartPulse aria-hidden="true" className="size-5" />
                </div>
                <div>
                  <h2
                    id="garmin-heading"
                    className="font-semibold text-on-surface"
                  >
                    Using Garmin?
                  </h2>
                  <p className="mt-1 text-sm leading-relaxed text-muted">
                    Link Garmin Connect inside intervals.icu first. Splitline
                    reads your rides, runs, and wellness data through
                    intervals.icu. It never connects to Garmin directly.
                  </p>
                  <a
                    href="https://intervals.icu"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg text-sm font-semibold text-secondary hover:underline"
                  >
                    Open intervals.icu
                    <ArrowUpRight aria-hidden="true" className="size-4" />
                  </a>
                </div>
              </div>
            </section>

            <div className="flex items-start gap-2.5 px-1 text-sm leading-relaxed text-muted">
              <ShieldCheck
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-secondary"
              />
              <p>
                Your key lives in an encrypted cookie on this device. It never
                reaches browser code and is never saved on our servers.{" "}
                <Link
                  href="/privacy"
                  className="font-medium text-on-surface underline decoration-outline-strong underline-offset-4 hover:decoration-primary"
                >
                  Read the privacy note
                </Link>
              </p>
            </div>
          </div>
        </div>
      </main>

      <footer className="relative border-t border-outline">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-6 text-xs leading-relaxed text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>
            Splitline is an independent app. It is not affiliated with or
            endorsed by intervals.icu or Garmin.
          </p>
          <p>Built for runners, riders, and anyone with a plan.</p>
        </div>
      </footer>
    </div>
  );
}
