import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActivityDetailView } from "@/components/activities/activity-detail-view";
import { isValidActivityId } from "@/lib/activity-id";
import { requireIntervalsSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Activity",
};

export default async function ActivityDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireIntervalsSession();
  const { id } = await params;
  if (!isValidActivityId(id)) notFound();
  return <ActivityDetailView key={id} activityId={id} />;
}
