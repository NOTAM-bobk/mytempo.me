import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { InsightsView } from "@/components/garmin/insights-view";
import {
  providersFromSession,
  sessionHomePath,
} from "@/lib/providers";
import { requireSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Recovery",
};

export default async function InsightsPage() {
  const session = await requireSession();
  const providers = providersFromSession(session);
  if (!providers.garmin) {
    redirect(sessionHomePath(providers, Boolean(session.account)));
  }

  return <InsightsView intervalsConnected={providers.intervals} />;
}
