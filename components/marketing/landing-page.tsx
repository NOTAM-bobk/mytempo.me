import type { ReactNode } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  CalendarCheck,
  CalendarDays,
  CalendarRange,
  CalendarSync,
  Check,
  Dumbbell,
  ExternalLink,
  FileUp,
  Footprints,
  HeartPulse,
  MessageSquareText,
  NotebookPen,
  TrendingUp,
  Trophy,
  Users,
  Watch,
  WifiOff,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import { DemoButton } from "@/components/marketing/demo-button";
import { Dots } from "@/components/marketing/dots";
import {
  INSIDE_LINKS,
  LEGAL_LINKS,
  type LandingLink,
} from "@/components/marketing/landing-links";
import { LandingNav } from "@/components/marketing/landing-nav";
import { OwnerDetails } from "@/components/marketing/owner-details";
import {
  AppWindow,
  PhoneShot,
  type Shot,
} from "@/components/marketing/training-art";
import { Mascot } from "@/components/ui/mascot";
import { cn } from "@/lib/utils";
import "./landing.css";

/* Real captures from the demo athlete, shot at 1440 x 900 (desktop) and
   390 x 844 (phone). Alt text names what each screen shows. */
const SHOTS = {
  calendar: {
    src: "/screenshots/screen-calendar.webp",
    width: 1440,
    height: 900,
    alt: "The zone2.fyi calendar for the demo athlete in month view, with planned and finished sessions and daily resting heart rate, HRV, steps, and sleep.",
  },
  calendarPhone: {
    src: "/screenshots/screen-calendar-phone.webp",
    width: 390,
    height: 844,
    alt: "The zone2.fyi calendar on a phone, with today marked and colored dots on training days.",
  },
  activities: {
    src: "/screenshots/screen-activities.webp",
    width: 1440,
    height: 900,
    alt: "Stream charts for a morning run in zone2.fyi: heart rate, pace, cadence, and elevation on one page.",
  },
  planning: {
    src: "/screenshots/screen-planning.webp",
    width: 1440,
    height: 900,
    alt: "The Planning page with four ways to plan: Race plan, Plan with AI, Workout builder, and Workout library.",
  },
  fitness: {
    src: "/screenshots/screen-fitness.webp",
    width: 1440,
    height: 900,
    alt: "Fitness and wellness for the demo athlete: fitness 65, fatigue 63, form +30, ramp rate +1.4, adaptive tips, and the fitness and form chart.",
  },
  recovery: {
    src: "/screenshots/screen-recovery.webp",
    width: 1440,
    height: 900,
    alt: "Recovery for the demo athlete: sleep 7h 53m, sleep score 82, HRV 64 ms, resting heart rate 52 bpm, body battery 60, stress 21, and 12,199 steps.",
  },
  progress: {
    src: "/screenshots/screen-progress.webp",
    width: 1440,
    height: 900,
    alt: "Progress for the demo athlete: rank Disciplined, 3,063 XP, a 38-day activity streak, and two streak freezes every Monday.",
  },
  ai: {
    src: "/screenshots/screen-ai.webp",
    width: 1440,
    height: 900,
    alt: "The AI Coach page asking “What should we look at?” with prompts about training load, overtraining, and recovery.",
  },
  brain: {
    src: "/screenshots/screen-brain.webp",
    width: 1440,
    height: 900,
    alt: "Athlete Brain: a canvas of notes collected from activities, learned by the AI, and added by the athlete.",
  },
  messages: {
    src: "/screenshots/screen-messages.webp",
    width: 1440,
    height: 900,
    alt: "Messages: the Weekend long run crew group chat, with a Zone2 and intervals.icu switcher and a read-only demo notice.",
  },
  tools: {
    src: "/screenshots/screen-tools.webp",
    width: 1440,
    height: 900,
    alt: "Training zones in Tools for cycling and running, with FTP, LTHR, and max heart rate values.",
  },
  progressPhone: {
    src: "/screenshots/screen-progress-phone.webp",
    width: 390,
    height: 844,
    alt: "The zone2.fyi Progress screen on a phone: Disciplined rank, 3,063 XP, and a 38-day activity streak.",
  },
  recoveryPhone: {
    src: "/screenshots/screen-recovery-phone.webp",
    width: 390,
    height: 844,
    alt: "The zone2.fyi Recovery screen on a phone: sleep 7h 53m, sleep score 82, HRV 64 ms, resting heart rate 52 bpm, steps 12,199, body battery 60, and stress 21.",
  },
} as const satisfies Record<string, Shot>;

