import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LandingPage } from "@/components/marketing/landing-page";
import {
  providersFromSession,
  sessionHomePath,
} from "@/lib/providers";
import { readSessionFromCookies } from "@/lib/session-server";

const SITE_TITLE = "mytempo.me — Training dashboard";
const SITE_DESCRIPTION =
  "mytempo.me is a calm training dashboard for intervals.icu and Garmin Connect. See your calendar, activities, fitness, and recovery in one place.";

export const metadata: Metadata = {
  title: { absolute: SITE_TITLE },
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: "mytempo.me",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: "/",
  },
  twitter: {
    card: "summary",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
};

export default async function HomePage() {
  const session = await readSessionFromCookies();
  if (session) redirect(sessionHomePath(providersFromSession(session)));

  return <LandingPage />;
}
