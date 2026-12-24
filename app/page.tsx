import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { JsonLd } from "@/components/content/json-ld";
import {
  ACCOUNT_MODE_COOKIE,
  parseAccountModeCookie,
} from "@/lib/account-mode";
import { LandingPage } from "@/components/marketing/landing-page";
import { siteGraphSchema } from "@/lib/content/schema";
import { shareMetadata } from "@/lib/content/site";
import {
  providersFromSession,
  sessionHomePath,
} from "@/lib/providers";
import { readSessionFromCookies } from "@/lib/session-server";

const SITE_TITLE = "zone2.fyi — Your training week, at your own tempo";
const SITE_DESCRIPTION =
  "A private training dashboard for runners, cyclists, and triathletes. Bring intervals.icu and Garmin Connect together to plan, review, and follow recovery.";

// The landing page always uses the white surface, so its browser chrome and
// native controls match it even when the app theme is dark.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
  colorScheme: "light",
};

export const metadata: Metadata = {
  title: { absolute: SITE_TITLE },
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
  ...shareMetadata({ title: SITE_TITLE, description: SITE_DESCRIPTION, path: "/" }),
};

export default async function HomePage() {
  const session = await readSessionFromCookies();
  if (session) {
    const accountMode = parseAccountModeCookie(
      (await cookies()).get(ACCOUNT_MODE_COOKIE)?.value,
    );
    redirect(
      sessionHomePath(
        providersFromSession(session),
        Boolean(session.account),
        accountMode,
      ),
    );
  }

  return (
    <>
      <JsonLd data={siteGraphSchema} />
      <LandingPage />
    </>
  );
}
