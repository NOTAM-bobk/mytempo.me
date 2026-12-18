import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActivityDetailView } from "@/components/activity/activity-detail-view";
import { isValidActivityId } from "@/lib/intervals/proxy-policy";

export const metadata: Metadata = {
  title: "Activity",
};

export default async function ActivityDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!isValidActivityId(id)) notFound();

  // Keyed by id so moving to another activity resets selection and share state.
  return <ActivityDetailView key={id} activityId={id} />;
}
