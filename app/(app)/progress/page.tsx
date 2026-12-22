import type { Metadata } from "next";
import { ConnectRequired } from "@/components/app/connect-required";
import { ProgressView } from "@/components/progress/progress-view";
import { providersFromSession } from "@/lib/providers";
import { requireSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Progress",
};

export default async function ProgressPage() {
  const session = await requireSession();
  const providers = providersFromSession(session);
  if (!providers.intervals && !providers.garmin) {
    return <ConnectRequired title="Progress" provider="wearable" />;
  }
  return <ProgressView providers={providers} />;
}
