import { type NextRequest } from "next/server";
import { z } from "zod";
import {
  ACCOUNT_DATA_SECTIONS,
  ACCOUNT_SECTION_MAX_BYTES,
  isAccountDataSection,
  type AccountDataSnapshot,
} from "@/lib/account/data";
import {
  accountErrorResponse,
  noStoreJson,
  rateLimitResponse,
  readAccountSession,
  readJsonBody,
} from "@/lib/account/route-helpers";
import {
  AccountDataValidationError,
  emptyAccountDataSnapshot,
  normalizeAccountSection,
  normalizeStoredSection,
} from "@/lib/account/server-data";
import {
  getAccountData,
  saveAccountDataSection,
} from "@/lib/account/supabase";
import { jsonError } from "@/lib/http";
import { accountSyncLimiter } from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";

const MAX_BODY_BYTES = 320 * 1024;

const saveBodySchema = z
  .object({
    section: z.enum(ACCOUNT_DATA_SECTIONS),
    data: z.unknown(),
  })
  .strict();

/** Everything saved on the backend for this account. */
export async function GET() {
  const session = await readAccountSession();
  if (!session) {
    return jsonError(
      401,
      "account_required",
      "Sign in to your zone2 account to continue.",
    );
  }
  try {
    const row = await getAccountData(session.account.id);
    const snapshot: AccountDataSnapshot = row
      ? {
          settings: normalizeStoredSection("settings", row.settings),
          progress: normalizeStoredSection("progress", row.progress),
          brain: normalizeStoredSection("brain", row.brain),
          automation: normalizeStoredSection("automation", row.automation),
          customMetrics: normalizeStoredSection(
            "customMetrics",
            row.customMetrics,
          ),
          updatedAt: row.updatedAt,
        }
      : emptyAccountDataSnapshot();
    return noStoreJson({ ok: true, data: snapshot });
  } catch (error) {
    return accountErrorResponse(error);
  }
}

/** Save one synced section: settings, progress, brain, automation, or custom metrics. */
export async function PUT(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "This request came from another site.");
  }
  const session = await readAccountSession();
  if (!session) {
    return jsonError(
      401,
      "account_required",
      "Sign in to your zone2 account to continue.",
    );
  }
  const limit = accountSyncLimiter.check(session.account.id);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);

  const parsedBody = await readJsonBody(request, MAX_BODY_BYTES);
  if (!parsedBody.ok) return parsedBody.response;
  const parsed = saveBodySchema.safeParse(parsedBody.body);
  if (!parsed.success) {
    return jsonError(
      400,
      "validation_error",
      "Choose a data section to save.",
      { field: "section" },
    );
  }
  const section = parsed.data.section;
  if (!isAccountDataSection(section)) {
    return jsonError(400, "validation_error", "Choose a data section to save.", {
      field: "section",
    });
  }

  let serialized: string;
  try {
    serialized = JSON.stringify(parsed.data.data);
  } catch {
    return jsonError(400, "validation_error", "Send valid data to save.", {
      field: "data",
    });
  }
  if (serialized === undefined || serialized.length > ACCOUNT_SECTION_MAX_BYTES[section]) {
    return jsonError(413, "validation_error", "This data is too large to sync.", {
      field: "data",
    });
  }

  let normalized: unknown;
  try {
    normalized = normalizeAccountSection(section, parsed.data.data);
  } catch (error) {
    if (error instanceof AccountDataValidationError) {
      return jsonError(400, "validation_error", error.message, {
        field: "data",
      });
    }
    throw error;
  }

  try {
    await saveAccountDataSection(session.account.id, section, normalized);
    return noStoreJson({
      ok: true,
      section,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    return accountErrorResponse(error);
  }
}
