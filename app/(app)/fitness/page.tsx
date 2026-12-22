import type { Metadata } from "next";
import { FitnessView } from "@/components/fitness/fitness-view";
import { providersFromSession } from "@/lib/providers";
import { requireActivitySession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Fitness & wellness",
};

export default async function FitnessPage() {
  const session = await requireActivitySession();
  const providers = providersFromSession(session);
  return (
    <FitnessView
      intervalsConnected={providers.intervals}
      garminConnected={providers.garmin}
    />
  );
}
