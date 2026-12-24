import type { Metadata } from "next";
import { CoachModeGate } from "@/components/coach/coach-mode-gate";
import { CoachTodayView } from "@/components/coach/coach-today-view";
import { requireSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Today",
};

export default async function CoachTodayPage() {
  const session = await requireSession();
  return (
    <CoachModeGate account={session.account ?? null}>
      <CoachTodayView />
    </CoachModeGate>
  );
}
