import { z } from "zod";

export const PUBLIC_ID_PREFIX = "Z2-";
export const PUBLIC_ID_BODY_LENGTH = 8;
/** Public IDs are easy to read aloud: no 0/O or 1/I. */
export const PUBLIC_ID_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
export const PUBLIC_ID_PATTERN = /^Z2-[A-Z2-9]{8}$/;
export const ACCOUNT_EMAIL_MAX = 254;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;
export const DISPLAY_NAME_MAX = 60;

export type AccountInfo = {
  id: string;
  email: string;
  publicId: string;
  displayName: string;
  namePublic: boolean;
};

export function normalizePublicId(value: string): string {
  return value.trim().toUpperCase();
}

export function isPublicId(value: string): boolean {
  return PUBLIC_ID_PATTERN.test(normalizePublicId(value));
}

/** Public display name for messages and account lookup. Never an email. */
export function publicDisplayName(displayName: string | null | undefined): string {
  const cleaned = (displayName ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length > 0 ? cleaned.slice(0, DISPLAY_NAME_MAX) : "Zone2 athlete";
}

export function cleanDisplayNameInput(value: string): string {
  return value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export const accountEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(ACCOUNT_EMAIL_MAX, "Keep your email to 254 characters or fewer.")
  .refine(
    (value) =>
      value.length >= 3 &&
      value.length <= ACCOUNT_EMAIL_MAX &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
    "Enter a valid email address.",
  );

export const accountPasswordSchema = z
  .string()
  .min(PASSWORD_MIN, "Use at least 8 characters for your password.")
  .max(PASSWORD_MAX, "Keep your password to 128 characters or fewer.")
  .refine((value) => value.trim().length > 0, "Enter a password.");

export const accountDisplayNameSchema = z
  .string()
  .transform(cleanDisplayNameInput)
  .pipe(
    z
      .string()
      .max(DISPLAY_NAME_MAX, "Keep your display name to 60 characters or fewer.")
      .refine(
        (value) => value.length === 0 || value.length >= 2,
        "Use at least 2 characters for your display name, or leave it blank.",
      ),
  );

export const accountSignupSchema = z
  .object({
    email: accountEmailSchema,
    password: accountPasswordSchema,
  })
  .strict();

export const accountLoginSchema = z
  .object({
    email: accountEmailSchema,
    password: z
      .string()
      .min(1, "Enter your password.")
      .max(PASSWORD_MAX, "Keep your password to 128 characters or fewer."),
  })
  .strict();

export const accountProfileSchema = z
  .object({
    displayName: accountDisplayNameSchema,
    namePublic: z.boolean(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.namePublic && value.displayName.length < 2) {
      ctx.addIssue({
        code: "custom",
        path: ["displayName"],
        message: "Add a display name before turning on name search.",
      });
    }
  });

export type AccountProfileInput = z.infer<typeof accountProfileSchema>;
