import type { Metadata } from "next";
import { TopicHub } from "@/components/content/topic-hub";
import { shareMetadata } from "@/lib/content/site";
import { INTEGRATION_PAGES } from "@/lib/content/topics";

const title = "zone2.fyi integrations: intervals.icu, Garmin Connect, Strava, and files";
const description =
  "Connect intervals.icu, Garmin Connect, and Strava to zone2.fyi, or upload FIT, TCX, GPX, or ZIP files. See what each connection adds and how to set it up.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/integrations" },
  ...shareMetadata({ title: `${title} · zone2.fyi`, description, path: "/integrations" }),
};

export default function IntegrationsPage() {
  return (
    <TopicHub
      path="/integrations"
      label="Integrations"
      eyebrow="Integrations"
      title="Bring your training data together."
      lede="Garmin Connect, intervals.icu, Strava automations, and activity upload work today. COROS, WHOOP, and Apple Health are on the way."
      metaTitle={title}
      metaDescription={description}
      groups={[
        {
          id: "integrations",
          title: "Works today",
          note: "Each page shows how to connect and what you get.",
          topics: INTEGRATION_PAGES,
        },
      ]}
    />
  );
}
