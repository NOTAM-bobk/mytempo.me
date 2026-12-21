import {
  automationRuleSchema,
  type AutomationRule,
} from "@/lib/automation";
import {
  deleteAutomationAccount,
  updateAutomationAccount,
  type AutomationServerState,
  type StoredAutomationAccount,
} from "@/lib/automation-store";
import { providersFromSession } from "@/lib/providers";
import {
  createSessionToken,
  sessionCredentials,
  type SessionInput,
  type SessionPayload,
} from "@/lib/session";
import type { UnitSystem } from "@/lib/units";

/** Server helpers shared by the automation routes and the Strava webhook. */

export const MAX_SERVER_RULES = 50;

/** Keep only complete, valid rules (each needs an ID to track its state). */
export function parseRuleList(raw: unknown): AutomationRule[] {
  if (!Array.isArray(raw)) return [];
  const rules: AutomationRule[] = [];
  for (const item of raw.slice(0, MAX_SERVER_RULES)) {
    const parsed = automationRuleSchema.safeParse(item);
    if (parsed.success && parsed.data.id) {
      rules.push(parsed.data as AutomationRule);
    }
  }
  return rules;
}

export async function issueStoredSessionToken(
  session: SessionPayload,
): Promise<string> {
  return createSessionToken(sessionCredentials(session));
}

function withoutProvider(
  input: SessionInput,
  provider: "strava" | "intervals",
): SessionInput {
  const next: SessionInput = { ...input };
  if (provider === "strava") {
    delete next.stravaAccessToken;
    delete next.stravaRefreshToken;
    delete next.stravaExpiresAt;
    delete next.stravaAthleteId;
    delete next.stravaAthleteName;
    delete next.stravaConnectedAt;
    delete next.stravaScope;
  } else {
    delete next.apiKey;
    delete next.athleteId;
  }
  return next;
}

function hasConnectedProvider(input: SessionInput): boolean {
  const providers = providersFromSession(input);
  return Boolean(providers.intervals || providers.strava || providers.garmin);
}

/**
 * Save a background job outcome: fresh state and a re-issued session token
 * (so the stored token keeps its 30 day life while automations run). When a
 * provider rejected its key, that provider is removed from the stored session;
 * with no providers left the whole row is deleted.
 */
export async function persistRunOutcome(
  account: StoredAutomationAccount,
  session: SessionPayload,
  patch: {
    state?: AutomationServerState;
    rules?: AutomationRule[];
    units?: UnitSystem;
    dropProviders?: ("strava" | "intervals")[];
  },
): Promise<void> {
  const dropped = new Set(patch.dropProviders ?? []);
  let next = sessionCredentials(session);
  for (const provider of dropped) next = withoutProvider(next, provider);

  if (!hasConnectedProvider(next)) {
    await deleteAutomationAccount({
      stravaAthleteId: account.stravaAthleteId,
      intervalsAthleteId: account.intervalsAthleteId,
    });
    return;
  }

  const token = await createSessionToken(next);
  await updateAutomationAccount(account.id, {
    sessionToken: token,
    ...(patch.state !== undefined ? { state: patch.state } : {}),
    ...(patch.rules !== undefined ? { rules: patch.rules } : {}),
    ...(patch.units !== undefined ? { units: patch.units } : {}),
    ...(dropped.has("strava") ? { stravaAthleteId: null } : {}),
    ...(dropped.has("intervals") ? { intervalsAthleteId: null } : {}),
  });
}

/** Best-effort removal of stored background automation for an athlete. */
export async function forgetStoredAutomation(identity: {
  stravaAthleteId?: string | null;
  intervalsAthleteId?: string | null;
}): Promise<void> {
  try {
    await deleteAutomationAccount(identity);
  } catch {
    // Removing a connection must still work when storage is down.
  }
}
