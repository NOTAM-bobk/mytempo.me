import type { Metadata } from "next";
import { ToolsView } from "@/components/tools/tools-view";
import { requireIntervalsSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Tools",
};

export default async function ToolsPage() {
  await requireIntervalsSession();
  return <ToolsView />;
}
