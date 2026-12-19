import type { Metadata } from "next";
import { FitnessView } from "@/components/fitness/fitness-view";
import { requireIntervalsSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Fitness & wellness",
};

export default async function FitnessPage() {
  await requireIntervalsSession();
  return <FitnessView />;
}
