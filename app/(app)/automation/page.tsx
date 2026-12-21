import type { Metadata } from "next";
import { AutomationView } from "@/components/automation/automation-view";
import { providersFromSession } from "@/lib/providers";
import { requireSession } from "@/lib/session-server";
import { isStravaConfigured } from "@/lib/strava/config";
import { buildStravaNotice } from "@/lib/strava/notices";

export const metadata: Metadata = {
  title: "Automation",
};

export default async function AutomationPage({
  searchParams,
}: {
  searchParams: Promise<{
    strava?: string | string[];
    reason?: string | string[];
  }>;
}) {
  const [session, params] = await Promise.all([
    requireSession(),
    searchParams,
  ]);
  return (
    <AutomationView
      providers={providersFromSession(session)}
      stravaConfigured={isStravaConfigured()}
      stravaAthleteId={session.stravaAthleteId ?? null}
      stravaAthleteName={session.stravaAthleteName ?? null}
      stravaConnectedAt={session.stravaConnectedAt ?? null}
      stravaNotice={buildStravaNotice(params)}
    />
  );
}
