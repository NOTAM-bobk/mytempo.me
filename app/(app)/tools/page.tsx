import type { Metadata } from "next";
import { ConnectRequired } from "@/components/app/connect-required";
import { ToolsView } from "@/components/tools/tools-view";
import { TOOL_IDS, type ToolId } from "@/lib/tool-ids";
import { providersFromSession } from "@/lib/providers";
import { requireSession } from "@/lib/session-server";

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

function requestedToolId(
  value: string | string[] | undefined,
): ToolId | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return null;
  return parseToolId(raw);
}

export default async function ToolsPage({
  searchParams,
}: {
  searchParams: Promise<{ tool?: string | string[] }>;
}) {
  const [session, params] = await Promise.all([
    requireSession(),
    searchParams,
  ]);
  const providers = providersFromSession(session);
  const hasTrainingData = Boolean(
    session.demo || (session.apiKey && session.athleteId) || session.garminApiKey,
  );
  // Sessions without training data but with an account can still use the
  // calculators and build curves from uploaded activity files.
  if (!hasTrainingData && !session.account) {
    return <ConnectRequired title="Tools" provider="wearable" />;
  }
  const requested = requestedToolId(params.tool);
  const initialTool = hasTrainingData
    ? (requested ?? "zones")
    : (requested ?? "curves");
  return (
    <ToolsView
      initialTool={initialTool}
      intervalsConnected={providers.intervals}
      filesOnly={!hasTrainingData}
    />
  );
}
