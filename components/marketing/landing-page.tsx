import Link from "next/link";
import { ArrowUpRight, ChevronDown, ShieldCheck } from "lucide-react";
import { ConnectForm } from "@/components/connect/connect-form";
import { WeekBoard } from "@/components/marketing/week-board";
import { Brand } from "@/components/ui/brand";

export function LandingPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-[1080px] items-center justify-between px-5 py-4 sm:px-8">
        <Brand href="/" size={32} />
        <Link
          href="/privacy"
          className="rounded-md px-2 py-1.5 text-sm font-medium text-muted transition-colors duration-150 hover:text-on-surface"
        >
          Privacy
        </Link>
      </header>

      <main
        id="main"
        className="mx-auto w-full max-w-[1080px] flex-1 px-5 pb-16 pt-4 sm:px-8 sm:pt-8 lg:pb-20"
      >
        <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.92fr)] lg:gap-14">
          <div>
            <p className="text-sm font-medium text-muted">
              Training dashboard for intervals.icu
            </p>
            <h1 className="mt-3 max-w-[15ch] text-balance text-[clamp(2.25rem,5.4vw,3.25rem)] font-semibold leading-[1.05] tracking-[-0.025em] text-on-surface">
              See your training week from intervals.icu.
            </h1>
            <p className="mt-4 max-w-lg text-base leading-relaxed text-muted">
              Your calendar, activities, fitness, and wellness in one phone-first
              view. Splitline reads your data through intervals.icu and keeps
              your API key on this device.
            </p>

            <section
              id="connect"
              aria-labelledby="connect-heading"
              className="mt-8 scroll-mt-6 rounded-2xl border border-outline bg-surface p-5 sm:p-6"
            >
              <h2
                id="connect-heading"
                className="text-lg font-semibold text-on-surface"
              >
                Connect intervals.icu
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-muted">
                Use your API key and athlete ID. It takes about 30 seconds.
              </p>

              <ConnectForm />

              <details className="group mt-5 rounded-[10px] border border-outline">
                <summary className="flex cursor-pointer items-center justify-between gap-3 rounded-[10px] px-3.5 py-2.5 text-sm font-medium text-on-surface transition-colors duration-150 hover:bg-surface-muted">
                  How to find your API key and athlete ID
                  <ChevronDown
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted transition-transform duration-150 group-open:rotate-180"
                    strokeWidth={1.75}
                  />
                </summary>
                <ol className="list-decimal space-y-2 px-3.5 pb-3.5 pl-8 text-sm leading-relaxed text-muted">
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

          <div className="space-y-4">
            <WeekBoard />

            <section
              aria-labelledby="garmin-heading"
              className="rounded-2xl border border-outline bg-surface p-5"
            >
              <h2
                id="garmin-heading"
                className="text-base font-semibold text-on-surface"
              >
                Using Garmin?
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">
                Link Garmin Connect inside intervals.icu first. Splitline reads
                your rides, runs, and wellness data through intervals.icu. It
                never connects to Garmin directly.
              </p>
              <a
                href="https://intervals.icu"
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex items-center gap-1 rounded-md text-sm font-medium text-on-surface underline decoration-outline-strong underline-offset-4 hover:decoration-primary"
              >
                Open intervals.icu
                <ArrowUpRight aria-hidden="true" className="size-4" strokeWidth={1.75} />
              </a>
            </section>

            <div className="flex items-start gap-2 px-1 text-sm leading-relaxed text-muted">
              <ShieldCheck
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0"
                strokeWidth={1.75}
              />
              <p>
                Your API key stays in an encrypted cookie on this device. It
                never reaches browser code or our servers.{" "}
                <Link
                  href="/privacy"
                  className="font-medium text-on-surface underline decoration-outline-strong underline-offset-4 hover:decoration-primary"
                >
                  Privacy note
                </Link>
              </p>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-outline">
        <div className="mx-auto w-full max-w-[1080px] px-5 py-6 text-xs leading-relaxed text-muted sm:px-8">
          <p>
            Splitline is an independent app. It is not affiliated with or
            endorsed by intervals.icu or Garmin.
          </p>
        </div>
      </footer>
    </div>
  );
}
