import type { Metadata } from "next";
import { AiChat } from "@/components/ai/ai-chat";
import { providersFromSession } from "@/lib/providers";
import { requireSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "AI Coach",
};

export default async function AiPage() {
  const session = await requireSession();
  return <AiChat providers={providersFromSession(session)} />;
}