const SOURCES: readonly {
  icon: LucideIcon;
  name: string;
  detail: string;
  href: string;
}[] = [
  {
    icon: Watch,
    name: "Garmin Connect",
    detail: "Sleep, HRV, resting heart rate, readiness",
    href: "/integrations/garmin-connect",
  },
  {
    icon: CalendarCheck,
    name: "intervals.icu",
    detail: "Calendar, activities, fitness, chats",
    href: "/integrations/intervals-icu",
  },
  {
    icon: Footprints,
    name: "Strava",
    detail: "Automations for names, notes, and gear",
    href: "/integrations/strava",
  },
  {
    icon: FileUp,
    name: "Activity files",
    detail: "Upload FIT, TCX, GPX, or ZIP",
    href: "/integrations/activity-files",
  },
];

const PHONES: readonly { caption: string; shot: Shot }[] = [
  { caption: "Calendar", shot: SHOTS.calendarPhone },
  { caption: "Progress", shot: SHOTS.progressPhone },
  { caption: "Recovery", shot: SHOTS.recoveryPhone },
];

const POCKET_POINTS: readonly { icon: LucideIcon; text: string }[] = [
  {
    icon: CalendarDays,
    text: "Month, week, and agenda views sized for one thumb.",
  },
  { icon: Trophy, text: "Streaks, ranks, and badges stay in step." },
  { icon: HeartPulse, text: "Morning recovery before the first session." },
];

type FeatureRow = {
  id: string;
  kicker: string;
  icon: LucideIcon;
  title: string;
  body: string;
  facts: readonly string[];
  label: string;
  shot: Shot;
  href: string;
  more: string;
  flip?: boolean;
};

const ROWS: readonly FeatureRow[] = [
  {
    id: "activities",
    kicker: "Activities",
    icon: Activity,
    title: "Every session, opened up.",
    body: "Open any activity for power, heart rate, pace, cadence, and elevation charts beside the route, intervals, zones, and splits. Search the full list, check the weather at the start, or upload a FIT, TCX, GPX, or ZIP file.",
    facts: [
      "Stream charts, route, intervals, zones, and splits",
      "Best efforts, gear, and weather at the start",
      "Upload FIT, TCX, GPX, or ZIP, or add a manual session",
    ],
    label: "zone2.fyi / activities / morning run",
    shot: SHOTS.activities,
    href: "/features/activity-analysis",
    more: "activity analysis",
  },
  {
    id: "plan",
    kicker: "Planning",
    icon: CalendarRange,
    title: "A race plan that fits real weeks.",
    body: "Pick a sport and distance for a week-by-week plan with key sessions, cutback weeks, and a taper to race day. Describe the goal to the AI planner instead, build one session at a time, or reuse workouts from your library.",
    facts: [
      "Race plans by sport and distance",
      "AI plan from a goal in your own words",
      "Workout builder and saved workout library",
    ],
    label: "zone2.fyi / planning",
    shot: SHOTS.planning,
    href: "/features/training-plans",
    more: "training plans",
    flip: true,
  },
  {
    id: "fitness",
    kicker: "Fitness & wellness",
    icon: TrendingUp,
    title: "Fitness, fatigue, and form, in plain words.",
    body: "The performance chart tracks fitness (CTL), fatigue (ATL), and form (TSB) from six weeks to all time. Adaptive tips read your last four weeks of training and recovery, then say what to keep and what to change before the next block.",
    facts: [
      "6 weeks to all time",
      "Ramp rate, load balance, and time in zones",
      "Adaptive tips from four weeks of training and recovery",
    ],
    label: "zone2.fyi / fitness",
    shot: SHOTS.fitness,
    href: "/features/fitness-fatigue-form",
    more: "fitness and form",
  },
];

type FeatureTile = {
  id: string;
  kicker: string;
  icon: LucideIcon;
  title: string;
  body: string;
  label: string;
  shot: Shot;
  href: string;
  more: string;
};

