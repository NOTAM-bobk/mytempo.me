import type { Metadata } from "next";
import { AutomationView } from "@/components/automation/automation-view";
import { providersFromSession } from "@/lib/providers";
import { requireIntervalsSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Automation",
};

export default async function AutomationPage() {
  const session = await requireIntervalsSession();
  return <AutomationView providers={providersFromSession(session)} />;
}
