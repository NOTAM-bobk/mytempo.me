import type { Metadata } from "next";
import { ActivityMetricsView } from "@/components/activities/activity-metrics-view";
import { providersFromSession } from "@/lib/providers";
import { requireSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Custom metrics",
};

export default async function ActivityMetricsPage() {
  const session = await requireSession();
  const providers = providersFromSession(session);
  return (
    <ActivityMetricsView
      activitiesEnabled={providers.intervals || providers.garmin}
    />
  );
}
