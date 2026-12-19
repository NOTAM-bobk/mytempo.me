import type { Metadata } from "next";
import { SettingsPanel } from "@/components/settings/settings-panel";
import { serverAiConfig } from "@/lib/ai/config";
import { providersFromSession } from "@/lib/providers";
import { requireSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Settings",
};

export default async function SettingsPage() {
  const session = await requireSession();
  const aiSource = session.aiApiKey
    ? "session"
    : serverAiConfig()
      ? "server"
      : null;
  return (
    <SettingsPanel
      providers={providersFromSession(session)}
      aiSource={aiSource}
    />
  );
}
