import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LandingPage } from "@/components/marketing/landing-page";
import {
  providersFromSession,
  sessionHomePath,
} from "@/lib/providers";
import { readSessionFromCookies } from "@/lib/session-server";

export const metadata: Metadata = {
  title: { absolute: "Splitline — Training dashboard" },
};

export default async function HomePage() {
  const session = await readSessionFromCookies();
  if (session) redirect(sessionHomePath(providersFromSession(session)));

  return <LandingPage />;
}
