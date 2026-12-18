import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LandingPage } from "@/components/marketing/landing-page";
import { isSessionSecretConfigured } from "@/lib/session";
import { readSessionFromCookies } from "@/lib/session-server";

export const metadata: Metadata = {
  title: { absolute: "Splitline — Training dashboard" },
};

export default async function HomePage() {
  const session = await readSessionFromCookies();
  if (session) redirect("/calendar");

  return <LandingPage serverReady={isSessionSecretConfigured()} />;
}
