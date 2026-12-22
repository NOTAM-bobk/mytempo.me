import { redirect } from "next/navigation";
import "uplot/dist/uPlot.min.css";
import "leaflet/dist/leaflet.css";
import { AppShell } from "@/components/app/app-shell";
import { AppProviders } from "@/components/providers/app-providers";
import { providersFromSession } from "@/lib/providers";
import {
  loadAccountAvatar,
  loadAccountDataSnapshot,
} from "@/lib/account/server-data";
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
  const signedInAccount = account && session.demo !== true ? account : null;
  const [initialAccountData, initialAvatar] = signedInAccount
    ? await Promise.all([
        loadAccountDataSnapshot(signedInAccount.id),
        loadAccountAvatar(signedInAccount.id),
      ])
    : [null, null];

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
      initialAvatar={initialAvatar}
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
    </AppProviders>
  );
}
