import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Breadcrumbs } from "@/components/content/content-blocks";
import { JsonLd } from "@/components/content/json-ld";
import {
  getFeaturedArticle,
  getLatestArticles,
} from "@/lib/content/blog";
import { collectionSchema } from "@/lib/content/schema";
import {
  CONTENT_UPDATED,
  formatContentDate,
  readingTimeLabel,
  SITE_URL,
} from "@/lib/content/site";

const title = "Training blog: zone 2, fitness, and recovery guides";
const description =
  "Plain-English endurance training guides: find zone 2, read fitness and fatigue, plan a balanced week, and understand your training data.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/blog" },
  openGraph: {
    type: "website",
    siteName: "zone2.fyi",
    title: `${title} · zone2.fyi`,
    description,
    url: "/blog",
  },
  twitter: {
    card: "summary",
    title: `${title} · zone2.fyi`,
    description,
  },
};

const START_HERE = [
  {
    href: "/blog/how-to-find-zone-2-heart-rate",
    title: "Find your zone 2 heart rate",
    note: "Talk test, field tests, and common mistakes.",
  },
  {
    href: "/blog/how-to-read-fitness-fatigue-and-form",
    title: "Read fitness, fatigue, and form",
    note: "What CTL, ATL, and TSB mean each week.",
  },
  {
    href: "/blog/sync-garmin-coros-wahoo-zwift-to-one-calendar",
    title: "Sync your watch and indoor apps",
    note: "One calendar for Garmin, COROS, Wahoo, and Zwift.",
  },
] as const;

export default function BlogIndexPage() {
  const featured = getFeaturedArticle();
  const latest = getLatestArticles();
  const rest = latest.filter((article) => article.slug !== featured.slug);

  return (
    <main id="main" className="ed-main">
      <JsonLd
        data={collectionSchema({
          title,
          description,
          path: "/blog",
          items: latest.map((article) => ({
            name: article.title,
            path: `/blog/${article.slug}`,
          })),
        })}
      />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            {
              "@type": "ListItem",
              position: 1,
              name: "Home",
              item: SITE_URL,
            },
            {
              "@type": "ListItem",
              position: 2,
              name: "Blog",
              item: `${SITE_URL}/blog`,
            },
          ],
        }}
      />

      <section className="ed-index-hero">
        <div className="lp-container">
          <Breadcrumbs items={[{ href: "/", label: "Home" }, { label: "Blog" }]} />
          <div className="ed-index-hero-grid">
            <div>
              <p className="ed-eyebrow">Training notes</p>
              <h1 className="ed-title">Read your training. Plan a better week.</h1>
              <p className="ed-lede">
                Practical, plain-English guides for endurance athletes. Learn
                how to find easy effort, read your data, build a week you can
                repeat, and use your watch without letting it run your life.
              </p>
              <div className="ed-hero-actions">
                <Link
                  href="/blog/how-to-find-zone-2-heart-rate"
                  className="ed-btn"
                >
                  Start with zone 2
                  <ArrowRight aria-hidden="true" strokeWidth={1.9} />
                </Link>
                <Link href="/compare" className="ed-btn ed-btn-quiet">
                  Compare training tools
                </Link>
              </div>
            </div>

            <aside className="ed-start-card" aria-label="Start here">
              <p className="ed-aside-label">Start here</p>
              <ol className="ed-start-list">
                {START_HERE.map((item, index) => (
                  <li key={item.href}>
                    <Link href={item.href}>
                      <span aria-hidden="true">{index + 1}</span>
                      <span>
                        <strong>{item.title}</strong>
                        <small>{item.note}</small>
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            </aside>
          </div>
        </div>
      </section>

      <section className="lp-container ed-section" aria-labelledby="latest-heading">
        <div className="ed-section-head">
          <h2 id="latest-heading" className="ed-section-title">
            Latest guides
          </h2>
          <p>
            Written for the athlete who wants a clear answer and a useful next
            step. Updated {formatContentDate(CONTENT_UPDATED)}.
          </p>
        </div>

        <div className="ed-index-grid">
          <article className="ed-feature-card">
            <p className="ed-card-meta">
              <span>{featured.category}</span>
              <span>{formatContentDate(featured.publishedAt)}</span>
              <span>{readingTimeLabel(featured.readingMinutes)}</span>
            </p>
            <h3 className="ed-feature-title">
              <Link href={`/blog/${featured.slug}`}>{featured.title}</Link>
            </h3>
            <p className="ed-feature-excerpt">{featured.excerpt}</p>
            <Link
              href={`/blog/${featured.slug}`}
              className="ed-read-more"
              aria-label={`Read ${featured.title}`}
            >
              Read the guide
              <ArrowRight aria-hidden="true" size={15} strokeWidth={1.9} />
            </Link>
          </article>

          <div className="ed-post-list">
            {rest.map((article) => (
              <article key={article.slug} className="ed-post-row">
                <p className="ed-card-meta">
                  <span>{article.category}</span>
                  <span>{formatContentDate(article.publishedAt)}</span>
                  <span>{readingTimeLabel(article.readingMinutes)}</span>
                </p>
                <h3 className="ed-post-title">
                  <Link href={`/blog/${article.slug}`}>{article.title}</Link>
                </h3>
                <p className="ed-post-excerpt">{article.excerpt}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="lp-container ed-section-rule" aria-labelledby="blog-compare-heading">
        <div className="ed-compare-promo">
          <div>
            <h2 id="blog-compare-heading">Choosing a training dashboard?</h2>
            <p>
              See how zone2.fyi compares with intervals.icu, TrainingPeaks,
              Strava, Garmin Connect, and Final Surge. Each page covers price,
              planning, analysis, and who each tool fits best.
            </p>
            <Link href="/compare" className="ed-btn">
              See all comparisons
              <ArrowRight aria-hidden="true" strokeWidth={1.9} />
            </Link>
          </div>
          <div className="ed-promo-links">
            <Link href="/compare/intervals-icu">
              <span>zone2.fyi vs intervals.icu</span>
              <span>Read</span>
            </Link>
            <Link href="/compare/trainingpeaks">
              <span>zone2.fyi vs TrainingPeaks</span>
              <span>Read</span>
            </Link>
            <Link href="/compare/strava">
              <span>zone2.fyi vs Strava</span>
              <span>Read</span>
            </Link>
            <Link href="/compare/garmin-connect">
              <span>zone2.fyi vs Garmin Connect</span>
              <span>Read</span>
            </Link>
            <Link href="/compare/final-surge">
              <span>zone2.fyi vs Final Surge</span>
              <span>Read</span>
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
