import type { Metadata } from "next";
import { TopicHub } from "@/components/content/topic-hub";
import { shareMetadata } from "@/lib/content/site";
import { AUDIENCE_PAGES, FEATURE_PAGES } from "@/lib/content/topics";

const title = "zone2.fyi features: calendar, activities, plans, fitness, and recovery";
const description =
  "Every zone2.fyi feature in one place: training calendar, activity analysis, race plans, fitness and form, recovery, AI Coach, automation, messages, coach mode, and offline tools.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/features" },
  ...shareMetadata({ title: `${title} · zone2.fyi`, description, path: "/features" }),
};

export default function FeaturesPage() {
  return (
    <TopicHub
      path="/features"
      label="Features"
      eyebrow="Features"
      title="Everything the training week asks for."
      lede="zone2.fyi is a clean, data-heavy, private training dashboard for endurance athletes. It brings intervals.icu, Garmin Connect, and Strava together so you can plan sessions, read every activity, follow fitness and recovery, and use automation, messages, and Coach mode, where coaches can add athletes and plan their training."
      metaTitle={title}
      metaDescription={description}
      groups={[
        {
          id: "features",
          title: "Inside the app",
          note: "Each page explains what the feature does and how to use it.",
          topics: FEATURE_PAGES,
        },
        {
          id: "for",
          title: "Who it is for",
          note: "How runners, cyclists, triathletes, and coaches use zone2.fyi.",
          topics: AUDIENCE_PAGES,
        },
      ]}
    />
  );
}
