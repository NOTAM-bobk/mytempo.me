import {
  cleanDisplayNameInput,
  DISPLAY_NAME_MAX,
  PUBLIC_ID_PATTERN,
  type AccountInfo,
} from "@/lib/account/rules";
import { defaultAccountData } from "@/lib/account/server-data";
import {
  ensureAccountData,
  ensureStoredAccount,
  isAccountStoreConfigured,
} from "@/lib/account/supabase";

const ACCOUNT_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Placeholder stored in the legacy mytempo_accounts.password_hash column for
 * accounts created through Better Auth. Real password hashes live only in
 * mytempo_auth_accounts and are managed by Better Auth.
 */
export const MANAGED_PASSWORD_PLACEHOLDER = "better-auth-managed-account";

export type AuthUserLike = {
  id?: unknown;
  email?: unknown;
  publicId?: unknown;
  displayName?: unknown;
  namePublic?: unknown;
};

/** Turn a Better Auth user into the account shape the app uses. */
export function accountInfoFromAuthUser(
  user: AuthUserLike | null | undefined,
): AccountInfo | null {
  if (!user) return null;
  const id = typeof user.id === "string" ? user.id : "";
  const email =
    typeof user.email === "string" ? user.email.trim().toLowerCase() : "";
  const publicId =
    typeof user.publicId === "string" ? user.publicId.trim().toUpperCase() : "";
  if (
    !ACCOUNT_ID_PATTERN.test(id) ||
    !email ||
    email.length > 254 ||
    !PUBLIC_ID_PATTERN.test(publicId)
  ) {
    return null;
  }
  const displayName = cleanDisplayNameInput(
    typeof user.displayName === "string" ? user.displayName : "",
  ).slice(0, DISPLAY_NAME_MAX);
  return {
    id,
    email,
    publicId,
    displayName,
    namePublic: user.namePublic === true,
  };
}

/**
 * Create the app profile row and default synced data for a new Better Auth
 * user. Runs once after user creation. Failures never block sign-up: the
 * profile row is repaired by the next profile save, and a missing data row is
 * filled by the app's normal sync on the first signed-in page load.
 */
export async function provisionAccountRecords(
  user: AuthUserLike,
): Promise<void> {
  const account = accountInfoFromAuthUser(user);
  if (!account || !isAccountStoreConfigured()) return;
  try {
    await ensureStoredAccount({
      id: account.id,
      email: account.email,
      passwordHash: MANAGED_PASSWORD_PLACEHOLDER,
      publicId: account.publicId,
      displayName: account.displayName,
      namePublic: account.namePublic,
    });
    await ensureAccountData(account.id, defaultAccountData());
  } catch (error) {
    console.warn(
      "zone2 account setup could not finish. It will be repaired on the next profile save or app load.",
      error instanceof Error ? error.message : "",
    );
  }
}
