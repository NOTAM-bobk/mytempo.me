import type { Metadata } from "next";
import { WellnessView } from "@/components/fitness/wellness-view";
import { requireIntervalsSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Wellness",
};

export default async function WellnessPage() {
  await requireIntervalsSession();
  return <WellnessView />;
}
