import type { Metadata } from "next";
import { ActivityMetricsView } from "@/components/activities/activity-metrics-view";
import { requireSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Custom metrics",
};

export default async function ActivityMetricsPage() {
  await requireSession();
  return <ActivityMetricsView />;
}
