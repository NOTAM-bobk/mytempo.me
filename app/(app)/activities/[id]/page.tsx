import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ConnectRequired } from "@/components/app/connect-required";
import { ActivityDetailView } from "@/components/activities/activity-detail-view";
import { isValidActivityId } from "@/lib/activity-id";
import { readTrainingDataSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Activity",
};

export default async function ActivityDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await readTrainingDataSession();
  if (!session) return <ConnectRequired title="Activity" provider="wearable" />;
  const { id } = await params;
  if (!isValidActivityId(id)) notFound();
  return (
    <ActivityDetailView
      key={id}
      activityId={id}
      readOnly={Boolean(session.demo)}
    />
  );
}
