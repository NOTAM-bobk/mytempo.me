import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { AuthDialogButton } from "@/components/marketing/auth-dialog-button";
import {
  Breadcrumbs,
  FaqList,
} from "@/components/content/content-blocks";
import { JsonLd } from "@/components/content/json-ld";
import { RichText } from "@/components/content/rich-text";
import { getArticlesBySlugs } from "@/lib/content/blog";
import {
  COMPARISONS,
  getComparison,
} from "@/lib/content/comparisons";
import {
  breadcrumbSchema,
  comparisonSchema,
  faqSchema,
} from "@/lib/content/schema";
import { formatContentDate, readingTimeLabel } from "@/lib/content/site";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const comparison = getComparison(slug);
  if (!comparison) return { title: "Comparison not found" };
  const url = `/compare/${comparison.slug}`;
  return {
    title: comparison.title,
    description: comparison.description,
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      siteName: "zone2.fyi",
      title: `${comparison.title} · zone2.fyi`,
      description: comparison.description,
      url,
      publishedTime: comparison.publishedAt,
      modifiedTime: comparison.updatedAt,
    },
    twitter: {
      card: "summary",
      title: `${comparison.title} · zone2.fyi`,
      description: comparison.description,
    },
  };
}

export default async function ComparisonPage({ params }: PageProps) {
  const { slug } = await params;
  const comparison = getComparison(slug);
  if (!comparison) notFound();

  const relatedComparisons = comparison.relatedComparisons
    .map((item) => COMPARISONS.find((entry) => entry.slug === item))
    .filter((item): item is (typeof COMPARISONS)[number] => Boolean(item));
  const relatedArticles = getArticlesBySlugs(comparison.relatedArticles);
  const breadcrumbs = [
    { href: "/", label: "Home" },
    { href: "/compare", label: "Compare" },
    { label: `zone2.fyi vs ${comparison.shortName}` },
  ];

  return (
    <main id="main" className="ed-main">
      <JsonLd data={comparisonSchema(comparison)} />
      <JsonLd data={breadcrumbSchema(breadcrumbs)} />
      <JsonLd data={faqSchema(comparison.faqs)} />

      <article>
        <header className="lp-container ed-article-head">
          <Breadcrumbs items={breadcrumbs} />
          <p className="ed-eyebrow">Comparison</p>
          <h1 className="ed-article-title">{comparison.title}</h1>
          <p className="ed-article-dek">{comparison.description}</p>
          <div className="ed-article-meta">
            <span>By zone2.fyi</span>
            <span>Updated {formatContentDate(comparison.updatedAt)}</span>
            <span>Independent comparison</span>
          </div>
        </header>

        <div className="lp-container ed-compare-layout">
          <div className="ed-prose ed-compare-body">
            <div className="ed-answer-box">
              <p className="ed-box-label">Short answer</p>
              <p className="ed-answer-text">{comparison.answer}</p>
            </div>

            {comparison.intro.map((paragraph) => (
              <p key={paragraph}>
                <RichText text={paragraph} />
              </p>
            ))}

            <div className="ed-fit-grid">
              <section className="ed-fit-card">
                <h2>Best for zone2.fyi</h2>
                <ul>
                  {comparison.bestFor.zone2.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </section>
              <section className="ed-fit-card ed-fit-card-alt">
                <h2>Best for {comparison.shortName}</h2>
                <ul>
                  {comparison.bestFor.competitor.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </section>
            </div>

            {comparison.groups.map((group) => (
              <section key={group.id} id={group.id}>
                <h2>{group.title}</h2>
                <div className="ed-table-wrap">
                  <table className="ed-table ed-compare-table">
                    <thead>
                      <tr>
                        <th scope="col">Feature</th>
                        <th scope="col">zone2.fyi</th>
                        <th scope="col">{comparison.shortName}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.rows.map((row) => (
                        <tr key={row.feature}>
                          <th scope="row">{row.feature}</th>
                          <td>
                            <RichText text={row.zone2} />
                          </td>
                          <td>
                            <RichText text={row.competitor} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ))}

            <section id="strengths">
              <h2>Where each tool is stronger</h2>
              <div className="ed-strength-grid">
                <div>
                  <h3>zone2.fyi shines when...</h3>
                  <ul>
                    {comparison.zone2Strengths.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3>{comparison.shortName} shines when...</h3>
                  <ul>
                    {comparison.competitorStrengths.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>

            <section id="verdict">
              <h2>Which should you choose?</h2>
              {comparison.verdict.map((paragraph) => (
                <p key={paragraph}>
                  <RichText text={paragraph} />
                </p>
              ))}
              <p className="ed-note">
                {comparison.pricingNote}{" "}
                <a
                  href={comparison.competitorUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Visit {comparison.shortName}
                </a>
                . zone2.fyi is not affiliated with or endorsed by{" "}
                {comparison.competitor}.
              </p>
            </section>

            <section id="faq">
              <h2>Frequently asked questions</h2>
              <FaqList faqs={comparison.faqs} />
            </section>

            <div className="ed-cta">
              <div>
                <h2>See your week in zone2.fyi</h2>
                <p>
                  Create an account, connect a wearable during onboarding, and
                  set up your main settings in a couple of minutes.
                </p>
              </div>
              <div className="ed-cta-actions">
                <AuthDialogButton mode="signup" className="ed-btn">
                  Create an account
                  <ArrowRight aria-hidden="true" strokeWidth={1.9} />
                </AuthDialogButton>
                <Link href="/compare" className="ed-btn ed-btn-quiet">
                  Compare another tool
                </Link>
              </div>
            </div>
          </div>
        </div>

        <section
          className="lp-container ed-related"
          aria-labelledby="related-heading"
        >
          <div className="ed-section-head">
            <h2 id="related-heading" className="ed-section-title">
              Keep comparing and reading
            </h2>
            <p>More comparisons and training guides from zone2.fyi.</p>
          </div>
          <div className="ed-related-grid">
            {relatedComparisons.map((item) => (
              <article key={item.slug} className="ed-related-card">
                <p className="ed-card-meta">
                  <span>Comparison</span>
                  <span>{formatContentDate(item.updatedAt)}</span>
                </p>
                <h3>
                  <Link href={`/compare/${item.slug}`}>
                    zone2.fyi vs {item.shortName}
                  </Link>
                </h3>
                <p>{item.description}</p>
              </article>
            ))}
            {relatedArticles.map((item) => (
              <article key={item.slug} className="ed-related-card">
                <p className="ed-card-meta">
                  <span>{item.category}</span>
                  <span>{readingTimeLabel(item.readingMinutes)}</span>
                </p>
                <h3>
                  <Link href={`/blog/${item.slug}`}>{item.title}</Link>
                </h3>
                <p>{item.excerpt}</p>
              </article>
            ))}
          </div>
        </section>
      </article>
    </main>
  );
}
