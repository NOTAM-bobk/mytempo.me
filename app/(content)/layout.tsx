import type { ReactNode } from "react";
import { ContentFooter } from "@/components/content/content-footer";
import { ContentHeader } from "@/components/content/content-header";
import { JsonLd } from "@/components/content/json-ld";
import { SITE_NAME, SITE_URL } from "@/lib/content/site";
import "@/components/marketing/landing.css";
import "./content.css";

const siteSchema = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: SITE_NAME,
      url: SITE_URL,
      description:
        "A calm, private training dashboard for endurance athletes. Plan your week, review activities, and follow fitness and recovery.",
      inLanguage: "en",
    },
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: SITE_URL,
      logo: `${SITE_URL}/icons/icon-512.png`,
    },
  ],
};

export default function ContentLayout({ children }: { children: ReactNode }) {
  return (
    <div className="lp ed">
      <JsonLd data={siteSchema} />
      <a href="#main" className="lp-skip">
        Skip to content
      </a>
      <ContentHeader />
      {children}
      <ContentFooter />
    </div>
  );
}
