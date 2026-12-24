import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TopicPageView } from "@/components/content/topic-page";
import { topicMetadata } from "@/lib/content/topic-metadata";
import { TOPIC_PAGES, getTopic } from "@/lib/content/topics";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export function generateStaticParams() {
  return TOPIC_PAGES.filter((topic) => topic.kind === "integration").map((topic) => ({
    slug: topic.slug,
  }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  return topicMetadata("integration", slug);
}

export default async function TopicRoute({ params }: PageProps) {
  const { slug } = await params;
  const topic = getTopic("integration", slug);
  if (!topic) notFound();
  return <TopicPageView topic={topic} />;
}
