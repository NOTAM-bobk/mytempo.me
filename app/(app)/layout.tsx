import { redirect } from "next/navigation";
import "uplot/dist/uPlot.min.css";
import "leaflet/dist/leaflet.css";
import { AppShell } from "@/components/app/app-shell";
import { AppProviders } from "@/components/providers/app-providers";
import { providersFromSession } from "@/lib/providers";
import { readSessionFromCookies } from "@/lib/session-server";

export default async function AppLayout({
  children,
  modal,
}: {
  children: React.ReactNode;
  /** Settings popup (app/(app)/@modal), or nothing. */
  modal: React.ReactNode;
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
  const signedInAccount = account && session.demo !== true ? account : null;

  const keysNeedSync = Boolean(
    account &&
      session.demo !== true &&
      session.keyStore !== "local" &&
      session.keysSynced !== true,
  );

  // Saved account data and the profile icon load on the client after first
  // paint, so the shell and the current page never wait on the account store.
  return (
    <AppProviders
      account={account}
      initialAccountData={signedInAccount ? undefined : null}
      avatarSync={Boolean(signedInAccount)}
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
      {modal}
    </AppProviders>
  );
}
