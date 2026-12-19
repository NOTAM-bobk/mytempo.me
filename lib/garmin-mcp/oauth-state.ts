import { z } from "zod";
import { getKeyMaterial } from "@/lib/session";

/**
 * Short-lived, encrypted cookie that holds the pending Garmin MCP OAuth
 * request (PKCE verifier, state, and client registration) between the start
 * redirect and the callback.
 */

export const GARMIN_MCP_OAUTH_COOKIE = "splitline_mcp_oauth";
export const GARMIN_MCP_OAUTH_COOKIE_PATH = "/api/garmin-mcp/oauth";
export const GARMIN_MCP_OAUTH_TTL_SECONDS = 600;

const TOKEN_VERSION = "v1";
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const HKDF_SALT = encoder.encode("splitline.garminMcpOAuth.salt.v1");
const HKDF_INFO = encoder.encode("splitline.garminMcpOAuth.key.v1");
const TOKEN_AAD = encoder.encode("splitline.garminMcpOAuth.state.v1");

const printable = (min: number, max: number) =>
  new RegExp(`^[\\x21-\\x7E]{${min},${max}}$`);

const oauthStateSchema = z
  .object({
    v: z.literal(1),
    state: z.string().regex(/^[A-Za-z0-9_-]{16,200}$/),
    verifier: z.string().regex(/^[A-Za-z0-9_-]{43,128}$/),
    mcpUrl: z.string().regex(/^https?:\/\/[\x21-\x7E]{1,290}$/),
    redirectUri: z.string().regex(/^https?:\/\/[\x21-\x7E]{1,290}$/),
    tokenEndpoint: z.string().regex(/^https?:\/\/[\x21-\x7E]{1,400}$/),
    clientId: z.string().regex(printable(1, 300)),
    clientSecret: z.string().regex(printable(1, 600)).optional(),
    tokenAuthMethod: z.enum(["none", "client_secret_post"]),
    resource: z.string().regex(/^https?:\/\/[\x21-\x7E]{1,300}$/).optional(),
    scope: z.string().regex(/^[\x20-\x7E]{0,500}$/).optional(),
    iat: z.number().int().nonnegative(),
    exp: z.number().int().positive(),
  })
  .superRefine((value, ctx) => {
    if (value.exp <= value.iat || value.exp - value.iat > 900) {
      ctx.addIssue({ code: "custom", message: "OAuth state lifetime is invalid." });
    }
    if (value.tokenAuthMethod === "client_secret_post" && !value.clientSecret) {
      ctx.addIssue({
        code: "custom",
        path: ["clientSecret"],
        message: "A client secret is required for client_secret_post.",
      });
    }
  });

export type GarminMcpOAuthState = z.infer<typeof oauthStateSchema>;
export type GarminMcpOAuthStateInput = Omit<
  GarminMcpOAuthState,
  "v" | "iat" | "exp"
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

export async function createOAuthStateToken(
  input: GarminMcpOAuthStateInput,
  nowMs: number = Date.now(),
): Promise<string> {
  const issuedAt = Math.floor(nowMs / 1_000);
  const payload: GarminMcpOAuthState = oauthStateSchema.parse({
    ...input,
    v: 1,
    iat: issuedAt,
    exp: issuedAt + GARMIN_MCP_OAUTH_TTL_SECONDS,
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

export async function readOAuthStateToken(
  token: string | null | undefined,
  nowMs: number = Date.now(),
): Promise<GarminMcpOAuthState | null> {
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


export function oauthStateCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: GARMIN_MCP_OAUTH_COOKIE_PATH,
    maxAge: GARMIN_MCP_OAUTH_TTL_SECONDS,
  };
}

export function clearOAuthStateCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: GARMIN_MCP_OAUTH_COOKIE_PATH,
    maxAge: 0,
    expires: new Date(0),
  };
}
