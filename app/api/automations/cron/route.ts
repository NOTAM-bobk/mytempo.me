import { NextResponse, type NextRequest } from "next/server";
import { jsonError } from "@/lib/http";
import { runScheduledAutomations } from "@/lib/automation-engine";
import {
  AutomationStoreError,
  deleteAutomationAccount,
  isAutomationStoreConfigured,
  listAutomationAccounts,
} from "@/lib/automation-store";
import { persistRunOutcome } from "@/lib/automation-server";
import { readSessionToken } from "@/lib/session";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Stop taking new accounts after this much time; the rest run next hour. */
const TIME_BUDGET_MS = 48_000;
const MAX_ACCOUNTS_PER_RUN = 50;

function authorized(request: NextRequest): NextResponse | null {
  const secret = process.env.CRON_SECRET?.trim() ?? "";
  if (!secret) {
    return jsonError(
      503,
      "config_error",
      "Scheduled automation is not set up. Add CRON_SECRET to this deployment.",
    );
  }
  const header = request.headers.get("authorization") ?? "";
  if (header !== `Bearer ${secret}`) {
    return jsonError(401, "unauthorized", "Scheduled automation needs the cron secret.");
  }
  return null;
}

async function runCron(request: NextRequest): Promise<NextResponse> {
  const denied = authorized(request);
  if (denied) return denied;
  if (!isAutomationStoreConfigured()) {
    return jsonError(
      503,
      "automation_store_not_configured",
      "Background automation storage is not configured on this deployment.",
    );
  }

  const startedAt = Date.now();
  let accounts;
  try {
    accounts = await listAutomationAccounts(MAX_ACCOUNTS_PER_RUN);
  } catch (error) {
    if (error instanceof AutomationStoreError) {
      return jsonError(error.status, error.code, error.message);
    }
    return jsonError(
      500,
      "internal_error",
      "Something went wrong on the server. Try again.",
    );
  }

  let processed = 0;
  let updated = 0;
  let recaps = 0;
  let planned = 0;
  let stoppedEarly = false;
  const errors: string[] = [];

  for (const account of accounts) {
    if (Date.now() - startedAt > TIME_BUDGET_MS) {
      stoppedEarly = true;
      break;
    }
    const session = await readSessionToken(account.sessionToken);
    if (!session) {
      // The stored session expired or was revoked. Stop background runs for
      // this athlete; reconnecting and saving rules creates a new row.
      await deleteAutomationAccount({
        stravaAthleteId: account.stravaAthleteId,
        intervalsAthleteId: account.intervalsAthleteId,
      }).catch(() => undefined);
      continue;
    }
    processed += 1;
    try {
      const outcome = await runScheduledAutomations({
        session,
        rules: account.rules,
        units: account.units,
        state: account.state,
        signal: request.signal,
      });
      updated += outcome.results.filter(
        (item) => item.status === "updated",
      ).length;
      recaps += outcome.generatedRecaps;
      planned += outcome.createdPlanned.length;
      errors.push(...outcome.errors.slice(0, 3));
      await persistRunOutcome(account, outcome.session, {
        state: outcome.state,
        dropProviders: outcome.dropProviders,
      });
    } catch (error) {
      if (error instanceof AutomationStoreError) {
        errors.push(error.message);
      } else {
        errors.push("One account could not run. It will retry next hour.");
      }
    }
  }

  return NextResponse.json({
    ok: true,
    accounts: accounts.length,
    processed,
    updated,
    recaps,
    planned,
    stoppedEarly,
    errors: errors.slice(0, 10),
  });
}

/** Vercel Cron calls GET with Authorization: Bearer <CRON_SECRET>. */
export async function GET(request: NextRequest) {
  return runCron(request);
}

export async function POST(request: NextRequest) {
  return runCron(request);
}
