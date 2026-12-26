/** Settings is a popup at this address; it opens over the current page. */
export const SETTINGS_PATH = "/settings";

/**
 * Query marker on a page address that tells the app shell to open Settings.
 * The /settings route redirects to the home page with this marker so settings
 * still opens as a popup after a full page load.
 */
export const SETTINGS_OPEN_PARAM = "open";
export const SETTINGS_OPEN_VALUE = "settings";

/** Set by the /settings redirect so the popup closes to the home page. */
export const SETTINGS_DIRECT_PARAM = "direct";
