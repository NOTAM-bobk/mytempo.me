import type { Metadata } from "next";
import { ConnectRequired } from "@/components/app/connect-required";
import { ToolsView } from "@/components/tools/tools-view";
import { TOOL_IDS, type ToolId } from "@/lib/tool-ids";
import { providersFromSession } from "@/lib/providers";
import { readTrainingDataSession } from "@/lib/session-server";

export const metadata: Metadata = {
  title: "Tools",
};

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
  const session = await readTrainingDataSession();
  if (!session) return <ConnectRequired title="Tools" provider="wearable" />;
  const params = await searchParams;
  const providers = providersFromSession(session);
  return (
    <ToolsView
      initialTool={parseToolId(params.tool)}
      intervalsConnected={providers.intervals}
    />
  );
}
