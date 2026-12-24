import { NextResponse } from "next/server";
import { METRIC_SANDBOX_HTML } from "@/lib/activity-files/custom-metrics";

/**
 * GET /api/activity-files/metric-sandbox
 * Static document loaded inside a sandboxed iframe to run user metric
 * formulas. It has its own strict CSP: scripts and eval only, no network.
 * API routes skip the page middleware, so this policy is the only one the
 * frame sees. The document never reads user data or secrets.
 */
export function GET() {
  const response = new NextResponse(METRIC_SANDBOX_HTML, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Security-Policy":
        "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; connect-src 'none'; img-src 'none'; style-src 'none'; base-uri 'none'; form-action 'none'",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  });
  return response;
}
