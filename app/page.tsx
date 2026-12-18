import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LandingPage } from "@/components/marketing/landing-page";
import {
  SESSION_COOKIE_NAME,
  SessionConfigError,
  getSessionSecret,
  isSessionSecretConfigured,
  readSessionToken,
} from "@/lib/session";

export const metadata: Metadata = {
  title: { absolute: "Splitline — Training dashboard" },
};

export default async function HomePage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  let hasSession = false;
  if (token) {
    try {
      const secret = getSessionSecret();
      hasSession = (await readSessionToken(token, secret)) !== null;
    } catch (error) {
      if (!(error instanceof SessionConfigError)) throw error;
    }
  }

  if (hasSession) redirect("/calendar");

  return <LandingPage serverReady={isSessionSecretConfigured()} />;
}
