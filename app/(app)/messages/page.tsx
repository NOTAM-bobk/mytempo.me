import type { Metadata } from "next";
import { MessagesView } from "@/components/messages/messages-view";
import type { MessageSource } from "@/lib/messages/types";
import { providersFromSession } from "@/lib/providers";
import { requireSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Messages",
};

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{
    source?: string | string[];
    contact?: string | string[];
  }>;
}) {
  const session = await requireSession();
  const intervalsConnected = providersFromSession(session).intervals;
  const demo = session.demo === true;
  const params = await searchParams;
  const raw = Array.isArray(params.source) ? params.source[0] : params.source;
  const initialSource: MessageSource | null =
    raw === "mytempo" || raw === "intervals" ? raw : null;
  // A coach's public ID opens that direct chat in Zone2 Group, for example
  // from the Message button on a coach's athlete page.
  const rawContact = Array.isArray(params.contact)
    ? params.contact[0]
    : params.contact;
  const contact = rawContact ? rawContact.trim().toUpperCase() : "";
  const initialContact = /^Z2-[A-Z2-9]{8}$/.test(contact) ? contact : null;
  return (
    <MessagesView
      initialSource={initialSource}
      initialContact={initialContact}
      intervalsConnected={intervalsConnected}
      demo={demo}
    />
  );
}
