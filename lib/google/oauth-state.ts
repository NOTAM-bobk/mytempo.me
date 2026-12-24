import { z } from "zod";
import { getKeyMaterial } from "@/lib/session";

/**
 * Short-lived, encrypted cookie that holds the pending Google OAuth state and
 * which connection (Tasks or Calendar) the person is connecting.
 */

export const GOOGLE_OAUTH_COOKIE = "splitline_google_oauth";
export const GOOGLE_OAUTH_COOKIE_PATH = "/api/google/oauth";
export const GOOGLE_OAUTH_TTL_SECONDS = 600;

const TOKEN_VERSION = "v1";
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const HKDF_SALT = encoder.encode("splitline.googleOAuth.salt.v1");
const HKDF_INFO = encoder.encode("splitline.googleOAuth.key.v1");
const TOKEN_AAD = encoder.encode("splitline.googleOAuth.state.v1");

export type GoogleReturnTo = "/settings";

const oauthStateSchema = z
  .object({
    v: z.literal(1),
    state: z.string().regex(/^[A-Za-z0-9_-]{16,200}$/),
    kind: z.enum(["tasks", "calendar"]),
    returnTo: z.enum(["/settings"]),
    iat: z.number().int().nonnegative(),
    exp: z.number().int().positive(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.exp <= value.iat || value.exp - value.iat > 900) {
      ctx.addIssue({ code: "custom", message: "OAuth state lifetime is invalid." });
    }
  });

export type GoogleOAuthState = z.infer<typeof oauthStateSchema>;
export type GoogleOAuthStateInput = Pick<
  GoogleOAuthState,
  "state" | "kind" | "returnTo"
>;

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
  const padded =
    value.replace(/-/g, "+").replace(/_/g, "/") +
    "=".repeat((4 - (value.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return bytes;
  } catch {
    return null;
  }
}

async function deriveKey(): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey(
    "raw",
    encoder.encode(getKeyMaterial()),
    "HKDF",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: HKDF_SALT, info: HKDF_INFO },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function createGoogleOAuthStateToken(
  input: GoogleOAuthStateInput,
  nowMs: number = Date.now(),
): Promise<string> {
  const issuedAt = Math.floor(nowMs / 1_000);
  const payload: GoogleOAuthState = oauthStateSchema.parse({
    ...input,
    v: 1,
    iat: issuedAt,
    exp: issuedAt + GOOGLE_OAUTH_TTL_SECONDS,
  });
  const key = await deriveKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: TOKEN_AAD },
    key,
    encoder.encode(JSON.stringify(payload)),
  );
  return `${TOKEN_VERSION}.${bytesToBase64Url(iv)}.${bytesToBase64Url(new Uint8Array(ciphertext))}`;
}

export async function readGoogleOAuthStateToken(
  token: string | null | undefined,
  nowMs: number = Date.now(),
): Promise<GoogleOAuthState | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [version, ivPart, cipherPart] = parts;
  if (version !== TOKEN_VERSION || !ivPart || !cipherPart) return null;
  const iv = base64UrlToBytes(ivPart);
  const ciphertext = base64UrlToBytes(cipherPart);
  if (!iv || iv.length !== 12 || !ciphertext || ciphertext.length < 17) {
    return null;
  }
  try {
    const key = await deriveKey();
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv, additionalData: TOKEN_AAD },
      key,
      ciphertext,
    );
    const parsed = oauthStateSchema.safeParse(
      JSON.parse(decoder.decode(plaintext)) as unknown,
    );
    if (!parsed.success) return null;
    if (parsed.data.exp <= Math.floor(nowMs / 1_000)) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

export function googleOAuthStateCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: GOOGLE_OAUTH_COOKIE_PATH,
    maxAge: GOOGLE_OAUTH_TTL_SECONDS,
  };
}

export function clearGoogleOAuthStateCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: GOOGLE_OAUTH_COOKIE_PATH,
    maxAge: 0,
    expires: new Date(0),
  };
}

/** Create a random OAuth state value (base64url, URL safe). */
export function createGoogleOAuthState(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return bytesToBase64Url(bytes);
}
