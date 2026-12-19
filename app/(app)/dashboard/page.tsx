import type { Metadata } from "next";
import { DashboardOverview } from "@/components/dashboard/dashboard-overview";
import { requireIntervalsSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Dashboard",
};

export default async function DashboardPage() {
  await requireIntervalsSession();
  return <DashboardOverview />;
}
