import type { Metadata } from "next";
import { MessagesView } from "@/components/messages/messages-view";
import type { MessageSource } from "@/lib/messages/types";
import { requireSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Messages",
};

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ source?: string | string[] }>;
}) {
  await requireSession();
  const params = await searchParams;
  const raw = Array.isArray(params.source) ? params.source[0] : params.source;
  const initialSource: MessageSource | null =
    raw === "mytempo" || raw === "intervals" ? raw : null;
  return <MessagesView initialSource={initialSource} />;
}
