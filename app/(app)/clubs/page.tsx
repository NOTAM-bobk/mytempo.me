import type { Metadata } from "next";
import { ClubsComingSoon } from "@/components/coach/clubs-coming-soon";
import { CoachModeGate } from "@/components/coach/coach-mode-gate";
import { requireSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Clubs",
};

export default async function ClubsPage() {
  const session = await requireSession();
  return (
    <CoachModeGate account={session.account ?? null}>
      <ClubsComingSoon />
    </CoachModeGate>
  );
}
