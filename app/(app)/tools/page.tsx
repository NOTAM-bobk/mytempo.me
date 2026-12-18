import type { Metadata } from "next";
import { Compass } from "lucide-react";
import { EmptyStage } from "@/components/app/empty-stage";
import { PageHeading } from "@/components/app/page-heading";

export const metadata: Metadata = {
  title: "Tools",
};

export default function ToolsPage() {
  return (
    <div className="space-y-6">
      <PageHeading
        title="Tools"
        description="Training answers without a spreadsheet."
      />
      <EmptyStage
        icon={Compass}
        label="Not built yet"
        title="Training tools are next"
        body="Zones, power and pace curves, and a race-time predictor will be ready here. Each tool uses your intervals.icu data and thresholds."
      />
    </div>
  );
}
