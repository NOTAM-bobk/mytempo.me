import { redirect } from "next/navigation";
import "uplot/dist/uPlot.min.css";
import "leaflet/dist/leaflet.css";
import { AppShell } from "@/components/app/app-shell";
import { AppProviders } from "@/components/providers/app-providers";
import { providersFromSession } from "@/lib/providers";
import { readSessionFromCookies } from "@/lib/session-server";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await readSessionFromCookies();
  if (!session) redirect("/");

  const stravaSession =
    session.stravaAthleteId && session.stravaConnectedAt
      ? {
          athleteId: session.stravaAthleteId,
          connectedAt: session.stravaConnectedAt,
        }
      : null;

  return (
    <AppProviders>
      <AppShell
        providers={providersFromSession(session)}
        stravaSession={stravaSession}
        demo={Boolean(session.demo)}
      >
        {children}
      </AppShell>
    </AppProviders>
  );
}
