import type { Metadata } from "next";
import { TrainingCatalogView } from "@/components/dashboard/training-catalog-view";
import { requireIntervalsSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Training catalog",
};

export default async function TrainingListPage() {
  await requireIntervalsSession();
  return <TrainingCatalogView />;
}
