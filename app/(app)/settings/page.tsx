import type { Metadata } from "next";
import { SettingsPanel } from "@/components/settings/settings-panel";
import { providersFromSession } from "@/lib/providers";
import { requireSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Settings",
};

export default async function SettingsPage() {
  const session = await requireSession();
  return <SettingsPanel providers={providersFromSession(session)} />;
}