const TILES: readonly FeatureTile[] = [
  {
    id: "recovery",
    kicker: "Recovery",
    icon: HeartPulse,
    title: "Recovery in context",
    body: "Garmin sleep, HRV, resting heart rate, body battery, and stress sit beside your training load. A hard week reads differently next to a short night.",
    label: "zone2.fyi / fitness / recovery",
    shot: SHOTS.recovery,
    href: "/features/recovery-tracking",
    more: "recovery tracking",
  },
  {
    id: "progress",
    kicker: "Progress",
    icon: Trophy,
    title: "Consistency you can see",
    body: "Ranks, XP, badges, and a daily streak reward the weeks you show up. Two streak freezes arrive every Monday, so one missed day does not erase the block.",
    label: "zone2.fyi / progress",
    shot: SHOTS.progress,
    href: "/features/progress",
    more: "progress",
  },
  {
    id: "ai",
    kicker: "AI Coach",
    icon: MessageSquareText,
    title: "Ask your own data",
    body: "Connect your own AI provider and ask how the week went. It reads activities, wellness, and planned events, and can prepare calendar changes; nothing changes until you confirm.",
    label: "zone2.fyi / ai",
    shot: SHOTS.ai,
    href: "/features/ai-coach",
    more: "AI Coach",
  },
];

type MiniFeature = {
  id: string;
  kicker: string;
  title: string;
  body: string;
  label: string;
  shot: Shot;
  href: string;
  more: string;
};

const MINIS: readonly MiniFeature[] = [
  {
    id: "brain",
    kicker: "Athlete Brain",
    title: "Notes that remember you",
    body: "Facts from your activities, lessons from the AI, and details you add live on one private canvas. The assistant reads them before it answers.",
    label: "zone2.fyi / athlete-brain",
    shot: SHOTS.brain,
    href: "/features/athlete-brain",
    more: "Athlete Brain",
  },
  {
    id: "messages",
    kicker: "Messages",
    title: "Your crew, close by",
    body: "Group chats hosted by zone2.fyi, or your existing intervals.icu chats. Find people by public ID, or by display name when name search is on.",
    label: "zone2.fyi / messages",
    shot: SHOTS.messages,
    href: "/features/messages",
    more: "Messages",
  },
  {
    id: "tools",
    kicker: "Tools",
    title: "Numbers for the next block",
    body: "Zones by sport, power and pace curves against the previous period, and race predictions from 5K to a marathon, built from recent best efforts.",
    label: "zone2.fyi / tools",
    shot: SHOTS.tools,
    href: "/features/training-tools",
    more: "training tools",
  },
];

type ExtraFeature = {
  id: string;
  kicker: string;
  icon: LucideIcon;
  title: string;
  body: string;
  href: string;
  more: string;
};

const EXTRAS: readonly ExtraFeature[] = [
  {
    id: "automation",
    kicker: "Automation",
    icon: Workflow,
    title: "Rules that tidy every session.",
    body: "Rename new activities, set gear and flags, and add planned workouts on a schedule. Rules run right after an upload and in the background, for Strava and intervals.icu.",
    href: "/features/automation",
    more: "automation",
  },
  {
    id: "coach",
    kicker: "Coach mode",
    icon: Users,
    title: "Plan the week for the athletes you coach.",
    body: "Add athletes by public ID, plan sessions on their calendar after they accept, keep a shared workout library, and message them from Contacts.",
    href: "/features/coach-mode",
    more: "Coach mode",
  },
  {
    id: "workouts",
    kicker: "Workout builder",
    icon: Dumbbell,
    title: "Build a session once, send it anywhere.",
    body: "Set a warm-up, intervals, recovery, and cool-down with heart-rate or pace targets, or type a workout as short text. Save it to your library, export .zwo, or send it to intervals.icu or Garmin Connect.",
    href: "/features/workout-builder",
    more: "the workout builder",
  },
  {
    id: "calendar-sync",
    kicker: "Calendar sync",
    icon: CalendarSync,
    title: "Your other calendars, on the same week.",
    body: "Show Google Calendar events, Google Tasks, and Todoist tasks beside your training. Planned workouts can sync to Google Calendar, and an .ics file brings in race dates.",
    href: "/features/calendar-connections",
    more: "calendar sync",
  },
  {
    id: "offline",
    kicker: "Installable app",
    icon: WifiOff,
    title: "The week, even without a signal.",
    body: "Add zone2.fyi to your home screen. An optional read-only offline snapshot keeps your latest calendar, recent activities, and fitness summary on the device.",
    href: "/features/offline-app",
    more: "the offline app",
  },
  {
    id: "activity-notes",
    kicker: "Notes and saved sessions",
    icon: NotebookPen,
    title: "Notes that stay with the session.",
    body: "Write a private note on any activity or share it with your coach. Save sessions to find them again, and tidy the name and description of Garmin activities.",
    href: "/features/activity-notes",
    more: "activity notes",
  },
];

