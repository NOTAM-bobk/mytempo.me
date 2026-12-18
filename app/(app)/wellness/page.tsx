import type { Metadata } from "next";
import { WellnessView } from "@/components/fitness/wellness-view";

export const metadata: Metadata = {
  title: "Wellness",
};

export default function WellnessPage() {
  return <WellnessView />;
}
