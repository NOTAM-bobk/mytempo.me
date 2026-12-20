import type { Metadata } from "next";
import { ToolsView, type ToolId } from "@/components/tools/tools-view";
import { requireIntervalsSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Tools",
};

const TOOL_IDS: readonly ToolId[] = [
  "zones",
  "insta",
  "curves",
  "predictor",
  "splits",
  "shoes",
  "convert",
  "form",
  "stamina",
  "age",
];

function parseToolId(value: string | string[] | undefined): ToolId {
  const raw = Array.isArray(value) ? value[0] : value;
  return TOOL_IDS.includes(raw as ToolId) ? (raw as ToolId) : "zones";
}

export default async function ToolsPage({
  searchParams,
}: {
  searchParams: Promise<{ tool?: string | string[] }>;
}) {
  await requireIntervalsSession();
  const params = await searchParams;
  return <ToolsView initialTool={parseToolId(params.tool)} />;
}
