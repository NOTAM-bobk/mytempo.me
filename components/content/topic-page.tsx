import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import {
  Breadcrumbs,
  ContentBlocks,
  FaqList,
} from "@/components/content/content-blocks";
import { JsonLd } from "@/components/content/json-ld";
import { getArticlesBySlugs } from "@/lib/content/blog";
import { COMPARISONS } from "@/lib/content/comparisons";
import { breadcrumbSchema, faqSchema, topicSchema } from "@/lib/content/schema";
import { formatContentDate, readingTimeLabel } from "@/lib/content/site";
import {
  featureLandingHref,
  getTopicByPath,
  topicPath,
} from "@/lib/content/topics";
import type { TopicPage } from "@/lib/content/types";

const HUB: Record<TopicPage["kind"], { href: string; label: string }> = {
  feature: { href: "/features", label: "Features" },
  integration: { href: "/integrations", label: "Integrations" },
  audience: { href: "/features", label: "Features" },
};

/** Shared layout for feature, integration, and "for" pages. */
export function TopicPageView({ topic }: { topic: TopicPage }) {
  const hub = HUB[topic.kind];
  const landingHref =
    topic.kind === "feature" ? featureLandingHref(topic.slug) : undefined;
  const breadcrumbs = [
    { href: "/", label: "Home" },
    hub,
    { label: topic.name },
  ];
  const relatedTopics = topic.relatedTopics
    .map((path) => getTopicByPath(path))
    .filter((item): item is TopicPage => Boolean(item));
  const relatedArticles = getArticlesBySlugs(topic.relatedArticles);
  const relatedComparisons = topic.relatedComparisons
    .map((slug) => COMPARISONS.find((comparison) => comparison.slug === slug))
    .filter((item): item is (typeof COMPARISONS)[number] => Boolean(item));

  return (
    <main id="main" className="ed-main">
      <JsonLd data={topicSchema(topic, topicPath(topic))} />
      <JsonLd data={breadcrumbSchema(breadcrumbs)} />
      <JsonLd data={faqSchema(topic.faqs)} />

      <article>
        <header className="lp-container ed-article-head">
          <Breadcrumbs items={breadcrumbs} />
          <p className="ed-eyebrow">{topic.eyebrow}</p>
          <h1 className="ed-article-title">{topic.title}</h1>
          <p className="ed-article-dek">{topic.answer}</p>
          <div className="ed-article-meta">
            <span>By zone2.fyi</span>
            <span>Updated {formatContentDate(topic.updatedAt)}</span>
            {landingHref ? (
              <Link href={landingHref}>See it on the home page</Link>
            ) : null}
          </div>
        </header>

        <div className="lp-container ed-article-grid">
          <aside className="ed-toc" aria-label="On this page">
            <p>On this page</p>
            <ol>
              {topic.sections.map((section) => (
                <li key={section.id}>
                  <a href={`#${section.id}`}>{section.heading}</a>
                </li>
              ))}
              <li>
                <a href="#faq">Questions</a>
              </li>
            </ol>
          </aside>

          <div className="ed-prose">
            <div className="ed-takeaways">
              <p className="ed-box-label">At a glance</p>
              <ul>
                {topic.highlights.map((item) => (
                  <li key={item}>
                    <Check aria-hidden="true" size={14} strokeWidth={2} className="mr-1.5 inline align-[-2px]" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            {topic.sections.map((section) => (
              <section key={section.id} id={section.id}>
                <h2>{section.heading}</h2>
                <ContentBlocks blocks={section.blocks} />
              </section>
            ))}

            <section id="faq">
              <h2>Questions</h2>
              <FaqList faqs={topic.faqs} />
            </section>

            <div className="ed-inline-cta">
              <p>See it with a sample athlete, or start with your own data.</p>
              <div className="ed-inline-actions">
                {landingHref ? (
                  <Link href={landingHref} className="ed-btn ed-btn-quiet">
                    See it on the home page
                  </Link>
                ) : null}
                <Link href="/signup" className="ed-btn">
                  Create a zone2 account
                  <ArrowRight aria-hidden="true" strokeWidth={1.9} />
                </Link>
              </div>
            </div>
          </div>
        </div>

        {relatedTopics.length + relatedArticles.length > 0 ? (
          <section
            className="lp-container ed-related"
            aria-labelledby="related-heading"
          >
            <div className="ed-section-head">
              <h2 id="related-heading" className="ed-section-title">
                Related
              </h2>
              <p>More from zone2.fyi.</p>
            </div>
            <div className="ed-related-grid">
              {relatedTopics.map((related) => (
                <article key={topicPath(related)} className="ed-related-card">
                  <p className="ed-card-meta">
                    <span>{related.eyebrow}</span>
                  </p>
                  <h3>
                    <Link href={topicPath(related)}>{related.name}</Link>
                  </h3>
                  <p>{related.description}</p>
                </article>
              ))}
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
            <div className="ed-related-links">
              {relatedComparisons.length > 0 ? (
                <>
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
                </>
              ) : null}
              <span>Keep exploring:</span>
              <Link href="/features">All features</Link>
              {topic.kind !== "integration" ? (
                <Link href="/integrations">Integrations</Link>
              ) : null}
              <Link href="/glossary">Training glossary</Link>
              <Link href="/#inside">App tour</Link>
            </div>
          </section>
        ) : null}
      </article>
    </main>
  );
}
