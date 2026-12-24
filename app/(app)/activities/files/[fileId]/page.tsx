import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActivityFileDetailView } from "@/components/activities/activity-file-detail-view";
import { isValidActivityFileId } from "@/lib/activity-files/upload-rules";
import { requireSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Activity file",
};

export default async function ActivityFileDetailPage({
  params,
}: {
  params: Promise<{ fileId: string }>;
}) {
  await requireSession();
  const { fileId } = await params;
  if (!isValidActivityFileId(fileId)) notFound();
  return <ActivityFileDetailView key={fileId} fileId={fileId} />;
}
