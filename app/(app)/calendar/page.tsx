import type { Metadata } from "next";
import { CalendarView } from "@/components/calendar/calendar-view";
import { requireIntervalsSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Calendar",
};

export default async function CalendarPage() {
  await requireIntervalsSession();
  return <CalendarView />;
}
