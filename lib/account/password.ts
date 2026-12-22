import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";

/**
 * Password hashing for zone2 accounts. scrypt is built into Node and needs
 * no native module, so the same code runs on Vercel and Cloudflare Workers.
 */
export const SCRYPT_N = 32_768;
export const SCRYPT_R = 8;
export const SCRYPT_P = 1;
const SCRYPT_KEY_BYTES = 64;
const SCRYPT_SALT_BYTES = 16;
const SCRYPT_MAX_MEMORY = 64 * 1024 * 1024;

function derive(
  password: string,
  salt: Buffer,
  n: number,
  r: number,
  p: number,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(
      password,
      salt,
      SCRYPT_KEY_BYTES,
      { N: n, r, p, maxmem: SCRYPT_MAX_MEMORY },
      (error, derivedKey) => {
        if (error) reject(error);
        else resolve(derivedKey as Buffer);
      },
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SCRYPT_SALT_BYTES);
  const derived = await derive(password, salt, SCRYPT_N, SCRYPT_R, SCRYPT_P);
  return [
    "scrypt",
    String(SCRYPT_N),
    String(SCRYPT_R),
    String(SCRYPT_P),
    salt.toString("base64url"),
    derived.toString("base64url"),
  ].join("$");
}

function parseHash(stored: string): {
  n: number;
  r: number;
  p: number;
  salt: Buffer;
  hash: Buffer;
} | null {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return null;
  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  if (
    !Number.isInteger(n) ||
    !Number.isInteger(r) ||
    !Number.isInteger(p) ||
    n < 16_384 ||
    n > 262_144 ||
    n > 2 ** 20 ||
    (n & (n - 1)) !== 0 ||
    r < 8 ||
    r > 16 ||
    p < 1 ||
    p > 4
  ) {
    return null;
  }
  try {
    const salt = Buffer.from(parts[4] ?? "", "base64url");
    const hash = Buffer.from(parts[5] ?? "", "base64url");
    if (salt.length < 16 || hash.length !== SCRYPT_KEY_BYTES) return null;
    return { n, r, p, salt, hash };
  } catch {
    return null;
  }
}

export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const parsed = parseHash(stored);
  if (!parsed) return false;
  try {
    const derived = await derive(
      password,
      parsed.salt,
      parsed.n,
      parsed.r,
      parsed.p,
    );
    return (
      derived.length === parsed.hash.length &&
      timingSafeEqual(derived, parsed.hash)
    );
  } catch {
    return false;
  }
}

let dummyHash: Promise<string> | null = null;

/**
 * Spend the same work as a real password check when an email is unknown, so
 * login timing does not reveal which emails have accounts.
 */
export async function verifyDummyPassword(password: string): Promise<void> {
  dummyHash ??= hashPassword("zone2-not-a-real-account-password");
  const stored = await dummyHash;
  await verifyPassword(password, stored);
}
