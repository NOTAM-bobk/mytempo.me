import type { ReactNode } from "react";
import { ContentFooter } from "@/components/content/content-footer";
import { ContentHeader } from "@/components/content/content-header";
import { JsonLd } from "@/components/content/json-ld";
import { siteGraphSchema } from "@/lib/content/schema";
import "@/components/marketing/landing.css";
import "./content.css";

export default function ContentLayout({ children }: { children: ReactNode }) {
  return (
    <div className="lp ed">
      <JsonLd data={siteGraphSchema} />
      <a href="#main" className="lp-skip">
        Skip to content
      </a>
      <ContentHeader />
      {children}
      <ContentFooter />
    </div>
  );
}
