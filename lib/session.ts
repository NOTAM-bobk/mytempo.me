import { z } from "zod";

export const SESSION_COOKIE_NAME = "splitline_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;

const TOKEN_VERSION = "v1";
const TOKEN_AAD = new TextEncoder().encode("splitline.session.v1");
const HKDF_SALT = new TextEncoder().encode("splitline.session.salt.v1");
const HKDF_INFO = new TextEncoder().encode("splitline.session.key.v1");
const encoder = new TextEncoder();
const decoder = new TextDecoder();

/**
 * The cookie is encrypted with this key by default, so the app works with no
 * hosting secrets. A deployment can set SESSION_SECRET (32+ characters) to use
 * its own key instead.
 */
const BUILT_IN_KEY_MATERIAL =
  "splitline.session.built-in-key.v1.2f6c1d8e4b9a7c3e5d0f9a1b6c8e2d4f";
const MIN_OVERRIDE_SECRET_LENGTH = 32;

const sessionPayloadSchema = z.object({
  v: z.literal(1),
  sid: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/),
  apiKey: z.string().min(8).max(256),
  athleteId: z.string().regex(/^i\d{1,12}$/),
  iat: z.number().int().nonnegative(),
  exp: z.number().int().positive(),
});

export type SessionPayload = z.infer<typeof sessionPayloadSchema>;
export type SessionInput = {
  apiKey: string;
  athleteId: string;
};

function getKeyMaterial(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  return configured && configured.length >= MIN_OVERRIDE_SECRET_LENGTH
    ? configured
    : BUILT_IN_KEY_MATERIAL;
}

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

async function deriveAesKey(secret: string): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    "HKDF",
    false,
    ["deriveKey"],
  );

  return crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: HKDF_SALT,
      info: HKDF_INFO,
    },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function createSessionToken(
  input: SessionInput,
  nowMs: number = Date.now(),
): Promise<string> {
  if (
    !/^[\x21-\x7E]{8,256}$/.test(input.apiKey) ||
    !/^i\d{1,12}$/.test(input.athleteId)
  ) {
    throw new Error("Cannot create a session from invalid credentials.");
  }

  const issuedAt = Math.floor(nowMs / 1_000);
  const payload: SessionPayload = {
    v: 1,
    sid: bytesToBase64Url(crypto.getRandomValues(new Uint8Array(16))),
    apiKey: input.apiKey,
    athleteId: input.athleteId,
    iat: issuedAt,
    exp: issuedAt + SESSION_TTL_SECONDS,
  };

  const key = await deriveAesKey(getKeyMaterial());
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: TOKEN_AAD },
    key,
    encoder.encode(JSON.stringify(payload)),
  );

  return `${TOKEN_VERSION}.${bytesToBase64Url(iv)}.${bytesToBase64Url(new Uint8Array(ciphertext))}`;
}

export async function readSessionToken(
  token: string | null | undefined,
  nowMs: number = Date.now(),
): Promise<SessionPayload | null> {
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
    const key = await deriveAesKey(getKeyMaterial());
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv, additionalData: TOKEN_AAD },
      key,
      ciphertext,
    );

    const parsed: unknown = JSON.parse(decoder.decode(plaintext));
    const payload = sessionPayloadSchema.safeParse(parsed);
    if (!payload.success) return null;

    const nowSeconds = Math.floor(nowMs / 1_000);
    if (payload.data.exp <= nowSeconds) return null;
    if (
      payload.data.exp <= payload.data.iat ||
      payload.data.exp - payload.data.iat > SESSION_TTL_SECONDS
    ) {
      return null;
    }

    return payload.data;
  } catch {
    return null;
  }
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}

export function clearSessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: 0,
    expires: new Date(0),
  };
}
