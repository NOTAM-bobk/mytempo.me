import type { AccountMode } from "@/lib/prefs";

/**
 * Cookie that remembers the selected account mode so server redirects can
 * send a returning coach straight back to the coach view.
 */
export const ACCOUNT_MODE_COOKIE = "zone2_account_mode";
const ACCOUNT_MODE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

/** Save the account mode in a long-lived cookie on this device. */
export function writeAccountModeCookie(mode: AccountMode): void {
  if (typeof document === "undefined") return;
  document.cookie = `${ACCOUNT_MODE_COOKIE}=${mode}; Path=/; Max-Age=${ACCOUNT_MODE_MAX_AGE_SECONDS}; SameSite=Lax`;
}

export function clearAccountModeCookie(): void {
  if (typeof document === "undefined") return;
  document.cookie = `${ACCOUNT_MODE_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
}

export function parseAccountModeCookie(
  value: string | undefined,
): AccountMode | null {
  if (value === "coach" || value === "athlete") return value;
  return null;
}
