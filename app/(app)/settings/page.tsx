import { cookies } from "next/headers";
import { SettingsRedirect } from "@/components/app/settings-redirect";
import {
  ACCOUNT_MODE_COOKIE,
  parseAccountModeCookie,
} from "@/lib/account-mode";
import { providersFromSession, sessionHomePath } from "@/lib/providers";
import { requireSession } from "@/lib/session-server";
import {
  SETTINGS_DIRECT_PARAM,
  SETTINGS_OPEN_PARAM,
  SETTINGS_OPEN_VALUE,
} from "@/lib/settings-route";

/**
 * Settings has no page of its own. A direct visit, refresh, or OAuth return
 * sends the person to their home page with a marker, and the app shell opens
 * the Settings popup there. The browser adds the section hash on the way out
 * because a server redirect would drop it (the app shell streams first).
 */
export default async function SettingsRedirectPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [session, params, cookieStore] = await Promise.all([
    requireSession(),
    searchParams,
    cookies(),
  ]);
  const accountMode = parseAccountModeCookie(
    cookieStore.get(ACCOUNT_MODE_COOKIE)?.value,
  );
  const home = sessionHomePath(
    providersFromSession(session),
    Boolean(session.account),
    accountMode,
  );
  const query = new URLSearchParams();
  query.set(SETTINGS_OPEN_PARAM, SETTINGS_OPEN_VALUE);
  query.set(SETTINGS_DIRECT_PARAM, "1");
  for (const [key, value] of Object.entries(params)) {
    if (key === SETTINGS_OPEN_PARAM || key === SETTINGS_DIRECT_PARAM) continue;
    if (Array.isArray(value)) {
      for (const item of value) query.append(key, item);
    } else if (typeof value === "string") {
      query.append(key, value);
    }
  }
  return <SettingsRedirect destination={`${home}?${query.toString()}`} />;
}
