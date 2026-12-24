import Link from "next/link";

const FOOTER_COLUMNS = [
  {
    title: "Product",
    links: [
      { href: "/features", label: "All features" },
      { href: "/features/training-calendar", label: "Training calendar" },
      { href: "/features/fitness-fatigue-form", label: "Fitness, fatigue, and form" },
      { href: "/features/recovery-tracking", label: "Recovery tracking" },
      { href: "/features/ai-coach", label: "AI Coach" },
      { href: "/integrations", label: "Integrations" },
    ],
  },
  {
    title: "For",
    links: [
      { href: "/for/runners", label: "Runners" },
      { href: "/for/cyclists", label: "Cyclists" },
      { href: "/for/triathletes", label: "Triathletes" },
      { href: "/for/coaches", label: "Coaches" },
    ],
  },
  {
    title: "Learn",
    links: [
      { href: "/blog", label: "Training blog" },
      { href: "/compare", label: "All comparisons" },
      { href: "/glossary", label: "Training glossary" },
      {
        href: "/blog/how-to-find-zone-2-heart-rate",
        label: "Find your zone 2 heart rate",
      },
      {
        href: "/blog/how-to-read-fitness-fatigue-and-form",
        label: "Read fitness, fatigue, and form",
      },
    ],
  },
  {
    title: "Compare",
    links: [
      { href: "/compare/intervals-icu", label: "vs intervals.icu" },
      { href: "/compare/trainingpeaks", label: "vs TrainingPeaks" },
      { href: "/compare/strava", label: "vs Strava" },
      { href: "/compare/garmin-connect", label: "vs Garmin Connect" },
      { href: "/compare/final-surge", label: "vs Final Surge" },
    ],
  },
  {
    title: "zone2.fyi",
    links: [
      { href: "/#inside", label: "Inside the app" },
      { href: "/#connect", label: "Create an account" },
      { href: "/privacy", label: "Privacy" },
      { href: "/terms", label: "Terms" },
      { href: "/security", label: "Security" },
    ],
  },
] as const;

export function ContentFooter() {
  return (
    <footer className="lp-footer">
      <div className="lp-container">
        <div className="ed-footer-top">
          <div className="ed-footer-brand">
            <Link
              href="/"
              className="lp-brand lp-brand-dark"
              aria-label="zone2.fyi home"
            >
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

          <nav aria-label="Footer" className="ed-footer-cols">
            {FOOTER_COLUMNS.map((column) => (
              <div key={column.title}>
                <h2 className="ed-footer-title">{column.title}</h2>
                <ul className="ed-footer-list">
                  {column.links.map((link) => (
                    <li key={link.href}>
                      <Link href={link.href}>{link.label}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="lp-footer-bottom">
          <p>© 2026 zone2.fyi</p>
          <p>
            Independent app. Not affiliated with intervals.icu, TrainingPeaks,
            Strava, Garmin, or Final Surge.
          </p>
        </div>
      </div>
    </footer>
  );
}
