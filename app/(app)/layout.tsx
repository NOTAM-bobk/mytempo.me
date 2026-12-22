import { redirect } from "next/navigation";
import "uplot/dist/uPlot.min.css";
import "leaflet/dist/leaflet.css";
import { AppShell } from "@/components/app/app-shell";
import { AppProviders } from "@/components/providers/app-providers";
import { providersFromSession } from "@/lib/providers";
import { loadAccountDataSnapshot } from "@/lib/account/server-data";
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
  const account = session.account ?? null;
  const initialAccountData =
    account && session.demo !== true
      ? await loadAccountDataSnapshot(account.id)
      : null;

  const keysNeedSync = Boolean(
    account &&
      session.demo !== true &&
      session.keyStore !== "local" &&
      session.keysSynced !== true,
  );

  return (
    <AppProviders
      account={account}
      initialAccountData={initialAccountData}
      keysNeedSync={keysNeedSync}
    >
      <AppShell
        providers={providersFromSession(session)}
        stravaSession={stravaSession}
        demo={Boolean(session.demo)}
        account={account}
      >
        {children}
      </AppShell>
    </AppProviders>
  );
}
