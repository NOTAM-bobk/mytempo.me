import type { Metadata } from "next";
import { List } from "lucide-react";
import { EmptyStage } from "@/components/app/empty-stage";
import { PageHeading } from "@/components/app/page-heading";

export const metadata: Metadata = {
  title: "Activities",
};

export default function ActivitiesPage() {
  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeading
        title="Activities"
        description="Search and review every session in one place."
      />
      <EmptyStage
        icon={List}
        badge="In progress"
        title="Activity history is next."
        body="Soon you can search and filter every session by name, sport, date, and distance. Each row will show time, distance, average heart rate or power, and training load."
      />
    </div>
  );
}
