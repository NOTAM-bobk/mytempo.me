import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Breadcrumbs } from "@/components/content/content-blocks";
import { JsonLd } from "@/components/content/json-ld";
import { COMPARISONS } from "@/lib/content/comparisons";
import { collectionSchema } from "@/lib/content/schema";
import { CONTENT_UPDATED, formatContentDate } from "@/lib/content/site";

const title = "Compare zone2.fyi with intervals.icu, TrainingPeaks, and more";
const description =
  "Fair comparisons of zone2.fyi with intervals.icu, TrainingPeaks, Strava, Garmin Connect, and Final Surge: price, planning, analysis, and best fit.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/compare" },
  openGraph: {
    type: "website",
    siteName: "zone2.fyi",
    title: `${title} · zone2.fyi`,
    description,
    url: "/compare",
  },
  twitter: {
    card: "summary",
    title: `${title} · zone2.fyi`,
    description,
  },
};

const QUICK_PICKS = [
  {
    href: "/compare/intervals-icu",
    title: "Want deep data?",
    note: "intervals.icu is hard to beat for charts and power curves.",
  },
  {
    href: "/compare/trainingpeaks",
    title: "Work with a coach?",
    note: "TrainingPeaks has the largest coaching ecosystem.",
  },
  {
    href: "/compare/strava",
    title: "Love segments and kudos?",
    note: "Strava is the social home. zone2.fyi is the training home.",
  },
  {
    href: "/compare/garmin-connect",
    title: "Wear a Garmin watch?",
    note: "Keep Connect for device health, use zone2.fyi for the week.",
  },
  {
    href: "/compare/final-surge",
    title: "On a coached team?",
    note: "Final Surge shines for coaches, plans, and injury tracking.",
  },
] as const;

const CHOOSE_GUIDE = [
  {
    title: "Pick zone2.fyi for a calm week",
    body: "You coach yourself, want a clear calendar and activity review, and like seeing fitness, fatigue, form, and Garmin recovery in one private place.",
  },
  {
    title: "Keep your deep analysis tool",
    body: "interval.icu and TrainingPeaks go deeper on power curves, custom charts, plans, and coaching. zone2.fyi can sit on top of intervals.icu or beside them.",
  },
  {
    title: "Keep the social app",
    body: "Strava is still the best place for segments, routes, and friends. Connect it to zone2.fyi if you want automation rules to edit new activities.",
  },
] as const;

export default function CompareIndexPage() {
  return (
    <main id="main" className="ed-main">
      <JsonLd
        data={collectionSchema({
          title,
          description,
          path: "/compare",
          items: COMPARISONS.map((comparison) => ({
            name: `zone2.fyi vs ${comparison.competitor}`,
            path: `/compare/${comparison.slug}`,
          })),
        })}
      />

      <section className="ed-index-hero">
        <div className="lp-container">
          <Breadcrumbs
            items={[{ href: "/", label: "Home" }, { label: "Compare" }]}
          />
          <div className="ed-index-hero-grid">
            <div>
              <p className="ed-eyebrow">Comparisons</p>
              <h1 className="ed-title">
                Put zone2.fyi next to the tools you use.
              </h1>
              <p className="ed-lede">
                No tool does everything. These plain-English comparisons cover
                where zone2.fyi fits beside intervals.icu, TrainingPeaks,
                Strava, Garmin Connect, and Final Surge. We note where each
                competitor is stronger, too.
              </p>
              <div className="ed-hero-actions">
                <Link href="/compare/intervals-icu" className="ed-btn">
                  Start with intervals.icu
                  <ArrowRight aria-hidden="true" strokeWidth={1.9} />
                </Link>
                <Link href="/blog" className="ed-btn ed-btn-quiet">
                  Read the training blog
                </Link>
              </div>
            </div>

            <aside className="ed-start-card" aria-label="Quick picks">
              <p className="ed-aside-label">Quick picks</p>
              <ul className="ed-pick-list">
                {QUICK_PICKS.map((pick, index) => (
                  <li key={pick.href}>
                    <Link href={pick.href}>
                      <span aria-hidden="true">{index + 1}</span>
                      <span>
                        <strong>{pick.title}</strong>
                        <small>{pick.note}</small>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </aside>
          </div>
        </div>
      </section>

      <section
        className="lp-container ed-section"
        aria-labelledby="all-comparisons-heading"
      >
        <div className="ed-section-head">
          <h2 id="all-comparisons-heading" className="ed-section-title">
            All comparisons
          </h2>
          <p>
            Features and prices checked {formatContentDate(CONTENT_UPDATED)}.
            Always confirm current details on each vendor&apos;s site.
          </p>
        </div>

        <div className="ed-compare-grid">
          {COMPARISONS.map((comparison) => (
            <article key={comparison.slug} className="ed-compare-card">
              <p className="ed-card-meta">
                <span>Comparison</span>
                <span>{formatContentDate(comparison.updatedAt)}</span>
              </p>
              <h3>
                <Link href={`/compare/${comparison.slug}`}>
                  {comparison.title}
                </Link>
              </h3>
              <p className="ed-compare-desc">{comparison.description}</p>
              <Link
                href={`/compare/${comparison.slug}`}
                className="ed-read-more"
                aria-label={`Compare zone2.fyi and ${comparison.competitor}`}
              >
                Read the comparison
                <ArrowRight aria-hidden="true" size={15} strokeWidth={1.9} />
              </Link>
            </article>
          ))}
        </div>
      </section>

      <section
        className="lp-container ed-section-rule"
        aria-labelledby="how-to-choose-heading"
      >
        <div className="ed-section-head">
          <h2 id="how-to-choose-heading" className="ed-section-title">
            How to choose without switching everything
          </h2>
        </div>
        <div className="ed-choose-grid">
          {CHOOSE_GUIDE.map((item) => (
            <div key={item.title}>
              <h3>{item.title}</h3>
              <p>{item.body}</p>
            </div>
          ))}
        </div>
        <p className="mt-8 max-w-[64ch] text-[14px] leading-relaxed text-[var(--lp-muted)]">
          zone2.fyi is independent and is not affiliated with or endorsed by
          intervals.icu, TrainingPeaks, Strava, Garmin, or Final Surge. Product
          names and marks belong to their owners.
        </p>
      </section>
    </main>
  );
}
