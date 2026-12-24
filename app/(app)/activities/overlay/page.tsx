import type { Metadata } from "next";
import { ActivityOverlayView } from "@/components/activities/activity-overlay-view";
import { providersFromSession } from "@/lib/providers";
import { requireSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Workout overlay",
};

export default async function ActivityOverlayPage() {
  const session = await requireSession();
  const providers = providersFromSession(session);
  return (
    <ActivityOverlayView
      activitiesEnabled={providers.intervals || providers.garmin}
    />
  );
}
