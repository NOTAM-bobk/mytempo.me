import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Breadcrumbs } from "@/components/content/content-blocks";
import { ContentFooter } from "@/components/content/content-footer";
import { ContentHeader } from "@/components/content/content-header";
import { JsonLd } from "@/components/content/json-ld";
import { LegalLinks } from "@/components/legal/legal-links";
import { siteGraphSchema } from "@/lib/content/schema";
import { SITE_CONTACT } from "@/lib/content/site";
import "@/components/marketing/landing.css";
import "@/app/(content)/content.css";

const LAST_UPDATED = "December 24, 2026";

/** Stable anchor for deep links such as /privacy#ai-coach-optional. */
function sectionId(title: string): string {
  return title
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function LegalSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={sectionId(title)} className="ed-legal-section">
      <h2>{title}</h2>
      <div className="ed-legal-body">{children}</div>
    </section>
  );
}

export function LegalPage({
  title,
  intro,
  currentPath,
  children,
}: {
  title: string;
  intro: ReactNode;
  currentPath: string;
  children: ReactNode;
}) {
  return (
    <div className="lp ed">
      <JsonLd data={siteGraphSchema} />
      <a href="#main" className="lp-skip">
        Skip to content
      </a>
      <ContentHeader />

      <main id="main" className="ed-main">
        <header className="lp-container ed-article-head">
          <Breadcrumbs
            items={[{ href: "/", label: "Home" }, { label: title }]}
          />
          <p className="ed-eyebrow">Legal</p>
          <h1 className="ed-article-title">{title}</h1>
          <p className="ed-article-dek">{intro}</p>
          <div className="ed-article-meta">
            <span>Last updated {LAST_UPDATED}</span>
            <span>{SITE_CONTACT.location}</span>
          </div>
        </header>

        <div className="lp-container">
          <div className="ed-legal">
            <LegalLinks currentPath={currentPath} className="ed-legal-tabs" />

            {children}

            <LegalSection title="Contact the owner">
              <p>
                zone2.fyi is an independent app, made and run by its owner in{" "}
                {SITE_CONTACT.location}. For questions about this page, your
                account, or your data, contact the owner directly.
              </p>
              <ul className="list-disc space-y-2 pl-5">
                <li>
                  Email:{" "}
                  <a href={`mailto:${SITE_CONTACT.email}`}>
                    {SITE_CONTACT.email}
                  </a>
                </li>
                <li>
                  Phone:{" "}
                  <a href={SITE_CONTACT.phoneHref}>{SITE_CONTACT.phone}</a>
                </li>
                <li>Location: {SITE_CONTACT.location}</li>
              </ul>
            </LegalSection>

            <p className="ed-author">
              zone2.fyi is an independent app. It is not affiliated with or
              endorsed by intervals.icu, Garmin, Strava, COROS, WHOOP, Apple,
              Google, Todoist, OpenAI, or any other provider. All product names
              and marks are the property of their respective owners. Last
              updated {LAST_UPDATED}.
            </p>

            <div className="ed-inline-cta">
              <p>See what the app does, or start with your own week.</p>
              <div className="ed-inline-actions">
                <Link href="/features" className="ed-btn ed-btn-quiet">
                  Explore features
                </Link>
                <Link href="/signup" className="ed-btn">
                  Create a zone2 account
                  <ArrowRight aria-hidden="true" strokeWidth={1.9} />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </main>

      <ContentFooter />
    </div>
  );
}
