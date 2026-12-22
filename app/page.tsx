import type { Metadata, Viewport } from "next";
import { redirect } from "next/navigation";
import { LandingPage } from "@/components/marketing/landing-page";
import {
  providersFromSession,
  sessionHomePath,
} from "@/lib/providers";
import { readSessionFromCookies } from "@/lib/session-server";

const SITE_TITLE = "zone2.fyi — Your training week, at your own tempo";
const SITE_DESCRIPTION =
  "zone2.fyi is a private training dashboard for endurance athletes. It brings intervals.icu and Garmin Connect together: plan sessions, read every activity, and follow fitness and recovery in one place.";

// The landing page always uses the ivory paper surface, so its browser
// chrome and native controls match it even when the app theme is dark.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#faf9f5",
  colorScheme: "light",
};

export const metadata: Metadata = {
  title: { absolute: SITE_TITLE },
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: "zone2.fyi",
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
  if (session) {
    redirect(
      sessionHomePath(providersFromSession(session), Boolean(session.account)),
    );
  }

  return <LandingPage />;
}
