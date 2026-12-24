import type { Metadata } from "next";
import { CoachCalendarView } from "@/components/coach/coach-calendar-view";
import { CoachModeGate } from "@/components/coach/coach-mode-gate";
import { requireSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Coach calendar",
};

export default async function CoachCalendarPage() {
  const session = await requireSession();
  return (
    <CoachModeGate account={session.account ?? null}>
      <CoachCalendarView />
    </CoachModeGate>
  );
}
