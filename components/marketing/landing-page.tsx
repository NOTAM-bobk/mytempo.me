import Link from "next/link";
import {
  Activity,
  CalendarDays,
  ChartSpline,
  HeartPulse,
  MessageSquareText,
  ShieldCheck,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import {
  AvailableSources,
  ComingSoonSources,
} from "@/components/connect/coming-soon-sources";
import { ConnectForm } from "@/components/connect/connect-form";
import { LegalLinks } from "@/components/legal/legal-links";
import { Brand } from "@/components/ui/brand";

type Feature = {
  id: string;
  nav: string;
  title: string;
  body: string;
  points: readonly string[];
  icon: LucideIcon;
};

const FEATURES: readonly Feature[] = [
  {
    id: "calendar",
    nav: "Calendar",
    title: "Calendar and planning",
    body: "Week, month, and agenda views hold planned workouts, races, notes, and finished sessions on one timeline. Drag a session to a new day when the week changes.",
    points: [
      "Drag to reschedule in every view",
      "Done, partial, missed, and planned states",
      "Weekly totals for time, distance, and load",
    ],
    icon: CalendarDays,
  },
  {
    id: "activities",
    nav: "Activities",
    title: "Every session, in detail",
    body: "Search and filter your sessions by sport, date, or name. Open one for power, heart-rate, pace, cadence, and elevation charts beside a route map, lap table, zones, splits, and best efforts.",
    points: [
      "Shared cursor across charts and map",
      "Laps, zones, and kilometre or mile splits",
      "OpenStreetMap route maps",
    ],
    icon: Activity,
  },
  {
    id: "fitness",
    nav: "Fitness",
    title: "Fitness, fatigue, and form",
    body: "A performance chart tracks fitness (CTL), fatigue (ATL), and form (TSB) from six weeks to all time, with ramp rate, training volume, and time in zones.",
    points: [
      "CTL, ATL, and TSB over time",
      "Weekly or monthly volume by sport",
      "Heart-rate, power, and pace zones",
    ],
    icon: ChartSpline,
  },
  {
    id: "recovery",
    nav: "Recovery",
    title: "Recovery in context",
    body: "Add Garmin to see daily HRV, resting heart rate, sleep, weight, and readiness beside your training, with seven-day rolling averages.",
    points: [
      "Daily values with 7-day averages",
      "Recovery alongside training load",
      "Metrics without data stay hidden",
    ],
    icon: HeartPulse,
  },
  {
    id: "ai",
    nav: "AI assistant",
    title: "An assistant that knows your week",
    body: "Connect your own AI provider and ask about recent activities, wellness, or planned events. Answers stream live, and optional Garmin MCP tools can prepare workouts. Nothing is sent to Garmin Connect until you confirm it.",
    points: [
      "OpenAI, Gemini, Groq, OpenRouter, and more",
      "Uses your own API key and model",
      "Optional Garmin MCP tools",
    ],
    icon: MessageSquareText,
  },
  {
    id: "tools",
    nav: "Tools",
    title: "Tools for the next block",
    body: "Inspect your zones by sport, compare power and pace curves with the previous period, and estimate 5K through marathon times from your recent best efforts.",
    points: [
      "Zones viewer from intervals.icu",
      "Curve explorer with period comparison",
      "Race predictor from recent best efforts",
    ],
    icon: Wrench,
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
        <section
          aria-labelledby="hero-heading"
          className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] lg:gap-x-14 xl:gap-x-20"
        >
          <div className="min-w-0 lg:pt-3">
            <h1
              id="hero-heading"
              className="display-hero max-w-[13ch] text-balance text-[clamp(2.5rem,5.4vw,4.25rem)] text-on-surface"
            >
              A calmer view of your training week.
            </h1>

            <p className="mt-6 max-w-[46ch] text-[1rem] leading-relaxed text-muted">
              mytempo.me brings your intervals.icu calendar and Garmin recovery
              into one quiet workspace. Plan the week, dig into every session,
              and see the training load behind it.
            </p>

            <nav aria-label="Explore features" className="mt-9 max-w-[31rem]">
              <p className="text-xs font-medium text-muted">Inside the app</p>
              <ul className="mt-2.5 grid grid-cols-2 gap-x-6 border-t border-outline">
                {FEATURES.map((feature) => {
                  const Icon = feature.icon;
                  return (
                    <li key={feature.id} className="border-b border-outline">
                      <Link
                        href={`#${feature.id}`}
                        className="group flex items-center gap-2.5 py-2.5 text-[0.8125rem] font-medium text-on-surface transition-colors duration-150 hover:text-primary"
                      >
                        <Icon
                          aria-hidden="true"
                          className="size-4 shrink-0 text-muted transition-colors duration-150 group-hover:text-primary"
                          strokeWidth={1.75}
                        />
                        {feature.nav}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
          </div>

          <div className="min-w-0 w-full max-w-[28rem] lg:justify-self-end">
            <section
              id="connect"
              aria-labelledby="connect-heading"
              className="scroll-mt-6 rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6"
            >
              <h2
                id="connect-heading"
                className="text-[0.95rem] font-semibold text-on-surface"
              >
                Connect an account
              </h2>
              <p className="mt-1 text-[0.8125rem] leading-relaxed text-muted">
                Use one account, or both for recovery context.
              </p>

              <ConnectForm />
            </section>

            <p className="mt-3.5 px-0.5 text-xs leading-relaxed text-muted">
              Keys stay in an encrypted cookie on this device.{" "}
              <Link
                href="/privacy"
                className="font-medium text-on-surface underline decoration-outline-strong underline-offset-2 transition-colors hover:decoration-primary"
              >
                Privacy note
              </Link>
            </p>
          </div>
        </section>

        <section
          aria-label="Supported data sources"
          className="mt-12 grid gap-x-10 gap-y-5 border-t border-outline pt-6 sm:mt-14 sm:grid-cols-2"
        >
          <AvailableSources id="start-available" />
          <ComingSoonSources id="start-coming-soon" />
        </section>

        <section
          id="features"
          aria-labelledby="features-heading"
          className="mt-14 scroll-mt-6 sm:mt-16"
        >
          <div className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-end lg:gap-14">
            <h2
              id="features-heading"
              className="display-title text-balance text-[clamp(1.7rem,3.2vw,2.4rem)] text-on-surface"
            >
              Built for the whole week
            </h2>
            <p className="max-w-[52ch] text-[0.95rem] leading-relaxed text-muted lg:justify-self-end">
              Planning, session analysis, fitness and recovery trends, training
              tools, and an optional AI assistant share one workspace for
              endurance athletes.
            </p>
          </div>

          <div className="mt-7 overflow-hidden rounded-xl border border-outline bg-surface shadow-panel">
            <div className="grid gap-px bg-outline md:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <article
                    key={feature.id}
                    id={feature.id}
                    className="flex min-w-0 scroll-mt-6 flex-col bg-surface p-5 sm:p-6"
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon
                        aria-hidden="true"
                        className="size-4 shrink-0 text-muted"
                        strokeWidth={1.75}
                      />
                      <h3 className="text-[0.95rem] font-semibold leading-snug text-on-surface">
                        {feature.title}
                      </h3>
                    </div>

                    <p className="mt-3 text-[0.85rem] leading-relaxed text-muted">
                      {feature.body}
                    </p>

                    <ul className="mt-4 space-y-1.5 border-t border-outline pt-3.5 text-xs leading-relaxed text-muted">
                      {feature.points.map((point) => (
                        <li key={point} className="flex items-start gap-2">
                          <span
                            aria-hidden="true"
                            className="mt-[0.42rem] size-1.5 shrink-0 rounded-full bg-outline-strong"
                          />
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  </article>
                );
              })}
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-3 rounded-xl border border-outline bg-surface p-5 shadow-panel sm:flex-row sm:items-start sm:gap-4 sm:p-6">
            <ShieldCheck
              aria-hidden="true"
              className="size-5 shrink-0 text-muted sm:mt-0.5"
              strokeWidth={1.75}
            />
            <div className="min-w-0">
              <h3 className="text-[0.95rem] font-semibold text-on-surface">
                Private by default
              </h3>
              <p className="mt-1.5 max-w-[78ch] text-[0.85rem] leading-relaxed text-muted">
                No database, analytics, trackers, or ads. Activities and
                wellness data are requested fresh from intervals.icu and
                Garmin, and display preferences stay in your browser. An
                optional offline snapshot can save a read-only summary on your
                device.{" "}
                <Link
                  href="/privacy"
                  className="font-medium text-on-surface underline decoration-outline-strong underline-offset-2 transition-colors hover:decoration-primary"
                >
                  Read the privacy note
                </Link>
                .
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-outline">
        <div className="mx-auto flex w-full max-w-[1160px] flex-col gap-3 px-5 py-5 text-xs leading-relaxed text-muted sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p className="max-w-[40rem]">
            mytempo.me is an independent app. Not affiliated with intervals.icu
            or Garmin.
          </p>
          <LegalLinks className="-mx-2.5 shrink-0" />
        </div>
      </footer>
    </div>
  );
}
