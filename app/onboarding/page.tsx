import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { OnboardingFlow } from "@/components/onboarding/onboarding-flow";
import { AppProviders } from "@/components/providers/app-providers";
import { loadAccountDataSnapshot } from "@/lib/account/server-data";
import { providersFromSession } from "@/lib/providers";
import { readSessionFromCookies } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Welcome",
};

export default async function OnboardingPage() {
  const session = await readSessionFromCookies();
  if (!session) redirect("/");
  const account = session.account ?? null;
  if (!account) redirect("/");

  const initialAccountData =
    session.demo !== true ? await loadAccountDataSnapshot(account.id) : null;
  const providers = providersFromSession(session);

  return (
    <AppProviders account={account} initialAccountData={initialAccountData}>
      <OnboardingFlow
        account={account}
        providers={{
          intervals: providers.intervals,
          garmin: providers.garmin,
        }}
      />
    </AppProviders>
  );
}
