/**
 * Profile icon helpers. The chosen image is cropped to a square and resized on
 * the device into a small data URL. Signed-in accounts save the data URL to
 * their zone2 account through /api/account/avatar so the icon follows them to
 * other devices. Guests and demo sessions keep it in localStorage only.
 */

export const PROFILE_AVATAR_STORAGE_KEY = "splitline:profile-avatar:v1";
export const PROFILE_AVATAR_SIZE = 256;
export const PROFILE_AVATAR_MAX_FILE_BYTES = 8 * 1024 * 1024;
export const PROFILE_AVATAR_MAX_DATA_URL_LENGTH = 700_000;
export const PROFILE_AVATAR_ACCEPT =
  "image/png,image/jpeg,image/webp,image/gif";

const AVATAR_DATA_URL_PATTERN =
  /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

/** True for a PNG, JPEG, or WebP data URL that is safe to render as an image. */
export function isValidAvatarDataUrl(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= PROFILE_AVATAR_MAX_DATA_URL_LENGTH &&
    AVATAR_DATA_URL_PATTERN.test(value)
  );
}

/** Read a stored avatar. Missing, corrupt, or unexpected values return null. */
export function parseStoredAvatar(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  return isValidAvatarDataUrl(trimmed) ? trimmed : null;
}

/** Validate a picked file before decoding it. Returns an error message or null. */
export function validateAvatarFile(file: {
  type: string;
  size: number;
}): string | null {
  if (!/^image\/(?:png|jpeg|webp|gif)$/i.test(file.type)) {
    return "Choose a PNG, JPG, WebP, or GIF image.";
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return "That file is empty. Choose another image.";
  }
  if (file.size > PROFILE_AVATAR_MAX_FILE_BYTES) {
    return "Choose an image up to 8 MB.";
  }
  return null;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () =>
      reject(new Error("The image could not be opened. Try another file."));
    image.src = url;
  });
}

/**
 * Decode an image file, crop it to a centered square, and return a small
 * 256 × 256 WebP data URL (JPEG when WebP is not available).
 */
export async function fileToAvatarDataUrl(
  file: File,
  size: number = PROFILE_AVATAR_SIZE,
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await loadImage(objectUrl);
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    if (width <= 0 || height <= 0) {
      throw new Error("The image could not be read. Try another file.");
    }
    const side = Math.min(width, height);
    const sourceX = (width - side) / 2;
    const sourceY = (height - side) / 2;

    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("This browser cannot resize the image.");
    }
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(image, sourceX, sourceY, side, side, 0, 0, size, size);

    let dataUrl = canvas.toDataURL("image/webp", 0.86);
    if (!dataUrl.startsWith("data:image/webp")) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.86);
    }
    if (!isValidAvatarDataUrl(dataUrl)) {
      throw new Error(
        "The image could not be saved. Try a smaller PNG or JPG image.",
      );
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
