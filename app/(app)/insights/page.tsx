import type { Metadata } from "next";
import { ConnectRequired } from "@/components/app/connect-required";
import { InsightsView } from "@/components/garmin/insights-view";
import { providersFromSession } from "@/lib/providers";
import { requireSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Recovery",
};

export default async function InsightsPage() {
  const session = await requireSession();
  const providers = providersFromSession(session);
  if (!providers.garmin) {
    return <ConnectRequired title="Recovery" provider="garmin" />;
  }

  return <InsightsView intervalsConnected={providers.intervals} />;
}
