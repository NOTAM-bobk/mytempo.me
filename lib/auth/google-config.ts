export type GoogleAuthConfig = {
  clientId: string;
  clientSecret: string;
};

const CLIENT_ID_PATTERN = /^[A-Za-z0-9._-]{8,200}$/;
const CLIENT_SECRET_PATTERN = /^[\x21-\x7E]{8,256}$/;

/**
 * Server-only Google OAuth settings for "Continue with Gmail".
 * Create a Web application OAuth client in Google Cloud Console and add
 * https://zone2.fyi/api/auth/callback/google (and the local callback) as an
 * authorized redirect URI.
 */
export function getGoogleAuthConfig(): GoogleAuthConfig | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() ?? "";
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() ?? "";
  if (!clientId || !clientSecret) return null;
  if (!CLIENT_ID_PATTERN.test(clientId)) return null;
  if (!CLIENT_SECRET_PATTERN.test(clientSecret)) return null;
  return { clientId, clientSecret };
}

export function isGoogleAuthConfigured(): boolean {
  return getGoogleAuthConfig() !== null;
}
