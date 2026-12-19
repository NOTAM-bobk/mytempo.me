import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  ChartSpline,
  Check,
  ChevronDown,
  HeartPulse,
  PlugZap,
  ShieldCheck,
  Watch,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { ConnectForm } from "@/components/connect/connect-form";
import { WeekBoard } from "@/components/marketing/week-board";
import BlurText from "@/components/reactbits/blur-text";
import DotGrid from "@/components/reactbits/dot-grid";
import GlareHover from "@/components/reactbits/glare-hover";
import SpotlightCard from "@/components/reactbits/spotlight-card";
import { AudiencePill } from "@/components/marketing/audience-pill";
import { Brand } from "@/components/ui/brand";

const REASSURANCE = [
  "Read-only access",
  "No new account",
  "Key stays on this device",
];

const FEATURES: {
  icon: LucideIcon;
  tile: string;
  title: string;
  body: string;
}[] = [
  {
    icon: CalendarDays,
    tile: "bg-primary-container text-on-primary-container",
    title: "Plan and log in one calendar",
    body: "See planned sessions and finished activities side by side, with weekly totals that update as you go.",
  },
  {
    icon: ChartSpline,
    tile: "bg-secondary-container text-on-secondary-container",
    title: "Read every session clearly",
    body: "Open any activity for laps, zones, charts, and the route. The details stay readable on a phone.",
  },
  {
    icon: HeartPulse,
    tile: "bg-tertiary-container text-on-tertiary-container",
    title: "Know when to push or rest",
    body: "Follow fitness, fatigue, and form alongside your wellness trends so you can plan the next week.",
  },
];

