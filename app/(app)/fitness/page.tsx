import type { Metadata } from "next";
import { Activity } from "lucide-react";
import { EmptyStage } from "@/components/app/empty-stage";
import { PageHeading } from "@/components/app/page-heading";

export const metadata: Metadata = {
  title: "Fitness",
};

export default function FitnessPage() {
  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeading
        title="Fitness"
        description="See fitness, fatigue, and form move over time."
      />
      <EmptyStage
        icon={Activity}
        badge="In progress"
        title="Fitness and form are next."
        body="The performance management chart, fitness, fatigue and form cards, weekly volume, and zone distribution will live here. Values come straight from intervals.icu."
      />
    </div>
  );
}