const SOURCE_LINKS = [
  {
    href: "https://connect.garmin.com/app/settings/personalApiToken",
    label: "Garmin Personal API key",
    value: "Sleep, HRV, readiness",
  },
  {
    href: "https://intervals.icu/settings",
    label: "intervals.icu API key",
    value: "Calendar, activities, fitness",
  },
] as const;

const SIGNUP_STEPS = [
  {
    title: "Create your account",
    body: "Use Gmail, or an email and password. You get a public ID right away.",
  },
  {
    title: "Connect a wearable",
    body: "Add intervals.icu or Garmin during setup, Strava in Automation, or upload a file later.",
  },
  {
    title: "Pick your basics",
    body: "Units, theme, week start, and the calendar view the app opens on.",
  },
] as const;

const PRIVACY_POINTS = [
  {
    title: "No trackers or ads",
    body: "No analytics scripts, third-party pixels, or ad slots. Display preferences stay in your browser.",
  },
  {
    title: "Keys stay encrypted",
    body: "Garmin, intervals.icu, Strava, Google, Todoist, and AI keys stay on the server, encrypted with AES-256-GCM. Saved keys are encrypted in your account by default; choose this device only or delete them in Settings.",
  },
  {
    title: "Saved behind row-level security",
    body: "Sign in with Gmail, or email and password. Settings, Progress, Athlete Brain, notes, and added events sync to Supabase under row-level security. Passwords are stored only as scrypt hashes.",
  },
  {
    title: "Private by default",
    body: "Your email is never shown in Messages. People can find you by display name only when you turn name search on.",
  },
] as const;

const FOOTER_FEATURE_LINKS: readonly LandingLink[] = [
  { href: "/features", label: "All features" },
  { href: "/features/training-calendar", label: "Training calendar" },
  { href: "/features/activity-analysis", label: "Activity analysis" },
  { href: "/features/training-plans", label: "Training plans" },
  { href: "/features/fitness-fatigue-form", label: "Fitness and form" },
  { href: "/features/recovery-tracking", label: "Recovery tracking" },
  { href: "/features/ai-coach", label: "AI Coach" },
  { href: "/features/automation", label: "Automation" },
  { href: "/features/coach-mode", label: "Coach mode" },
  { href: "/features/messages", label: "Messages" },
];

const FOOTER_LEARN_LINKS: readonly LandingLink[] = [
  { href: "/integrations", label: "Integrations" },
  { href: "/blog", label: "Training blog" },
  { href: "/glossary", label: "Training glossary" },
  { href: "/compare", label: "Compare tools" },
  { href: "/compare/intervals-icu", label: "vs intervals.icu" },
  { href: "/compare/trainingpeaks", label: "vs TrainingPeaks" },
];

const FOOTER_STARTED_LINKS: readonly LandingLink[] = [
  { href: "/signup", label: "Create an account" },
  { href: "/login", label: "Sign in" },
  { href: "#privacy", label: "Privacy by design" },
];

function FooterLinkItem({ href, label }: LandingLink) {
  if (href.startsWith("#")) {
    return <a href={href}>{label}</a>;
  }
  return <Link href={href}>{label}</Link>;
}

function FooterLegalItem({ href, label, external }: LandingLink) {
  if (external) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="lp-legal-link"
      >
        {label}
        <ExternalLink
          aria-hidden="true"
          className="lp-legal-icon"
          strokeWidth={1.75}
        />
        <span className="lp-sr"> (opens in a new tab)</span>
      </a>
    );
  }
  return (
    <Link href={href} className="lp-legal-link">
      {label}
    </Link>
  );
}

