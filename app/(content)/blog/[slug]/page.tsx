import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { AuthDialogButton } from "@/components/marketing/auth-dialog-button";
import {
  Breadcrumbs,
  ContentBlocks,
  FaqList,
} from "@/components/content/content-blocks";
import { JsonLd } from "@/components/content/json-ld";
import { getArticle, getArticlesBySlugs } from "@/lib/content/blog";
import { COMPARISONS } from "@/lib/content/comparisons";
import {
  articleSchema,
  breadcrumbSchema,
  faqSchema,
} from "@/lib/content/schema";
import {
  formatContentDate,
  readingTimeLabel,
} from "@/lib/content/site";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const article = getArticle(slug);
  if (!article) return { title: "Guide not found" };
  const url = `/blog/${article.slug}`;
  return {
    title: article.title,
    description: article.description,
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      siteName: "zone2.fyi",
      title: `${article.title} · zone2.fyi`,
      description: article.description,
      url,
      publishedTime: article.publishedAt,
      modifiedTime: article.updatedAt,
    },
    twitter: {
      card: "summary",
      title: `${article.title} · zone2.fyi`,
      description: article.description,
    },
  };
}

export default async function BlogArticlePage({ params }: PageProps) {
  const { slug } = await params;
  const article = getArticle(slug);
  if (!article) notFound();

  const relatedArticles = getArticlesBySlugs(article.relatedArticles);
  const relatedComparisons = article.relatedComparisons
    .map((item) => COMPARISONS.find((comparison) => comparison.slug === item))
    .filter((item): item is (typeof COMPARISONS)[number] => Boolean(item));
  const breadcrumbs = [
    { href: "/", label: "Home" },
    { href: "/blog", label: "Blog" },
    { label: article.title },
  ];

  return (
    <main id="main" className="ed-main">
      <JsonLd data={articleSchema(article)} />
      <JsonLd data={breadcrumbSchema(breadcrumbs)} />
      <JsonLd data={faqSchema(article.faqs)} />

      <article>
        <header className="lp-container ed-article-head">
          <Breadcrumbs items={breadcrumbs} />
          <p className="ed-eyebrow">{article.category}</p>
          <h1 className="ed-article-title">{article.title}</h1>
          <p className="ed-article-dek">{article.excerpt}</p>
          <div className="ed-article-meta">
            <span>By zone2.fyi</span>
            <span>Published {formatContentDate(article.publishedAt)}</span>
            <span>Updated {formatContentDate(article.updatedAt)}</span>
            <span>{readingTimeLabel(article.readingMinutes)}</span>
          </div>
        </header>

        <div className="lp-container ed-article-grid">
          <aside className="ed-toc" aria-label="On this page">
            <p>On this page</p>
            <ol>
              {article.sections.map((section) => (
                <li key={section.id}>
                  <a href={`#${section.id}`}>{section.heading}</a>
                </li>
              ))}
              <li>
                <a href="#faq">Frequently asked questions</a>
              </li>
            </ol>
          </aside>

          <div className="ed-prose">
            <div className="ed-takeaways">
              <p className="ed-box-label">Key takeaways</p>
              <ul>
                {article.keyTakeaways.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>

            <details className="ed-toc-mobile">
              <summary>In this guide</summary>
              <ol>
                {article.sections.map((section) => (
                  <li key={section.id}>
                    <a href={`#${section.id}`}>{section.heading}</a>
                  </li>
                ))}
                <li>
                  <a href="#faq">Frequently asked questions</a>
                </li>
              </ol>
            </details>

            {article.sections.map((section) => (
              <section key={section.id} id={section.id}>
                <h2>{section.heading}</h2>
                <ContentBlocks blocks={section.blocks} />
              </section>
            ))}

            <section id="faq">
              <h2>Frequently asked questions</h2>
              <FaqList faqs={article.faqs} />
            </section>

            <p className="ed-author">
              Written by the zone2.fyi team. This guide gives general training
              information, not medical or coaching advice. Last updated{" "}
              {formatContentDate(article.updatedAt)}.
            </p>

            <div className="ed-inline-cta">
              <p>Plan the week, read the session, and follow your form.</p>
              <AuthDialogButton mode="signup" className="ed-btn">
                Create a zone2 account
                <ArrowRight aria-hidden="true" strokeWidth={1.9} />
              </AuthDialogButton>
            </div>
          </div>
        </div>

        <section
          className="lp-container ed-related"
          aria-labelledby="related-heading"
        >
          <div className="ed-section-head">
            <h2 id="related-heading" className="ed-section-title">
              Keep reading
            </h2>
            <p>More guides from the zone2.fyi training notes.</p>
          </div>
          <div className="ed-related-grid">
            {relatedArticles.map((related) => (
              <article key={related.slug} className="ed-related-card">
                <p className="ed-card-meta">
                  <span>{related.category}</span>
                  <span>{readingTimeLabel(related.readingMinutes)}</span>
                </p>
                <h3>
                  <Link href={`/blog/${related.slug}`}>{related.title}</Link>
                </h3>
                <p>{related.excerpt}</p>
              </article>
            ))}
          </div>
          {relatedComparisons.length > 0 ? (
            <div className="ed-related-links">
              <span>Compare tools:</span>
              {relatedComparisons.map((comparison) => (
                <Link
                  key={comparison.slug}
                  href={`/compare/${comparison.slug}`}
                >
                  zone2.fyi vs {comparison.shortName}
                </Link>
              ))}
              <Link href="/compare">All comparisons</Link>
            </div>
          ) : null}
        </section>
      </article>
    </main>
  );
}
