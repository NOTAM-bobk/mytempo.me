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
  "gear",
  "convert",
  "form",
  "stamina",
  "age",
];

function parseToolId(value: string | string[] | undefined): ToolId {
  const raw = Array.isArray(value) ? value[0] : value;
  // ?tool=shoes is the old name of the gear tracker; keep old links working.
  const normalized = raw === "shoes" ? "gear" : raw;
  return TOOL_IDS.includes(normalized as ToolId)
    ? (normalized as ToolId)
    : "zones";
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
