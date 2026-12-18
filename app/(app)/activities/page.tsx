import type { Metadata } from "next";
import { List } from "lucide-react";
import { EmptyStage } from "@/components/app/empty-stage";
import { PageHeading } from "@/components/app/page-heading";

export const metadata: Metadata = {
  title: "Activities",
};

export default function ActivitiesPage() {
  return (
    <div className="space-y-6">
      <PageHeading
        title="Activities"
        description="Search and review every session in one place."
      />
      <EmptyStage
        icon={List}
        label="Not built yet"
        title="Activity history is next"
        body="You will be able to filter sessions by sport, date, and distance. Each row will show time, distance, heart rate or power, and training load."
      />
    </div>
  );
}
