import { AUDIENCE_PAGES } from "@/lib/content/topics/audiences";
import { FEATURE_PAGES } from "@/lib/content/topics/features";
import { INTEGRATION_PAGES } from "@/lib/content/topics/integrations";
import type { TopicKind, TopicPage } from "@/lib/content/types";

export { AUDIENCE_PAGES, FEATURE_PAGES, INTEGRATION_PAGES };

export const TOPIC_PAGES: readonly TopicPage[] = [
  ...FEATURE_PAGES,
  ...INTEGRATION_PAGES,
  ...AUDIENCE_PAGES,
];

const BASE: Record<TopicKind, string> = {
  feature: "/features",
  integration: "/integrations",
  audience: "/for",
};

export function topicPath(topic: Pick<TopicPage, "kind" | "slug">): string {
  return `${BASE[topic.kind]}/${topic.slug}`;
}

export function getTopic(kind: TopicKind, slug: string): TopicPage | undefined {
  return TOPIC_PAGES.find((topic) => topic.kind === kind && topic.slug === slug);
}

export function getTopicByPath(path: string): TopicPage | undefined {
  return TOPIC_PAGES.find((topic) => topicPath(topic) === path);
}

/**
 * Landing-page anchors for each feature, so a feature page can link back to
 * the part of the home page tour that shows it.
 */
export const FEATURE_LANDING_ANCHORS: Readonly<Record<string, string>> = {
  "training-calendar": "#calendar",
  "activity-analysis": "#activities",
  "training-plans": "#plan",
  "fitness-fatigue-form": "#fitness",
  "recovery-tracking": "#recovery",
  progress: "#progress",
  "ai-coach": "#ai",
  "athlete-brain": "#brain",
  messages: "#messages",
  "training-tools": "#tools",
  automation: "#automation",
  "coach-mode": "#coach",
  "workout-builder": "#workouts",
  "calendar-connections": "#calendar-sync",
  "offline-app": "#offline",
  "activity-notes": "#activity-notes",
};

export function featureLandingHref(slug: string): string | undefined {
  const anchor = FEATURE_LANDING_ANCHORS[slug];
  return anchor ? `/${anchor}` : undefined;
}
