import type { ReactNode } from "react";
import Link from "next/link";
import { Inter, JetBrains_Mono, Source_Serif_4 } from "next/font/google";
import { ArrowRight, ChevronDown, ExternalLink } from "lucide-react";
import {
  AvailableSources,
  ComingSoonSources,
} from "@/components/connect/coming-soon-sources";
import { ConnectForm } from "@/components/connect/connect-form";
import { DemoButton } from "@/components/marketing/demo-button";
import { Dots } from "@/components/marketing/dots";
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
  category: string;
  title: string;
  body: string;
  specs: readonly (readonly [string, string])[];
  shot: { src: string; alt: string };
};

const FEATURED: readonly FeaturedFeature[] = [
  {
    id: "calendar",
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
  category: string;
  title: string;
  body: string;
};

const RULED: readonly RuledFeature[] = [
  {
    id: "activities",
    category: "Review",
    title: "Every session, in detail",
    body: "Search and filter your activity list, then open any session for synced power, heart-rate, pace, cadence, and elevation charts beside a route map, lap table, zones, and splits. Upload FIT, TCX, GPX, or ZIP files and add manual sessions.",
  },
  {
    id: "ai",
    category: "Ask",
    title: "An assistant that knows your week",
    body: "Connect your own AI provider and ask about recent activities, wellness, and planned events. Answers stream live and you can stop them at any time. Optional Garmin MCP tools can prepare workouts; nothing is sent to Garmin until you confirm it.",
  },
  {
    id: "messages",
    category: "Share",
    title: "Chat with your crew",
    body: "Chat with your crew in Mytempo Group, hosted by mytempo.me, or open your intervals.icu chats. Create a group, add athletes by follow or athlete ID, start chats, reply, and keep unread counts in step.",
  },
  {
    id: "tools",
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
    title: "No training database",
    body: "Activities and wellness data are requested fresh from Garmin and intervals.icu for each view. There is no server-side copy of your training.",
  },
  {
    title: "No trackers or ads",
    body: "No analytics scripts, no third-party pixels, no ad slots. Display preferences stay in your browser on this device.",
  },
  {
    title: "Encrypted session cookie",
    body: "Keys stay server-side in an AES-encrypted, httpOnly cookie. It expires after 30 days or when you sign out.",
  },
  {
    title: "Group chat only",
    body: "Mytempo Group is the one optional server store. It keeps group names, athlete IDs, and messages in Supabase with row-level security.",
  },
] as const;

type FooterLink = { href: string; label: string };

const FOOTER_SECTIONS: readonly { title: string; links: readonly FooterLink[] }[] =
  [
    {
      title: "Inside the app",
      links: [
        { href: "#calendar", label: "Calendar and planning" },
        { href: "#activities", label: "Activities" },
        { href: "#fitness", label: "Fitness, fatigue, and form" },
        { href: "#recovery", label: "Recovery in context" },
        { href: "#ai", label: "AI assistant" },
        { href: "#messages", label: "Messages" },
        { href: "#tools", label: "Tools" },
      ],
    },
    {
      title: "Get started",
      links: [
        { href: "#connect", label: "Connect Garmin" },
        { href: "#privacy", label: "Privacy by design" },
        { href: "/calendar", label: "Open the app" },
      ],
    },
  ];

type LegalLink = { href: string; label: string; external?: boolean };

// Every link resolves to a real policy page or a titled section on one.
const LEGAL_LINKS: readonly LegalLink[] = [
  { href: "/privacy", label: "Privacy policy" },
  { href: "/cookies", label: "Cookie policy" },
  { href: "/terms", label: "Terms of use" },
  { href: "/security", label: "Security" },
  {
    href: "/privacy#what-mytempo-me-does-not-do",
    label: "What mytempo.me does not do",
  },
  {
    href: "/privacy#garmin-and-other-providers",
    label: "Garmin and other providers",
  },
  {
    href: "/privacy#ai-assistant-optional",
    label: "AI assistant and your data",
  },
  {
    href: "/terms#no-medical-or-coaching-advice",
    label: "No medical or coaching advice",
  },
  { href: "/cookies#managing-cookies", label: "Managing cookies" },
  {
    href: "/security#keys-stay-on-the-server",
    label: "How keys are stored",
  },
  {
    href: "https://www.openstreetmap.org/copyright",
    label: "OpenStreetMap attribution",
    external: true,
  },
];

function FooterLinkItem({ href, label }: FooterLink) {
  if (href.startsWith("#")) {
    return <a href={href}>{label}</a>;
  }
  return <Link href={href}>{label}</Link>;
}

function FooterLegalItem({ href, label, external }: LegalLink) {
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

function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <p className="lp-meta">
      <Dots />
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
                  the next block. Connect Garmin, add intervals.icu, or look
                  around with a sample athlete first.
                </p>
                <div className="lp-hero-actions">
                  <DemoButton />
                  <a className="lp-btn lp-btn-graphite" href="#connect">
                    Connect Garmin
                  </a>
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
                mytempo.me is more than a calendar. Planning, session analysis,
                fitness and recovery trends, training tools, and an optional AI
                assistant share one quiet workspace for endurance athletes.
              </p>
            </div>

            <div className="lp-tiles">
              {FEATURED.map(({ id, category, title, body, specs, shot }) => (
                <article key={id} id={id} className="lp-tile">
                  <Eyebrow>{category}</Eyebrow>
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
              {RULED.map(({ id, category, title, body }) => (
                <article key={id} id={id} className="lp-ruled-col">
                  <Eyebrow>{category}</Eyebrow>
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
                  <span className="lp-statement-sans">Start with Garmin,</span>{" "}
                  <span className="lp-statement-serif">
                    then add intervals.icu whenever you want the full plan
                    beside your recovery.
                  </span>
                </h2>
                <p className="lp-body-serif">
                  Your keys are checked once, then held in an encrypted cookie
                  on this device. Nothing is saved to a training database.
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
                  No training database. No analytics, ads, or third-party
                  trackers.{" "}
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
                  <span className="lp-paper-kicker">Connect</span>
                </div>
                <h2 id="connect-heading" className="lp-card-heading">
                  Connect an account
                </h2>
                <p className="lp-card-sub">
                  Garmin is the default. Switch to intervals.icu, or choose
                  Both for recovery beside load. Keys are checked before a
                  session starts.
                </p>

                <ConnectForm />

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
                No training database, no analytics, no ads. Your browser asks
                Garmin and intervals.icu for fresh data each time.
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
                Everything else runs without a mytempo.me account. An offline
                snapshot is optional and stays on your device.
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
                aria-label="mytempo.me home"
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
                <span>mytempo.me</span>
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
            <p>© 2026 mytempo.me</p>
            <p>Independent app. Not affiliated with intervals.icu or Garmin.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
