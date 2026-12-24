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