export function LandingPage() {
  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-x-clip">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[720px] overflow-hidden [mask-image:linear-gradient(to_bottom,black_15%,transparent)]"
      >
        <DotGrid
          className="opacity-80"
          dotSize={4}
          gap={24}
          baseColor="#78918f"
          activeColor="#2bb8a6"
          proximity={170}
          strength={0.9}
          opacity={0.5}
          fade={0.45}
          clickShock
        />
      </div>

      <header className="relative z-10 mx-auto flex w-full max-w-[1120px] items-center justify-between px-5 py-5 sm:px-8">
        <Brand href="/" size={32} />
        <Link
          href="/privacy"
          className="rounded-lg px-3 py-2 text-sm font-medium text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface"
        >
          Privacy
        </Link>
      </header>

      <main
        id="main"
        className="relative z-10 mx-auto w-full max-w-[1120px] flex-1 px-5 pb-16 pt-5 sm:px-8 sm:pt-9 lg:pb-20"
      >
        <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-14">
          <div className="reveal">
            <p className="inline-flex items-center gap-2 rounded-full border border-outline bg-surface/75 px-3 py-1.5 text-xs font-medium text-muted shadow-panel backdrop-blur">
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full bg-secondary"
              />
              Training dashboard for intervals.icu
            </p>

            <h1 className="display-hero mt-5 max-w-[13ch] text-balance text-[clamp(2.4rem,6vw,4.05rem)] text-on-surface">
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

            <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-2 text-base text-muted sm:text-lg">
              <span>Made for</span>
              <AudiencePill />
              <span>who want the full picture.</span>
            </div>

            <p className="mt-4 max-w-[52ch] text-base leading-relaxed text-muted">
              Splitline brings your intervals.icu calendar, activities, fitness,
              and wellness into one calm, phone-first dashboard. No new
              account, and your API key stays on this device.
            </p>

            <section
              id="connect"
              aria-labelledby="connect-heading"
              className="mt-7 scroll-mt-6"
            >
              <SpotlightCard
                spotlightColor="var(--primary)"
                intensity={0.09}
                borderGlow={0.4}
                spotlightSize={340}
                className="rounded-3xl border border-outline bg-surface p-5 shadow-lift sm:p-7"
              >
                <div className="flex items-start gap-3.5">
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary-container text-on-primary-container">
                    <PlugZap
                      aria-hidden="true"
                      className="size-5"
                      strokeWidth={1.8}
                    />
                  </span>
                  <div className="min-w-0">
                    <h2
                      id="connect-heading"
                      className="display-title text-[1.45rem] text-on-surface"
                    >
                      Connect intervals.icu
                    </h2>
                    <p className="mt-1 text-sm leading-relaxed text-muted">
                      Use your API key and athlete ID. It takes about 30
                      seconds.
                    </p>
                  </div>
                </div>

                <ConnectForm />

                <details className="group mt-5 rounded-xl border border-outline">
                  <summary className="flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3.5 py-3 text-sm font-medium text-on-surface transition-colors duration-150 hover:bg-surface-muted">
                    How to find your API key and athlete ID
                    <ChevronDown
                      aria-hidden="true"
                      className="size-4 shrink-0 text-muted transition-transform duration-200 group-open:rotate-180"
                      strokeWidth={1.75}
                    />
                  </summary>
                  <ol className="list-decimal space-y-2 px-3.5 pb-4 pl-8 text-sm leading-relaxed text-muted">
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
                      <span className="font-medium text-on-surface">i</span>{" "}
                      and ends with numbers, like i12345.
                    </li>
                    <li>
                      Paste both values above. Splitline checks them with
                      intervals.icu before it creates your session.
                    </li>
                  </ol>
                </details>
              </SpotlightCard>

              <ul className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 px-1 text-xs font-medium text-muted">
                {REASSURANCE.map((item) => (
                  <li key={item} className="inline-flex items-center gap-1.5">
                    <Check
                      aria-hidden="true"
                      className="size-3.5 shrink-0 text-secondary"
                      strokeWidth={2.2}
                    />
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <div className="reveal-2 space-y-4">
            <GlareHover
              width="100%"
              height="auto"
              borderRadius="24px"
              borderColor="transparent"
              background="transparent"
              glareColor="#ffffff"
              glareOpacity={0.22}
              glareAngle={-28}
              glareSize={38}
              transitionDuration={700}
              className="w-full"
            >
              <WeekBoard />
            </GlareHover>

            <section
              aria-labelledby="garmin-heading"
              className="rounded-3xl border border-outline bg-surface p-5 shadow-panel sm:p-6"
            >
              <div className="flex items-start gap-3.5">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-muted text-muted">
                  <Watch
                    aria-hidden="true"
                    className="size-[18px]"
                    strokeWidth={1.8}
                  />
                </span>
                <div className="min-w-0">
                  <h2
                    id="garmin-heading"
                    className="text-base font-semibold text-on-surface"
                  >
                    Using Garmin?
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">
                    Link Garmin Connect inside intervals.icu first. Splitline
                    reads your rides, runs, and wellness data through
                    intervals.icu. It never connects to Garmin directly.
                  </p>
                  <a
                    href="https://intervals.icu"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-on-surface underline decoration-outline-strong underline-offset-4 hover:decoration-primary"
                  >
                    Open intervals.icu
                    <ArrowUpRight
                      aria-hidden="true"
                      className="size-4"
                      strokeWidth={1.75}
                    />
                  </a>
                </div>
              </div>
            </section>

            <div className="flex items-start gap-2.5 px-1 text-sm leading-relaxed text-muted">
              <ShieldCheck
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-secondary"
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

        <section
          aria-labelledby="features-heading"
          className="mt-14 border-t border-outline pt-10 sm:mt-16 sm:pt-12"
        >
          <p className="text-xs font-medium text-secondary">
            Everything in one place
          </p>
          <h2
            id="features-heading"
            className="display-title mt-2 max-w-[22ch] text-balance text-[clamp(1.7rem,3.4vw,2.4rem)] text-on-surface"
          >
            Less tab-hopping. More clarity.
          </h2>
          <div className="mt-7 grid gap-3 sm:grid-cols-3">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <article
                  key={feature.title}
                  className="rounded-3xl border border-outline bg-surface p-5 shadow-panel transition-colors duration-200 hover:border-outline-strong sm:p-6"
                >
                  <span
                    className={`grid size-10 place-items-center rounded-xl ${feature.tile}`}
                  >
                    <Icon
                      aria-hidden="true"
                      className="size-[18px]"
                      strokeWidth={1.8}
                    />
                  </span>
                  <h3 className="mt-4 text-base font-semibold text-on-surface">
                    {feature.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">
                    {feature.body}
                  </p>
                </article>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-outline">
        <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-2 px-5 py-6 text-xs leading-relaxed text-muted sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p>
            Splitline is an independent app. It is not affiliated with or
            endorsed by intervals.icu or Garmin.
          </p>
          <Link
            href="/privacy"
            className="inline-flex items-center gap-1.5 font-medium text-on-surface underline decoration-outline-strong underline-offset-4 hover:decoration-primary"
          >
            Privacy note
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
