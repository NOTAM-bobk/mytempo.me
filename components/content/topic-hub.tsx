import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Breadcrumbs } from "@/components/content/content-blocks";
import { JsonLd } from "@/components/content/json-ld";
import { breadcrumbSchema, collectionSchema } from "@/lib/content/schema";
import { topicPath } from "@/lib/content/topics";
import type { TopicPage } from "@/lib/content/types";

type HubGroup = { id: string; title: string; note: string; topics: readonly TopicPage[] };

/** Index page for a group of topic pages, like /features or /integrations. */
export function TopicHub({
  path,
  label,
  eyebrow,
  title,
  lede,
  metaTitle,
  metaDescription,
  groups,
}: {
  path: string;
  label: string;
  eyebrow: string;
  title: string;
  lede: string;
  metaTitle: string;
  metaDescription: string;
  groups: readonly HubGroup[];
}) {
  const breadcrumbs = [{ href: "/", label: "Home" }, { label }];
  return (
    <main id="main" className="ed-main">
      <JsonLd
        data={collectionSchema({
          title: metaTitle,
          description: metaDescription,
          path,
          items: groups.flatMap((group) =>
            group.topics.map((topic) => ({ name: topic.title, path: topicPath(topic) })),
          ),
        })}
      />
      <JsonLd data={breadcrumbSchema(breadcrumbs.map((item, index) => (index === 1 ? { ...item, href: path } : item)))} />

      <section className="ed-index-hero">
        <div className="lp-container">
          <Breadcrumbs items={breadcrumbs} />
          <p className="ed-eyebrow">{eyebrow}</p>
          <h1 className="ed-title">{title}</h1>
          <p className="ed-lede">{lede}</p>
          <div className="ed-hero-actions">
            <Link href="/signup" className="ed-btn">
              Create a zone2 account
              <ArrowRight aria-hidden="true" strokeWidth={1.9} />
            </Link>
            <Link href="/#inside" className="ed-btn ed-btn-quiet">
              Tour the app
            </Link>
          </div>
        </div>
      </section>

      {groups.map((group) => (
        <section
          key={group.id}
          className="lp-container ed-section"
          aria-labelledby={`${group.id}-heading`}
        >
          <div className="ed-section-head">
            <h2 id={`${group.id}-heading`} className="ed-section-title">
              {group.title}
            </h2>
            <p>{group.note}</p>
          </div>
          <div className="ed-related-grid">
            {group.topics.map((topic) => (
              <article key={topicPath(topic)} className="ed-related-card">
                <p className="ed-card-meta">
                  <span>{topic.eyebrow}</span>
                </p>
                <h3>
                  <Link href={topicPath(topic)}>{topic.name}</Link>
                </h3>
                <p>{topic.description}</p>
              </article>
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}
