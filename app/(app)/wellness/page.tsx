import type { Metadata } from "next";
import { HeartPulse } from "lucide-react";
import { EmptyStage } from "@/components/app/empty-stage";
import { PageHeading } from "@/components/app/page-heading";

export const metadata: Metadata = {
  title: "Wellness",
};

export default function WellnessPage() {
  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeading
        title="Wellness"
        description="Daily readiness signals without the noise."
      />
      <EmptyStage
        icon={HeartPulse}
        badge="In progress"
        title="Wellness trends are next."
        body="Daily HRV, resting heart rate, sleep, weight, and 7-day rolling trends will appear here. The view is read-only in v1, and your wellness data never leaves the encrypted session."
      />
    </div>
  );
}
