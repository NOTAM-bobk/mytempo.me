import type { Metadata } from "next";
import { ActivityFilesView } from "@/components/activities/activity-files-view";
import { requireSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Activity files",
};

export default async function ActivityFilesPage() {
  await requireSession();
  return <ActivityFilesView />;
}
