import type { Metadata } from "next";
import { CalendarView } from "@/components/calendar/calendar-view";
import { providersFromSession } from "@/lib/providers";
import { requireIntervalsSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Calendar",
};

export default async function CalendarPage() {
  const session = await requireIntervalsSession();
  return (
    <CalendarView providers={providersFromSession(session)} />
  );
}
