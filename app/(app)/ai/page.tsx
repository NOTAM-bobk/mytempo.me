import type { Metadata } from "next";
import { AiChat } from "@/components/ai/ai-chat";
import { providersFromSession } from "@/lib/providers";
import { requireSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "AI",
};

export default async function AiPage() {
  const session = await requireSession();
  return (
    <div className="mx-auto w-full max-w-3xl">
      <AiChat providers={providersFromSession(session)} />
    </div>
  );
}
