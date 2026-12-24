import type { Metadata } from "next";
import { shareMetadata } from "@/lib/content/site";
import { getTopic, topicPath } from "@/lib/content/topics";
import type { TopicKind } from "@/lib/content/types";

/** Page metadata for one feature, integration, or "for" page. */
export function topicMetadata(kind: TopicKind, slug: string): Metadata {
  const topic = getTopic(kind, slug);
  if (!topic) return { title: "Page not found", robots: { index: false } };
  const path = topicPath(topic);
  return {
    title: topic.title,
    description: topic.description,
    alternates: { canonical: path },
    ...shareMetadata({
      title: `${topic.title} · zone2.fyi`,
      description: topic.description,
      path,
      type: "article",
      publishedTime: topic.publishedAt,
      modifiedTime: topic.updatedAt,
    }),
  };
}
