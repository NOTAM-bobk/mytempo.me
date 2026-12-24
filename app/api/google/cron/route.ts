import { NextResponse, type NextRequest } from "next/server";
import { runGoogleBackgroundSync } from "@/lib/google/background";
import { GoogleSyncStoreError } from "@/lib/google/sync-store";
import { jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function checkSecret(request: NextRequest): NextResponse | null {
  const secret = process.env.CRON_SECRET?.trim() ?? "";
  if (!secret) {
    return jsonError(
      503,
      "cron_not_configured",
      "Background Google sync is not set up on this deployment. Add CRON_SECRET.",
    );
  }
  const header = request.headers.get("authorization") ?? "";
  if (header !== `Bearer ${secret}`) {
    return jsonError(
      401,
      "unauthorized",
      "Background Google sync needs the cron secret.",
    );
  }
  return null;
}

async function run(request: NextRequest): Promise<NextResponse> {
  const denied = checkSecret(request);
  if (denied) return denied;
  try {
    const result = await runGoogleBackgroundSync({ signal: request.signal });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof GoogleSyncStoreError) {
      return jsonError(error.status, error.code, error.message);
    }
    return jsonError(
      500,
      "internal_error",
      "Background Google sync failed. Try again.",
    );
  }
}

/** Hourly background sync, called by Vercel Cron or the Worker trigger. */
export async function GET(request: NextRequest) {
  return run(request);
}

export async function POST(request: NextRequest) {
  return run(request);
}
