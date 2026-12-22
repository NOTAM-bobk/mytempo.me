import type { Metadata } from "next";
import { ConnectRequired } from "@/components/app/connect-required";
import { FitnessView } from "@/components/fitness/fitness-view";
import { readTrainingDataSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Fitness & wellness",
};

export default async function FitnessPage() {
  const session = await readTrainingDataSession();
  if (!session) {
    return <ConnectRequired title="Fitness & wellness" provider="wearable" />;
  }
  return <FitnessView />;
}
