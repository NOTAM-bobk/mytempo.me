import type { Metadata } from "next";
import { CalendarOverview } from "@/components/app/calendar-overview";

export const metadata: Metadata = {
  title: "Calendar",
};

export default function CalendarPage() {
  return <CalendarOverview />;
}
