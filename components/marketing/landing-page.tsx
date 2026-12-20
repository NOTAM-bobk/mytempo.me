import Link from "next/link";
import {
  Activity,
  CalendarDays,
  ChartSpline,
  HeartPulse,
  MessagesSquare,
  ShieldCheck,
  Sparkles,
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
import { Mascot, MascotBadge } from "@/components/ui/mascot";
import { cn } from "@/lib/utils";

type Feature = {
  id: string;
  nav: string;
  title: string;
  body: string;
  points: readonly string[];
  icon: LucideIcon;
  iconClass: string;
};

const FEATURES: readonly Feature[] = [
  {
    id: "calendar",
    nav: "Calendar",
    title: "Calendar and planning",
    body: "Week, month, and agenda views hold planned workouts, races, notes, and finished sessions on one timeline. Add or edit an event from the calendar or any day sheet, and drag it to a new day when the week changes.",
    points: [
      "Drag-to-reschedule across every view",
      "Done, Partial, Missed, and Planned badges",
      "Weekly totals for time, distance, and load",
    ],
    icon: CalendarDays,
    iconClass: "bg-primary-container text-on-primary-container",
  },
  {
    id: "activities",
    nav: "Activities",
    title: "Every session, in detail",
    body: "Search and filter your activity list by sport, date, or name. Open any session for synced power, heart-rate, pace, cadence, and elevation charts beside a route map, lap table, time in zones, splits, and best efforts.",
    points: [
      "Shared cursor across charts and map",
      "Laps, zones, and kilometre or mile splits",
      "OpenStreetMap route maps",
    ],
    icon: Activity,
    iconClass: "bg-data-soft text-data",
  },
  {
    id: "fitness",
    nav: "Fitness",
    title: "Fitness, fatigue, and form",
    body: "A performance management chart tracks fitness (CTL), fatigue (ATL), and form (TSB) from six weeks to all time. Plain-language form cards, ramp rate, training volume, and time in zones show what the load is doing.",
    points: [
      "CTL, ATL, and TSB over time",
      "Weekly or monthly volume by sport",
      "Heart-rate, power, and pace zones",
    ],
    icon: ChartSpline,
    iconClass: "bg-tertiary-container text-on-tertiary-container",
  },
  {
    id: "recovery",
    nav: "Recovery",
    title: "Recovery in context",
    body: "Add Garmin to see daily HRV, resting heart rate, sleep, weight, and readiness beside your training. Seven-day rolling averages and recovery views help you compare how you recover with what the week asked for.",
    points: [
      "Daily values with 7-day averages",
      "Recovery alongside training load",
      "Metrics without data stay hidden",
    ],
    icon: HeartPulse,
    iconClass: "bg-secondary-container text-on-secondary-container",
  },
  {
    id: "messages",
    nav: "Messages",
    title: "Chat with your crew",
    body: "Open Messages and pick Mytempo Group or intervals.icu. Mytempo Group lets you create a group, add athletes you follow or enter an athlete ID, read messages, and reply. The intervals.icu tab shows your private, group, and activity chats, starts new chats, and keeps unread counts in step.",
    points: [
      "Two sources: Mytempo Group and intervals.icu",
      "Add people you follow or use an athlete ID",
      "Start chats, reply, and see unread counts",
    ],
    icon: MessagesSquare,
    iconClass: "bg-primary-container text-on-primary-container",
  },
  {
    id: "ai",
    nav: "AI assistant",
    title: "An assistant that knows your week",
    body: "Connect your own OpenAI-compatible AI provider and ask questions about recent activities, wellness, and planned events. Answers stream live, and you can stop them at any time. Add an optional Garmin MCP server to let the assistant read Garmin data or prepare workouts. Nothing is sent to Garmin Connect until you confirm it.",
    points: [
      "OpenAI, Gemini, Groq, OpenRouter, and more",
      "Uses your own API key and model",
      "Optional Garmin MCP tools",
    ],
    icon: Sparkles,
    iconClass: "bg-data-soft text-data",
  },
  {
    id: "tools",
    nav: "Tools",
    title: "Tools for the next block",
    body: "Inspect your training zones by sport, compare power and pace curves with the previous period, and estimate 5K through marathon times with a Riegel race predictor built from your recent best efforts.",
    points: [
      "Zones viewer from intervals.icu",
      "Curve explorer with period comparison",
      "Race predictor from recent best efforts",
    ],
    icon: Wrench,
    iconClass: "bg-surface-muted text-on-surface",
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
          className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:gap-x-12 xl:gap-x-16"
        >
          <div className="min-w-0 lg:pt-2">
            <div className="mb-5 flex items-center gap-3">
              <MascotBadge pose="wave" size={48} />
              <span className="text-[0.7rem] font-semibold uppercase tracking-[0.16em] text-muted">
                Your training, your tempo
              </span>
            </div>
            <h1
              id="hero-heading"
              className="display-hero max-w-[11ch] text-balance text-[clamp(2.6rem,5.8vw,4.5rem)] text-on-surface"
            >
              Your Data, Visualized
            </h1>

            <p className="mt-6 max-w-[42ch] text-[1rem] leading-relaxed text-muted">
              mytempo.me brings your intervals.icu calendar and Garmin recovery
              into one calm workspace. Plan the week, dig into every session,
              and see the training load behind it.
            </p>

            <nav aria-label="Explore features" className="mt-8 max-w-[31rem]">
              <p className="text-xs font-medium text-muted">Inside the app</p>
              <ul className="mt-2.5 grid grid-cols-2 gap-x-6 border-t border-outline">
                {FEATURES.map((feature, index) => {
                  const Icon = feature.icon;
                  return (
                    <li key={feature.id} className="border-b border-outline">
                      <Link
                        href={`#${feature.id}`}
                        className="group flex items-center gap-2.5 py-2.5 text-[0.8125rem] font-medium text-on-surface transition-colors duration-150 hover:text-primary"
                      >
                        <span className="tnum text-[0.68rem] font-normal text-muted">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <Icon
                          aria-hidden="true"
                          className="size-3.5 shrink-0 text-muted transition-colors duration-150 group-hover:text-primary"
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

          <div className="min-w-0 w-full max-w-[30rem] lg:justify-self-end">
            <section
              id="connect"
              aria-labelledby="connect-heading"
              className="scroll-mt-6 rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2
                    id="connect-heading"
                    className="text-[0.95rem] font-semibold text-on-surface"
                  >
                    Connect an account
                  </h2>
                  <p className="mt-1 text-[0.8125rem] leading-relaxed text-muted">
                    Use one account, or both for recovery context. Your keys
                    are checked before a session starts.
                  </p>
                </div>
                <MascotBadge pose="stretch" size={44} className="mt-0.5" />
              </div>

              <ConnectForm />

              <div className="mt-5 space-y-5 border-t border-outline pt-4">
                <AvailableSources id="start-available" />
                <ComingSoonSources id="start-coming-soon" />
              </div>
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
          id="features"
          aria-labelledby="features-heading"
          className="mt-14 scroll-mt-6 border-t border-outline pt-9 sm:mt-16 sm:pt-11"
        >
          <div className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-end lg:gap-14">
            <div className="flex items-center gap-3.5">
              <MascotBadge pose="run" size={52} />
              <h2
                id="features-heading"
                className="display-title max-w-[14ch] text-[clamp(1.7rem,3.2vw,2.4rem)] text-on-surface"
              >
                Built for the whole week.
              </h2>
            </div>
            <p className="max-w-[52ch] text-[0.95rem] leading-relaxed text-muted lg:justify-self-end">
              mytempo.me is more than a calendar. Planning, session analysis,
              fitness and recovery trends, training tools, and an optional AI
              assistant live in one quiet workspace for endurance athletes.
            </p>
          </div>

          <div className="mt-7 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <article
                  key={feature.id}
                  id={feature.id}
                  className="flex min-w-0 scroll-mt-6 flex-col rounded-xl border border-outline bg-surface p-5 shadow-panel sm:p-6"
                >
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "grid size-9 shrink-0 place-items-center rounded-lg",
                        feature.iconClass,
                      )}
                    >
                      <Icon className="size-4" strokeWidth={1.75} />
                    </span>
                    <h3 className="text-[0.95rem] font-semibold leading-snug text-on-surface">
                      {feature.title}
                    </h3>
                  </div>

                  <p className="mt-3.5 text-[0.85rem] leading-relaxed text-muted">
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

          <div className="mt-4 flex flex-col gap-4 rounded-xl border border-outline bg-surface p-5 shadow-panel sm:flex-row sm:items-start sm:p-6">
            <span className="relative mt-0.5 inline-grid size-11 shrink-0 place-items-center">
              <Mascot pose="rest" size={44} className="rounded-xl" />
              <span
                aria-hidden="true"
                className="absolute -bottom-1 -right-1 grid size-5 place-items-center rounded-full bg-data-soft text-data ring-2 ring-surface"
              >
                <ShieldCheck className="size-3" strokeWidth={2.1} />
              </span>
            </span>
            <div className="min-w-0">
              <h3 className="text-[0.95rem] font-semibold text-on-surface">
                Private by default.
              </h3>
              <p className="mt-1.5 max-w-[78ch] text-[0.85rem] leading-relaxed text-muted">
                No training database. No analytics, trackers, or ads.
                Activities and wellness data are requested fresh from
                intervals.icu and Garmin, and display preferences stay in your
                browser. Mytempo Group is an optional chat database that keeps
                only group names, athlete IDs, and messages. An optional offline
                snapshot can save a read-only summary on your device.{" "}
                <Link
                  href="/privacy"
                  className="font-medium text-on-surface underline decoration-outline-strong underline-offset-2 transition-colors hover:decoration-primary"
                >
                  Read the Privacy note
                </Link>
                .
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-outline">
        <div className="mx-auto flex w-full max-w-[1160px] flex-col gap-3 px-5 py-5 text-xs leading-relaxed text-muted sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div className="flex items-start gap-2.5">
            <Mascot pose="sleep" size={24} className="mt-0.5 rounded-md" />
            <p className="max-w-[40rem]">
              mytempo.me is an independent app. Not affiliated with
              intervals.icu or Garmin.
            </p>
          </div>
          <LegalLinks className="-mx-2.5 shrink-0" />
        </div>
      </footer>
    </div>
  );
}
