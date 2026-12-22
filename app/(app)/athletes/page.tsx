import type { Metadata } from "next";
import { AthletesView } from "@/components/coach/athletes-view";
import { CoachModeGate } from "@/components/coach/coach-mode-gate";
import { requireSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Athletes",
};

export default async function AthletesPage() {
  const session = await requireSession();
  return (
    <CoachModeGate account={session.account ?? null}>
      <AthletesView />
    </CoachModeGate>
  );
}
