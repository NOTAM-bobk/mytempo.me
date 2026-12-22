import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ProgressView } from "@/components/progress/progress-view";
import {
  providersFromSession,
  sessionHomePath,
} from "@/lib/providers";
import { requireSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Progress",
};

export default async function ProgressPage() {
  const session = await requireSession();
  const providers = providersFromSession(session);
  if (!providers.intervals && !providers.garmin) {
    redirect(sessionHomePath(providers, Boolean(session.account)));
  }
  return <ProgressView providers={providers} />;
}
