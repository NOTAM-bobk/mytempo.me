import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  hasConnectionKeys,
  keysFromSession,
  loadStoredConnectionKeys,
  persistConnectionKeys,
  saveStoredConnectionKeys,
  deleteStoredConnectionKeys,
  withoutConnectionKeys,
  type ConnectionKeys,
} from "@/lib/account/connections";
import {
  noStoreJson,
  rateLimitResponse,
  readAccountSession,
  readJsonBody,
} from "@/lib/account/route-helpers";
import { jsonError } from "@/lib/http";
import { providersFromSession } from "@/lib/providers";
import { accountProfileLimiter } from "@/lib/security/rate-limit";
import { isSameOriginRequest } from "@/lib/security/same-origin";
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  sessionCookieOptions,
  sessionCredentials,
  type SessionInput,
} from "@/lib/session";

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("sync") }).strict(),
  z.object({ action: z.literal("save") }).strict(),
  z.object({ action: z.literal("delete") }).strict(),
  z.object({
    action: z.literal("setStorage"),
    storage: z.enum(["account", "local"]),
  }).strict(),
]);

async function issueCookie(
  next: SessionInput,
  payload: Record<string, unknown>,
): Promise<NextResponse> {
  const token = await createSessionToken(next);
  const response = noStoreJson(payload);
  response.cookies.set(SESSION_COOKIE_NAME, token, sessionCookieOptions());
  return response;
}

/**
 * Manage how connection keys are stored for the signed-in account.
 *
 * - sync: merge keys saved on the account into this browser's cookie once
 *   after sign-in, and save keys that only exist in this browser to the
 *   account (account storage is the default).
 * - save: switch back to account storage and upload this browser's keys.
 * - setStorage local: remove the account copy and keep keys on this device
 *   only.
 * - delete: remove all saved keys from the account and this device, keeping
 *   the account itself signed in.
 */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "This request came from another site.");
  }
  const session = await readAccountSession();
  if (!session) {
    return jsonError(
      401,
      "account_required",
      "Sign in to your zone2 account to manage connection keys.",
    );
  }
  const limit = accountProfileLimiter.check(session.account.id);
  if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);

  const parsedBody = await readJsonBody(request, 1_024);
  if (!parsedBody.ok) return parsedBody.response;
  const parsed = bodySchema.safeParse(parsedBody.body);
  if (!parsed.success) {
    return jsonError(400, "validation_error", "Choose a key storage action.");
  }

  const accountId = session.account.id;
  const localKeys = keysFromSession(session);
  const next: SessionInput = {
    ...sessionCredentials(session),
    account: session.account,
  };

  try {
    if (parsed.data.action === "sync") {
      if (session.keyStore === "local") {
        const providers = providersFromSession(next);
        return noStoreJson({
          ok: true,
          keyStorage: "local",
          hasSavedKeys: false,
          providers,
        });
      }
      let stored: ConnectionKeys | null = null;
      let loadFailed = false;
      try {
        stored = await loadStoredConnectionKeys(accountId);
      } catch {
        loadFailed = true;
      }
      if (loadFailed) {
        // Do not mark the cookie synced when saved keys could not be read, or
        // this device would never try to load them again.
        return jsonError(
          502,
          "account_store_unreachable",
          "Could not load your saved keys. Try again.",
        );
      }
      const merged: ConnectionKeys = { ...(stored ?? {}), ...localKeys };
      // Account storage is the default: if only this browser has keys, save
      // them now. Existing account keys are not written again.
      let saveFailed = false;
      if (!stored && hasConnectionKeys(merged)) {
        try {
          await saveStoredConnectionKeys(accountId, merged);
        } catch {
          saveFailed = true;
        }
      }
      const refreshed: SessionInput = {
        ...sessionCredentials(session),
        ...merged,
        account: session.account,
      };
      if (!saveFailed) refreshed.keysSynced = true;
      delete refreshed.keyStore;
      const providers = providersFromSession(refreshed);
      return issueCookie(refreshed, {
        ok: true,
        keyStorage: "account",
        hasSavedKeys: hasConnectionKeys(merged),
        providers,
      });
    }

    if (parsed.data.action === "delete") {
      await deleteStoredConnectionKeys(accountId);
      const cleared = withoutConnectionKeys(next);
      const providers = providersFromSession(cleared);
      return issueCookie(cleared, {
        ok: true,
        keyStorage: "account",
        hasSavedKeys: false,
        providers,
      });
    }

    if (parsed.data.action === "setStorage") {
      if (parsed.data.storage === "local") {
        await deleteStoredConnectionKeys(accountId);
        next.keyStore = "local";
        delete next.keysSynced;
        const providers = providersFromSession(next);
        return issueCookie(next, {
          ok: true,
          keyStorage: "local",
          hasSavedKeys: false,
          providers,
        });
      }
      const mode = await persistConnectionKeys(session, next, {
        saveToAccount: true,
      });
      const providers = providersFromSession(next);
      return issueCookie(next, {
        ok: true,
        keyStorage: mode,
        hasSavedKeys: hasConnectionKeys(keysFromSession(next)),
        providers,
      });
    }

    // action === "save"
    const mode = await persistConnectionKeys(session, next, {
      saveToAccount: true,
    });
    const providers = providersFromSession(next);
    return issueCookie(next, {
      ok: true,
      keyStorage: mode,
      hasSavedKeys: hasConnectionKeys(keysFromSession(next)),
      providers,
    });
  } catch {
    return jsonError(
      502,
      "account_store_error",
      "Could not update your saved keys. Try again.",
    );
  }
}

export function GET() {
  return jsonError(405, "method_not_allowed", "Use POST for this endpoint.");
}
