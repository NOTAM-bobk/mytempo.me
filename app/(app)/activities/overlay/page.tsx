import type { Metadata } from "next";
import { ActivityOverlayView } from "@/components/activities/activity-overlay-view";
import { requireSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Workout overlay",
};

export default async function ActivityOverlayPage() {
  await requireSession();
  return <ActivityOverlayView />;
}
