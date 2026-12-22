import type { ReactNode } from "react";
import Link from "next/link";
import { Inter, JetBrains_Mono, Source_Serif_4 } from "next/font/google";
import {
  Activity,
  ArrowRight,
  CalendarDays,
  ChevronDown,
  ExternalLink,
  HeartPulse,
  MessagesSquare,
  Sparkles,
  TrendingUp,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import {
  AvailableSources,
  ComingSoonSources,
} from "@/components/connect/coming-soon-sources";
import { AuthDialogButton } from "@/components/marketing/auth-dialog-button";
import { DemoButton } from "@/components/marketing/demo-button";
import { Dots } from "@/components/marketing/dots";
import {
  INSIDE_LINKS,
  LEGAL_LINKS,
  type LandingLink,
} from "@/components/marketing/landing-links";
import { LandingNav } from "@/components/marketing/landing-nav";
import { HeroShots, TileShot } from "@/components/marketing/training-art";
import { cn } from "@/lib/utils";
import "./landing.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const sourceSerif = Source_Serif_4({
  subsets: ["latin"],
  variable: "--font-source-serif",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  display: "swap",
});

type FeaturedFeature = {
  id: string;
  icon: LucideIcon;
  category: string;
  title: string;
  body: string;
  specs: readonly (readonly [string, string])[];
  shot: { src: string; alt: string };
};

const FEATURED: readonly FeaturedFeature[] = [
  {
    id: "calendar",
    icon: CalendarDays,
    category: "Plan",
    title: "Calendar and planning",
    body: "Week, month, and agenda views hold planned workouts, races, notes, and finished sessions on one timeline. Drag a session to a new day when the week changes, or edit it from the calendar or any day sheet.",
    specs: [
      ["Views", "Week, month, agenda"],
      ["Reschedule", "Drag or menu"],
      ["Totals", "Time, distance, load"],
    ],
    shot: {
      src: "/screenshots/tile-calendar.webp",
      alt: "The demo calendar in week view: one colour-coded session card per day from Monday to Sunday, with daily wellness totals along the bottom.",
    },
  },
  {
    id: "fitness",
    icon: TrendingUp,
    category: "Understand",
    title: "Fitness, fatigue, and form",
    body: "A performance management chart tracks fitness (CTL), fatigue (ATL), and form (TSB) across any range from six weeks to all time. Plain-language form cards, ramp rate, and time in zones show what the load is doing.",
    specs: [
      ["Range", "6 weeks to all time"],
      ["Signals", "CTL, ATL, TSB"],
      ["Volume", "By week or month"],
    ],
    shot: {
      src: "/screenshots/tile-fitness.webp",
      alt: "Fitness and form for the demo athlete: fitness 41.5, fatigue 40.0, form +1.5, adaptive tips, and the fitness and form chart.",
    },
  },
  {
    id: "recovery",
    icon: HeartPulse,
    category: "Recover",
    title: "Recovery in context",
    body: "Add Garmin to see daily HRV, resting heart rate, sleep, weight, and readiness beside your training. Seven-day rolling averages help you compare how you recover with what the week asked for.",
    specs: [
      ["Source", "Garmin Connect"],
      ["Metrics", "HRV, sleep, RHR"],
      ["Empty data", "Stays hidden"],
    ],
    shot: {
      src: "/screenshots/tile-recovery.webp",
      alt: "Recovery for the demo athlete: sleep 8h 4m, HRV 59 ms, resting heart rate 51 bpm, steps 11,157, body battery 60, and stress 21, with a sleep and HRV chart.",
    },
  },
];

type RuledFeature = {
  id: string;
  icon: LucideIcon;
  category: string;
  title: string;
  body: string;
};

