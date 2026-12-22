import type { NextRequest } from "next/server";
import { jsonError } from "@/lib/http";
import { searchPublicAccounts } from "@/lib/account/supabase";
import { authorizeMessageRequest, messageErrorResponse, noStoreJson } from "@/lib/messages/route-helpers";

/**
 * GET /api/messages/mytempo/people?q=...
 * Find Zone2 accounts by public ID, or by display name when that account
 * turned on name search. Only public fields are returned.
 */
export async function GET(request: NextRequest) {
  const auth = await authorizeMessageRequest(request, {
    allowAccountOnly: true,
  });
  if (!auth.ok) return auth.response;

  const raw = request.nextUrl.searchParams.get("q") ?? "";
  const query = raw.trim().slice(0, 80);
  if (raw.length > 80) {
    return jsonError(400, "validation_error", "Keep the search to 80 characters or fewer.");
  }
  if (!query) return noStoreJson({ people: [] });

  if (auth.demo) {
    return noStoreJson({ people: [] });
  }

  try {
    const excluded = auth.session.account?.publicId;
    const accounts = await searchPublicAccounts(query, excluded);
    return noStoreJson({
      people: accounts.map((account) => ({
        id: account.publicId,
        name: account.displayName,
        detail: null,
      })),
    });
  } catch (error) {
    return messageErrorResponse(error);
  }
}
