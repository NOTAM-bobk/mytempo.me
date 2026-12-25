import type { AccountDataSection, AccountDataSnapshot } from "@/lib/account/data";
import {
  isAccountStoreConfigured,
  getAccountAvatar,
  getAccountData,
  type AccountDataSection as StoredSection,
} from "@/lib/account/supabase";
import { parseCustomMetricList } from "@/lib/activity-files/custom-metrics";
import { parseStoredAvatar } from "@/lib/profile-avatar";
import { parseStoredRules } from "@/lib/automation";
import { DEFAULT_BRAIN_STATE, parseBrainStateValue } from "@/lib/brain";
import {
  DEFAULT_PREFERENCES,
  preferencesSchema,
} from "@/lib/prefs";
import {
  defaultProgressState,
  parseProgressStateValue,
} from "@/lib/progress/ledger";

export class AccountDataValidationError extends Error {
  constructor(
    readonly field: AccountDataSection,
    message: string,
  ) {
    super(message);
    this.name = "AccountDataValidationError";
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** Validate and normalize one synced section before it reaches the store. */
export function normalizeAccountSection(
  section: AccountDataSection,
  value: unknown,
): unknown {
  if (section === "settings") {
    const parsed = preferencesSchema.safeParse(value);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      throw new AccountDataValidationError(
        "settings",
        issue?.message ?? "Check your settings and try again.",
      );
    }
    return parsed.data;
  }
  if (section === "progress") {
    const parsed = parseProgressStateValue(value);
    if (!parsed) {
      throw new AccountDataValidationError(
        "progress",
        "Progress data is not valid. Reload the app and try again.",
      );
    }
    return parsed;
  }
  if (section === "brain") {
    const parsed = parseBrainStateValue(value);
    if (!parsed) {
      throw new AccountDataValidationError(
        "brain",
        "Athlete Brain data is not valid. Reload the app and try again.",
      );
    }
    return parsed;
  }
  if (section === "automation") {
    if (!Array.isArray(value)) {
      throw new AccountDataValidationError(
        "automation",
        "Automation rules are not valid. Reload the app and try again.",
      );
    }
    return parseStoredRules(JSON.stringify(value));
  }
  if (section === "customMetrics") {
    const parsed = parseCustomMetricList(value);
    if (!parsed) {
      throw new AccountDataValidationError(
        "customMetrics",
        "Custom metrics are not valid. Reload the app and try again.",
      );
    }
    return parsed;
  }
  throw new AccountDataValidationError(
    "settings",
    "Choose a data section to save.",
  );
}

/** Default backend data created with a new account. */
export function defaultAccountData(): Record<AccountDataSection, unknown> {
  return {
    settings: { ...DEFAULT_PREFERENCES },
    progress: defaultProgressState(),
    brain: { ...DEFAULT_BRAIN_STATE },
    automation: [],
    customMetrics: [],
  };
}

export function emptyAccountDataSnapshot(): AccountDataSnapshot {
  return {
    settings: null,
    progress: null,
    brain: null,
    automation: null,
    customMetrics: null,
    updatedAt: null,
  };
}

/**
 * Normalize one stored section. An invalid section becomes null so healthy
 * sections still load and the client can seed only the missing one.
 */
export function normalizeStoredSection(
  section: AccountDataSection,
  value: unknown,
): unknown | null {
  if (value === null || value === undefined) return null;
  try {
    return normalizeAccountSection(section, value);
  } catch {
    return null;
  }
}

/**
 * Read the saved account data for server rendering. Returns null when storage
 * is not configured or unavailable, so the app still loads without sync.
 */
export async function loadAccountDataSnapshot(
  accountId: string,
): Promise<AccountDataSnapshot | null> {
  if (!isAccountStoreConfigured()) return null;
  try {
    const row = await getAccountData(accountId);
    if (!row) return emptyAccountDataSnapshot();
    return {
      settings: normalizeStoredSection("settings", row.settings),
      progress: normalizeStoredSection("progress", row.progress),
      brain: normalizeStoredSection("brain", row.brain),
      automation: normalizeStoredSection("automation", row.automation),
      customMetrics: normalizeStoredSection(
        "customMetrics",
        row.customMetrics,
      ),
      updatedAt: row.updatedAt,
    };
  } catch {
    return null;
  }
}

/**
 * Profile icon saved with the account for server rendering. Returns null when
 * none is set, storage is not configured, or the value is not a safe image.
 */
export async function loadAccountAvatar(
  accountId: string,
): Promise<string | null> {
  if (!isAccountStoreConfigured()) return null;
  try {
    return parseStoredAvatar(await getAccountAvatar(accountId));
  } catch {
    return null;
  }
}

export type { StoredSection };
export { asRecord };
