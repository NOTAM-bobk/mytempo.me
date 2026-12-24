import type { Metadata } from "next";
import { SavedActivitiesView } from "@/components/activities/saved-activities-view";
import { requireSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Saved activities",
};

export default async function SavedActivitiesPage() {
  await requireSession();
  return <SavedActivitiesView />;
}
