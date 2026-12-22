import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthScreen } from "@/components/auth/auth-screen";
import { isAccountStoreConfigured } from "@/lib/account/supabase";
import { isGoogleAuthConfigured } from "@/lib/auth/google-config";
import {
  providersFromSession,
  sessionHomePath,
} from "@/lib/providers";
import { readSessionFromCookies } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Sign in",
  description:
    "Sign in to your zone2.fyi account with Gmail or your email and password.",
  alternates: { canonical: "/login" },
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  const session = await readSessionFromCookies();
  if (session && (session.account || session.demo)) {
    redirect(
      sessionHomePath(providersFromSession(session), Boolean(session.account)),
    );
  }

  const params = await searchParams;
  const errorCode = typeof params.error === "string" ? params.error : null;

  return (
    <AuthScreen
      mode="login"
      googleEnabled={isGoogleAuthConfigured()}
      accountsReady={isAccountStoreConfigured()}
      initialError={errorCode}
    />
  );
}