const RULED: readonly RuledFeature[] = [
  {
    id: "activities",
    icon: Activity,
    category: "Review",
    title: "Every session, in detail",
    body: "Search and filter your activity list, then open any session for synced power, heart-rate, pace, cadence, and elevation charts beside a route map, lap table, zones, and splits. Upload FIT, TCX, GPX, or ZIP files and add manual sessions.",
  },
  {
    id: "ai",
    icon: Sparkles,
    category: "Ask",
    title: "An assistant that knows your week",
    body: "Connect your own AI provider and ask about recent activities, wellness, and planned events. Answers stream live and you can stop them at any time. Optional Garmin MCP tools can prepare workouts; nothing is sent to Garmin until you confirm it.",
  },
  {
    id: "messages",
    icon: MessagesSquare,
    category: "Share",
    title: "Chat with your crew",
    body: "Chat with your crew in Zone2 Group, hosted by zone2.fyi, or open your intervals.icu chats. Create a group, add people by their public ID or by public name, start chats, reply, and keep unread counts in step.",
  },
  {
    id: "tools",
    icon: Wrench,
    category: "Test",
    title: "Tools for the next block",
    body: "Inspect training zones by sport, compare power and pace curves with the previous period, and predict 5K through marathon times with a Riegel race predictor built from recent best efforts.",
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

const PRIVACY_POINTS = [
  {
    title: "Account and backend sync",
    body: "Your zone2 account saves Progress, Athlete Brain, Automation, settings, and added calendar events in Supabase with row-level security. Passwords are stored only as scrypt hashes, never as plain text.",
  },
  {
    title: "No trackers or ads",
    body: "No analytics scripts, no third-party pixels, no ad slots. Display preferences stay in your browser and sync to your account when backend sync is on.",
  },
  {
    title: "Wearable keys stay with you",
    body: "Garmin, intervals.icu, Strava, and AI keys stay out of your synced account data. They live in an AES-encrypted, httpOnly session cookie for this browser and expire after 30 days or when you sign out. Background automation keeps an encrypted session copy with your rules.",
  },
  {
    title: "Findable on your terms",
    body: "Your public ID is in the account menu and Settings. People can find you in Messages by display name only when you turn on name search. Your email is never shown in Messages.",
  },
] as const;

type FooterLink = { href: string; label: string };

const FOOTER_SECTIONS: readonly {
  title: string;
  links: readonly FooterLink[];
}[] =
  [
    {
      title: "Inside the app",
      links: INSIDE_LINKS,
    },
    {
      title: "Learn",
      links: [
        { href: "/blog", label: "Training blog" },
        { href: "/compare", label: "Compare tools" },
        { href: "/compare/intervals-icu", label: "vs intervals.icu" },
        { href: "/compare/trainingpeaks", label: "vs TrainingPeaks" },
      ],
    },
    {
      title: "Get started",
      links: [
        { href: "#connect", label: "Create an account" },
        { href: "#privacy", label: "Privacy by design" },
        { href: "/calendar", label: "Open the app" },
      ],
    },
  ];


function FooterLinkItem({ href, label }: FooterLink) {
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
        className="lp-legal-link"
        target="_blank"
        rel="noopener noreferrer"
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

function Eyebrow({
  icon: Icon,
  children,
}: {
  icon: LucideIcon;
  children: ReactNode;
}) {
  return (
    <p className="lp-meta">
      <span className="lp-meta-icon" aria-hidden="true">
        <Icon strokeWidth={1.75} />
      </span>
      <span>{children}</span>
    </p>
  );
}

export function LandingPage() {
  return (
    <div
      className={cn(
        "lp",
        inter.variable,
        sourceSerif.variable,
        jetbrainsMono.variable,
      )}
    >
      <a className="lp-skip" href="#main">
        Skip to main content
      </a>

      <LandingNav />

      <main id="main">
        {/* Hero statement: bold sans lead flowing into a serif sentence. */}
        <section className="lp-hero" aria-labelledby="page-heading">
          <div className="lp-container">
            <h1 id="page-heading" className="lp-statement">
              <span className="lp-statement-sans">
                A week of training, in one calm place.
              </span>{" "}
              <span className="lp-statement-serif">
                Every session, every rest day, and every trend from Garmin
                Connect and intervals.icu, read at your own tempo.
              </span>
            </h1>
          </div>
        </section>

        {/* Dark hero band: real demo screenshots are the bold moment. */}
        <section
          className="lp-dark lp-hero-band"
          aria-labelledby="week-heading"
        >
          <div className="lp-container">
            <div className="lp-hero-top">
              <h2 id="week-heading" className="lp-display">
                One week,
                <br />
                <span className="lp-display-indent">at your tempo.</span>
              </h2>
              <div className="lp-hero-aside">
                <p>
                  Plan the days, open any session, and check your form before
                  the next block. Create your zone2 account, connect a wearable
                  when you are ready, or look around with a sample athlete
                  first.
                </p>
                <div className="lp-hero-actions">
                  <AuthDialogButton
                    mode="signup"
                    className="lp-btn lp-btn-graphite"
                  >
                    Sign up
                  </AuthDialogButton>
                  <DemoButton />
                </div>
              </div>
            </div>

            <HeroShots />
          </div>
        </section>

        {/* Inside the app: ruled columns, no boxes. */}
        <section
          id="inside"
          className="lp-features"
          aria-labelledby="inside-heading"
        >
          <div className="lp-container">
            <p className="lp-count-bar">
              <strong>7 parts</strong>
              <span>Monday to Sunday</span>
            </p>

            <div className="lp-section-head">
              <h2 id="inside-heading" className="lp-heading-xl">
                Everything the week asks for.
              </h2>
              <p className="lp-lead">
                zone2.fyi is more than a calendar. Planning, session analysis,
                fitness and recovery trends, training tools, and an optional AI
                assistant share one quiet workspace for endurance athletes.
              </p>
            </div>

            <div className="lp-tiles">
              {FEATURED.map(({ id, icon, category, title, body, specs, shot }) => (
                <article key={id} id={id} className="lp-tile">
                  <Eyebrow icon={icon}>{category}</Eyebrow>
                  <TileShot {...shot} />
                  <h3 className="lp-heading-sm">{title}</h3>
                  <p className="lp-body-sm">{body}</p>
                  <dl className="lp-spec-rows">
                    {specs.map(([label, value]) => (
                      <div key={label} className="lp-spec-row">
                        <dt>{label}</dt>
                        <dd>{value}</dd>
                      </div>
                    ))}
                  </dl>
                </article>
              ))}
            </div>

            <div className="lp-ruled-grid">
              {RULED.map(({ id, icon, category, title, body }) => (
                <article key={id} id={id} className="lp-ruled-col">
                  <Eyebrow icon={icon}>{category}</Eyebrow>
                  <h3>{title}</h3>
                  <p className="lp-body-sm">{body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Connect: editorial intro beside the oat announcement card. */}
        <section
          id="connect-section"
          className="lp-connect"
          aria-labelledby="connect-intro-heading"
        >
          <div className="lp-container">
            <div className="lp-connect-grid">
              <div className="lp-connect-intro">
                <h2
                  id="connect-intro-heading"
                  className="lp-statement lp-statement-md"
                >
                  <span className="lp-statement-sans">Start with a zone2 account,</span>{" "}
                  <span className="lp-statement-serif">
                    then connect Garmin or intervals.icu whenever you want the
                    full plan beside your recovery.
                  </span>
                </h2>
                <p className="lp-body-serif">
                  Sign up with email and password. Wearable keys stay in the
                  encrypted cookie for this browser unless you turn on
                  background automation, which keeps an encrypted session copy
                  with your rules. Your account saves Progress, Athlete Brain,
                  Automation, settings, and added calendar events in the
                  backend.
                </p>

                <div className="lp-spec-links">
                  {SOURCE_LINKS.map((link) => (
                    <a
                      key={link.href}
                      className="lp-spec-link"
                      href={link.href}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <span className="lp-spec-link-label">{link.label}</span>
                      <span className="lp-spec-link-value">{link.value}</span>
                      <ExternalLink
                        aria-hidden="true"
                        className="lp-spec-link-icon"
                        strokeWidth={1.75}
                      />
                      <span className="lp-sr"> (opens in a new tab)</span>
                    </a>
                  ))}
                  <div className="lp-spec-link lp-spec-link-static">
                    <span className="lp-spec-link-label">
                      AI provider key
                    </span>
                    <span className="lp-spec-link-value">
                      Optional. Bring your own.
                    </span>
                  </div>
                </div>

                <p className="lp-note">
                  A public ID in every account. No analytics, ads, or
                  third-party trackers.{" "}
                  <Link href="/privacy">Read the privacy note</Link>.
                </p>
              </div>

              <section
                id="connect"
                className="lp-card lp-connect-card"
                aria-labelledby="connect-heading"
              >
                <div className="lp-card-head">
                  <Dots />
                  <span className="lp-paper-kicker">Sign up</span>
                </div>
                <h2 id="connect-heading" className="lp-card-heading">
                  Create your zone2 account
                </h2>
                <p className="lp-card-sub">
                  Sign up with email and password. You get a public ID right
                  away, then a short setup flow helps you connect a wearable
                  and choose your main settings. Gmail sign-in is coming soon.
                </p>

                <div className="lp-auth-actions">
                  <AuthDialogButton
                    mode="signup"
                    className="lp-btn lp-btn-graphite lp-btn-block"
                  >
                    Sign up with email
                    <ArrowRight
                      aria-hidden="true"
                      className="lp-btn-icon"
                      strokeWidth={1.75}
                    />
                  </AuthDialogButton>
                  <AuthDialogButton
                    mode="login"
                    className="lp-btn lp-btn-outline lp-btn-block"
                  >
                    I already have an account
                  </AuthDialogButton>
                </div>

                <ol className="lp-steps">
                  <li>
                    <span className="lp-step-num" aria-hidden="true">
                      1
                    </span>
                    <div>
                      <h3>Create your account</h3>
                      <p>Email and password. Gmail is greyed out for now.</p>
                    </div>
                  </li>
                  <li>
                    <span className="lp-step-num" aria-hidden="true">
                      2
                    </span>
                    <div>
                      <h3>Find your public ID</h3>
                      <p>
                        Open the account menu or Settings to copy it. Share it
                        in Messages, or let people find you by your display
                        name when you turn on name search.
                      </p>
                    </div>
                  </li>
                  <li>
                    <span className="lp-step-num" aria-hidden="true">
                      3
                    </span>
                    <div>
                      <h3>Connect a wearable</h3>
                      <p>
                        Add intervals.icu or Garmin during setup, or connect
                        Strava and more later in Settings. Keys stay in the
                        encrypted session cookie for this browser. Background
                        automation keeps an encrypted copy with your rules.
                      </p>
                    </div>
                  </li>
                </ol>

                <div className="lp-card-sources">
                  <AvailableSources id="start-available" />
                  <ComingSoonSources id="start-coming-soon" />
                </div>
              </section>
            </div>
          </div>
        </section>

        {/* Privacy: dark ruled columns, matching the footer band. */}
        <section
          id="privacy"
          className="lp-dark lp-privacy"
          aria-labelledby="privacy-heading"
        >
          <div className="lp-container">
            <h2
              id="privacy-heading"
              className="lp-statement lp-statement-on-dark"
            >
              <span className="lp-statement-sans">Your data stays yours.</span>{" "}
              <span className="lp-statement-serif">
                No analytics, no ads, no data brokers. Your account keeps only
                what the app needs to save your setup, progress, and events.
              </span>
            </h2>

            <div className="lp-problems">
              {PRIVACY_POINTS.map((point) => (
                <div key={point.title} className="lp-problem">
                  <h3>{point.title}</h3>
                  <p>{point.body}</p>
                </div>
              ))}
            </div>

            <div className="lp-privacy-foot">
              <Link
                href="/privacy"
                className="lp-btn lp-btn-small lp-btn-dark"
              >
                Read the privacy note
                <ArrowRight
                  aria-hidden="true"
                  className="lp-btn-icon"
                  strokeWidth={1.75}
                />
              </Link>
              <p>
                Wearable keys stay in the encrypted session cookie, not in
                your synced account data. Background automation keeps an
                encrypted session copy with your rules. An offline snapshot is
                optional and stays on your device.
              </p>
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
            </div>

            <nav aria-label="Footer" className="lp-footer-acc">
              {FOOTER_SECTIONS.map((section) => (
                <details key={section.title}>
                  <summary>
                    <span>{section.title}</span>
                    <ChevronDown aria-hidden="true" strokeWidth={1.75} />
                  </summary>
                  <ul className="lp-footer-links">
                    {section.links.map((link) => (
                      <li key={link.href}>
                        <FooterLinkItem {...link} />
                      </li>
                    ))}
                  </ul>
                </details>
              ))}
            </nav>
          </div>

          <section className="lp-footer-legal" aria-labelledby="legal-heading">
            <div className="lp-legal-head">
              <h2 id="legal-heading" className="lp-legal-title">
                Legal &amp; privacy
              </h2>
              <p className="lp-legal-note">
                Plain-English policies for your data, keys, cookies, and the
                rules of use.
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