function Kicker({
  icon: Icon,
  children,
}: {
  icon: LucideIcon;
  children: ReactNode;
}) {
  return (
    <p className="lp-kicker">
      <Icon aria-hidden="true" strokeWidth={1.7} />
      <span>{children}</span>
    </p>
  );
}

export function LandingPage() {
  return (
    <div className="lp">
      <a className="lp-skip" href="#main">
        Skip to main content
      </a>

      <LandingNav />

      <main id="main">
        {/* Hero: the product's promise on the left, the real calendar on the right. */}
        <section
          id="calendar"
          className="lp-hero"
          aria-labelledby="page-heading"
        >
          <div className="lp-container lp-hero-grid">
            <div className="lp-hero-copy">
              <p className="lp-hero-badge">
                <span className="lp-hero-badge-dot" aria-hidden="true" />
                For runners, riders, and triathletes
              </p>
              <h1 id="page-heading" className="lp-display">
                Your training week, at your own tempo.
              </h1>
              <p className="lp-hero-lead">
                zone2.fyi is a private training dashboard for endurance athletes.
                It brings intervals.icu and Garmin Connect into one place, so you
                can plan sessions, read every activity, and see fitness and
                recovery together.
              </p>
              <div className="lp-actions">
                <Link href="/signup" className="lp-btn lp-btn-primary">
                  Create your account
                  <ArrowRight
                    aria-hidden="true"
                    className="lp-btn-icon"
                    strokeWidth={1.75}
                  />
                </Link>
                <DemoButton className="lp-btn-outline" />
              </div>
              <p className="lp-hero-note">
                The demo opens a read-only sample athlete. No account needed.{" "}
                <Link href="/features">See all features</Link>.
              </p>
            </div>

            <div className="lp-hero-visual">
              <AppWindow
                shot={SHOTS.calendar}
                label="zone2.fyi / calendar"
                priority
                className="lp-hero-window"
              />
              <PhoneShot
                shot={SHOTS.calendarPhone}
                priority
                className="lp-hero-phone"
              />
            </div>
          </div>
        </section>

        {/* Sources: what flows in today. */}
        <section className="lp-sources" aria-label="Data sources">
          <div className="lp-container">
            <ul className="lp-sources-list" role="list">
              {SOURCES.map(({ icon: Icon, name, detail, href }) => (
                <li key={name}>
                  <Link href={href} className="lp-source">
                    <span className="lp-source-icon" aria-hidden="true">
                      <Icon strokeWidth={1.7} />
                    </span>
                    <div>
                      <strong>{name}</strong>
                      <span>{detail}</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Phone section: the same week on a phone. */}
        <section className="lp-pocket" aria-labelledby="pocket-heading">
          <div className="lp-container lp-pocket-grid">
            <div className="lp-pocket-copy">
              <h2 id="pocket-heading" className="lp-display-2">
                The whole week, in your pocket.
              </h2>
              <p className="lp-pocket-lead">
                The same calendar, streak, and recovery read well on a phone.
                Add zone2.fyi to your home screen; an offline snapshot is
                optional and stays on the device.
              </p>
              <ul className="lp-pocket-points" role="list">
                {POCKET_POINTS.map(({ icon: Icon, text }) => (
                  <li key={text}>
                    <span className="lp-point-icon" aria-hidden="true">
                      <Icon strokeWidth={1.7} />
                    </span>
                    <span>{text}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="lp-phones">
              {PHONES.map(({ caption, shot }) => (
                <figure key={caption} className="lp-phone-col">
                  <PhoneShot shot={shot} />
                  <figcaption>{caption}</figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        {/* Inside the app: real screenshots carry the tour. */}
        <section id="inside" className="lp-tour" aria-labelledby="inside-heading">
          <div className="lp-container">
            <header className="lp-section-head">
              <h2 id="inside-heading" className="lp-display-2">
                Everything the week asks for.
              </h2>
              <div className="lp-section-aside">
                <p className="lp-section-lead">
                  Planning, session analysis, fitness and recovery trends, and
                  the tools around them share one quiet workspace for endurance
                  athletes.
                </p>
                <Link href="/features" className="lp-more lp-section-more">
                  Explore all features
                  <ArrowRight aria-hidden="true" strokeWidth={1.9} />
                </Link>
              </div>
            </header>

            <div className="lp-rows">
              {ROWS.map((row) => (
                <article
                  key={row.id}
                  id={row.id}
                  aria-labelledby={`${row.id}-title`}
                  className={cn("lp-row", row.flip && "lp-row-flip")}
                >
                  <div className="lp-row-copy">
                    <Kicker icon={row.icon}>{row.kicker}</Kicker>
                    <h3 id={`${row.id}-title`} className="lp-row-title">
                      {row.title}
                    </h3>
                    <p className="lp-row-body">{row.body}</p>
                    <ul className="lp-facts" role="list">
                      {row.facts.map((fact) => (
                        <li key={fact}>
                          <Check
                            aria-hidden="true"
                            strokeWidth={2}
                          />
                          <span>{fact}</span>
                        </li>
                      ))}
                    </ul>
                    <Link href={row.href} className="lp-more lp-row-more">
                      Explore {row.more}
                      <ArrowRight aria-hidden="true" strokeWidth={1.9} />
                    </Link>
                  </div>
                  <div className="lp-row-visual">
                    <AppWindow shot={row.shot} label={row.label} />
                  </div>
                </article>
              ))}
            </div>

            <div className="lp-tiles">
              {TILES.map((tile) => (
                <article
                  key={tile.id}
                  id={tile.id}
                  aria-labelledby={`${tile.id}-title`}
                  className="lp-tile"
                >
                  <AppWindow shot={tile.shot} label={tile.label} />
                  <Kicker icon={tile.icon}>{tile.kicker}</Kicker>
                  <h3 id={`${tile.id}-title`} className="lp-tile-title">
                    {tile.title}
                  </h3>
                  <p className="lp-tile-body">{tile.body}</p>
                  <Link href={tile.href} className="lp-more lp-tile-more">
                    Explore {tile.more}
                    <ArrowRight aria-hidden="true" strokeWidth={1.9} />
                  </Link>
                </article>
              ))}
            </div>

            <div className="lp-minis">
              {MINIS.map((mini) => (
                <article
                  key={mini.id}
                  id={mini.id}
                  aria-labelledby={`${mini.id}-title`}
                  className="lp-mini"
                >
                  <div className="lp-mini-copy">
                    <p className="lp-kicker">{mini.kicker}</p>
                    <h3 id={`${mini.id}-title`} className="lp-mini-title">
                      {mini.title}
                    </h3>
                    <p className="lp-mini-body">{mini.body}</p>
                    <Link href={mini.href} className="lp-more lp-mini-more">
                      Explore {mini.more}
                      <ArrowRight aria-hidden="true" strokeWidth={1.9} />
                    </Link>
                  </div>
                  <AppWindow shot={mini.shot} label={mini.label} />
                </article>
              ))}
            </div>

            <section
              className="lp-more-section"
              aria-labelledby="more-heading"
            >
              <header className="lp-subhead">
                <h3 id="more-heading" className="lp-subhead-title">
                  More of the week, covered.
                </h3>
                <p className="lp-section-lead">
                  Automation, coaching, structured workouts, calendar sync,
                  and offline tools keep the rest of the training week in
                  order.
                </p>
              </header>
              <div className="lp-extras">
                {EXTRAS.map((extra) => (
                  <article
                    key={extra.id}
                    id={extra.id}
                    aria-labelledby={`${extra.id}-title`}
                    className="lp-extra"
                  >
                    <Kicker icon={extra.icon}>{extra.kicker}</Kicker>
                    <h4 id={`${extra.id}-title`} className="lp-extra-title">
                      {extra.title}
                    </h4>
                    <p className="lp-extra-body">{extra.body}</p>
                    <Link href={extra.href} className="lp-more lp-extra-more">
                      Explore {extra.more}
                      <ArrowRight aria-hidden="true" strokeWidth={1.9} />
                    </Link>
                  </article>
                ))}
              </div>
            </section>

            <nav className="lp-explore" aria-label="Explore zone2.fyi">
              <span className="lp-explore-label">Keep exploring</span>
              <Link href="/features">All features</Link>
              <Link href="/integrations">Integrations</Link>
              <Link href="/for/runners">For runners</Link>
              <Link href="/for/cyclists">For cyclists</Link>
              <Link href="/for/triathletes">For triathletes</Link>
              <Link href="/for/coaches">For coaches</Link>
              <Link href="/glossary">Training glossary</Link>
              <Link href="/compare">Compare tools</Link>
              <Link href="/blog">Training blog</Link>
            </nav>
          </div>
        </section>

        {/* Connect: one calm sign-up card beside the plain-English facts. */}
        <section
          id="connect-section"
          className="lp-connect"
          aria-labelledby="connect-heading"
        >
          <div className="lp-container lp-connect-grid">
            <div className="lp-connect-copy">
              <h2 id="connect-heading" className="lp-display-2">
                Start with an account. Connect a source when you are ready.
              </h2>
              <p className="lp-connect-lead">
                Sign up with Gmail, or email and password. Your account saves
                settings, Progress, Athlete Brain, Automation, activity notes,
                and added calendar events. Connection keys are encrypted and
                saved to your account by default; you can keep them on this
                device only or delete them in Settings.
              </p>

              <div className="lp-key-links">
                {SOURCE_LINKS.map((link) => (
                  <a
                    key={link.href}
                    className="lp-key-link"
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <span className="lp-key-link-label">{link.label}</span>
                    <span className="lp-key-link-value">{link.value}</span>
                    <ExternalLink
                      aria-hidden="true"
                      className="lp-key-link-icon"
                      strokeWidth={1.75}
                    />
                    <span className="lp-sr"> (opens in a new tab)</span>
                  </a>
                ))}
                <div className="lp-key-link lp-key-link-static">
                  <span className="lp-key-link-label">AI provider key</span>
                  <span className="lp-key-link-value">
                    Optional. Bring your own.
                  </span>
                </div>
              </div>

              <p className="lp-note">
                Keys and account data are covered in the{" "}
                <Link href="/privacy">privacy note</Link>. Setup guides:{" "}
                <Link href="/integrations/garmin-connect">Garmin Connect</Link>,{" "}
                <Link href="/integrations/intervals-icu">intervals.icu</Link>,{" "}
                <Link href="/integrations/strava">Strava</Link>, and{" "}
                <Link href="/integrations/activity-files">activity files</Link>.
              </p>
            </div>

            <section
              id="connect"
              className="lp-signup-card"
              aria-labelledby="signup-card-heading"
            >
              <div className="lp-signup-head">
                <Dots />
                <span className="lp-paper-kicker">Sign up</span>
              </div>
              <h2 id="signup-card-heading" className="lp-signup-title">
                Create your zone2 account
              </h2>
              <p className="lp-signup-sub">
                Gmail, or email and password. A short setup flow helps you
                connect a wearable and pick your basics.
              </p>

              <div className="lp-signup-actions">
                <Link
                  href="/signup"
                  className="lp-btn lp-btn-primary lp-btn-block"
                >
                  Create an account
                  <ArrowRight
                    aria-hidden="true"
                    className="lp-btn-icon"
                    strokeWidth={1.75}
                  />
                </Link>
                <Link
                  href="/login"
                  className="lp-btn lp-btn-outline lp-btn-block"
                >
                  I already have an account
                </Link>
              </div>

              <ol className="lp-steps">
                {SIGNUP_STEPS.map((step, index) => (
                  <li key={step.title}>
                    <span className="lp-step-num" aria-hidden="true">
                      {index + 1}
                    </span>
                    <div>
                      <h3>{step.title}</h3>
                      <p>{step.body}</p>
                    </div>
                  </li>
                ))}
              </ol>

              <div className="lp-signup-sources">
                <p>
                  <strong>Works today:</strong> Garmin Connect, intervals.icu,
                  Strava automations, and activity upload.
                </p>
                <p>COROS, WHOOP, and Apple Health are on the way.</p>
              </div>
            </section>
          </div>
        </section>

        {/* Privacy: the trust statement, in four short columns. */}
        <section
          id="privacy"
          className="lp-privacy"
          aria-labelledby="privacy-heading"
        >
          <div className="lp-container">
            <h2 id="privacy-heading" className="lp-display-2">
              Your data stays yours.
            </h2>
            <p className="lp-privacy-lead">
              No analytics, no ads, no data brokers. Your account keeps only
              what the app needs to save your setup, progress, notes, and
              events.
            </p>

            <div className="lp-privacy-grid">
              {PRIVACY_POINTS.map((point) => (
                <div key={point.title} className="lp-privacy-item">
                  <h3>{point.title}</h3>
                  <p>{point.body}</p>
                </div>
              ))}
            </div>

            <div className="lp-privacy-foot">
              <Link href="/privacy" className="lp-btn lp-btn-outline">
                Read the privacy note
                <ArrowRight
                  aria-hidden="true"
                  className="lp-btn-icon"
                  strokeWidth={1.75}
                />
              </Link>
              <Link href="/security" className="lp-btn lp-btn-outline">
                How keys are stored
                <ArrowRight
                  aria-hidden="true"
                  className="lp-btn-icon"
                  strokeWidth={1.75}
                />
              </Link>
              <p>
                Background automation keeps an encrypted copy of your session
                token with your rules. An offline snapshot is optional and stays
                on your device.
              </p>
            </div>
          </div>
        </section>

        {/* Closing call to action: a near-black panel with the hare. */}
        <section className="lp-cta-wrap" aria-labelledby="cta-heading">
          <div className="lp-container">
            <div className="lp-cta">
              <div className="lp-cta-copy">
                <h2 id="cta-heading" className="lp-cta-title">
                  Bring your training week together.
                </h2>
                <p>
                  Create an account, or open the demo and look around first.
                </p>
                <div className="lp-actions">
                  <Link href="/signup" className="lp-btn lp-btn-invert">
                    Create your account
                    <ArrowRight
                      aria-hidden="true"
                      className="lp-btn-icon"
                      strokeWidth={1.75}
                    />
                  </Link>
                  <DemoButton className="lp-btn-ghost" />
                </div>
              </div>
              <Mascot
                pose="cheer"
                size={200}
                bare
                className="lp-cta-mascot"
              />
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-container">
          <div className="lp-footer-top">
            <div className="lp-footer-brand">
              <Link
                href="/"
                className="lp-brand lp-brand-dark"
                aria-label="zone2.fyi home"
              >
                {/* Fixed local icon, so the plain image element stays crisp. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/icons/brand-mark.png"
                  width={32}
                  height={32}
                  alt=""
                  draggable={false}
                />
                <span>zone2.fyi</span>
              </Link>
              <p>A calm, private home for the week behind every finish line.</p>
              <OwnerDetails className="lp-owner" />
            </div>

            <nav aria-label="Footer" className="lp-footer-cols">
              <div className="lp-footer-col lp-footer-col-wide">
                <h2>Inside the app</h2>
                <ul role="list">
                  {INSIDE_LINKS.map((link) => (
                    <li key={link.href}>
                      <FooterLinkItem {...link} />
                    </li>
                  ))}
                </ul>
              </div>
              <div className="lp-footer-col">
                <h2>Features</h2>
                <ul role="list">
                  {FOOTER_FEATURE_LINKS.map((link) => (
                    <li key={link.href}>
                      <FooterLinkItem {...link} />
                    </li>
                  ))}
                </ul>
              </div>
              <div className="lp-footer-col">
                <h2>Learn</h2>
                <ul role="list">
                  {FOOTER_LEARN_LINKS.map((link) => (
                    <li key={link.href}>
                      <FooterLinkItem {...link} />
                    </li>
                  ))}
                </ul>
              </div>
              <div className="lp-footer-col">
                <h2>Get started</h2>
                <ul role="list">
                  {FOOTER_STARTED_LINKS.map((link) => (
                    <li key={link.href}>
                      <FooterLinkItem {...link} />
                    </li>
                  ))}
                </ul>
              </div>
            </nav>
          </div>

          <section className="lp-legal" aria-labelledby="legal-heading">
            <div>
              <h2 id="legal-heading" className="lp-legal-title">
                Legal and data
              </h2>
              <p className="lp-legal-note">
                The policies, provider notes, and data credits that apply when
                you use zone2.fyi.
              </p>
            </div>
            <ul className="lp-legal-links" role="list">
              {LEGAL_LINKS.map((link) => (
                <li key={link.href}>
                  <FooterLegalItem {...link} />
                </li>
              ))}
            </ul>
          </section>

          <div className="lp-footer-bottom">
            <p>© 2026 zone2.fyi</p>
            <p>
              Independent app. Not affiliated with intervals.icu, TrainingPeaks,
              Strava, Garmin, or Final Surge.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
