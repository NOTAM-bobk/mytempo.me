import type { Metadata } from "next";
import { AthleteBrainView } from "@/components/brain/athlete-brain-view";
import { providersFromSession } from "@/lib/providers";
import { requireSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Athlete Brain",
};

export default async function AthleteBrainPage() {
  const session = await requireSession();
  return (
    <AthleteBrainView
      intervalsConnected={providersFromSession(session).intervals}
    />
  );
}
