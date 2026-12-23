import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/content/content-blocks";
import { JsonLd } from "@/components/content/json-ld";
import { GLOSSARY, GLOSSARY_UPDATED } from "@/lib/content/glossary";
import { breadcrumbSchema, glossarySchema } from "@/lib/content/schema";
import { formatContentDate, shareMetadata } from "@/lib/content/site";

const title = "Endurance training glossary: CTL, ATL, TSB, TSS, HRV, FTP, and more";
const description =
  "Plain-English definitions of endurance training terms: fitness, fatigue, and form, training load, HRV, FTP, zone 2, aerobic decoupling, and taper.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/glossary" },
  ...shareMetadata({ title: `${title} · zone2.fyi`, description, path: "/glossary" }),
};

export default function GlossaryPage() {
  const breadcrumbs = [{ href: "/", label: "Home" }, { label: "Glossary" }];
  return (
    <main id="main" className="ed-main">
      <JsonLd data={glossarySchema(GLOSSARY, "/glossary")} />
      <JsonLd data={breadcrumbSchema([breadcrumbs[0]!, { href: "/glossary", label: "Glossary" }])} />

      <section className="ed-index-hero">
        <div className="lp-container">
          <Breadcrumbs items={breadcrumbs} />
          <p className="ed-eyebrow">Glossary</p>
          <h1 className="ed-title">Training terms, in plain words.</h1>
          <p className="ed-lede">
            Short definitions of the numbers endurance athletes see in their
            training apps. Updated {formatContentDate(GLOSSARY_UPDATED)}.
          </p>
        </div>
      </section>

      <section className="lp-container ed-section" aria-label="Terms">
        <nav aria-label="Jump to a term" className="ed-related-links">
          {GLOSSARY.map((term) => (
            <a key={term.id} href={`#${term.id}`}>
              {term.term}
            </a>
          ))}
        </nav>
        <div className="ed-prose">
          <dl>
            {GLOSSARY.map((term) => (
              <div key={term.id} id={term.id} className="ed-section-rule">
                <dt>
                  <h2>
                    {term.term}
                    {term.aka ? <small> ({term.aka})</small> : null}
                  </h2>
                </dt>
                <dd>
                  <p>{term.definition}</p>
                  {term.link ? (
                    <p>
                      <Link href={term.link.href}>{term.link.label}</Link>
                    </p>
                  ) : null}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </main>
  );
}
