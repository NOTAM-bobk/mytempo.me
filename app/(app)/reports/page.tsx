import type { Metadata } from "next";
import { ReportsView } from "@/components/dashboard/reports-view";
import { requireIntervalsSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Progress reports",
};

export default async function ReportsPage() {
  await requireIntervalsSession();
  return <ReportsView />;
}
