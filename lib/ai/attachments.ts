import type { ChatAttachment, ChatImageAttachment } from "./chat-events";

/**
 * Chat attachment limits and helpers. Images are downscaled and re-encoded in
 * the browser before upload; text files are read and truncated. The server
 * repeats these limits in the chat route schema.
 */

export const MAX_CHAT_ATTACHMENTS = 4;
export const CHAT_ATTACHMENT_TEXT_MAX_CHARS = 12_000;
export const CHAT_ATTACHMENT_IMAGE_MAX_DIMENSION = 1024;
export const CHAT_ATTACHMENT_IMAGE_DATA_URL_MAX_CHARS = 1_500_000;
export const CHAT_ATTACHMENT_IMAGE_MAX_SOURCE_BYTES = 12 * 1024 * 1024;
export const CHAT_ATTACHMENT_TEXT_MAX_SOURCE_BYTES = 1024 * 1024;

export const CHAT_IMAGE_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
] as const;

export const CHAT_TEXT_EXTENSIONS = [
  "txt",
  "md",
  "markdown",
  "csv",
  "tsv",
  "json",
  "log",
  "yml",
  "yaml",
] as const;

const TEXT_APPLICATION_TYPES = [
  "application/json",
  "application/x-ndjson",
  "application/xml",
  "text/xml",
] as const;

const TRUNCATION_MARKER = "\n\n[Truncated to fit the attachment limit.]";

export const CHAT_ATTACHMENT_ACCEPT = [
  ...CHAT_IMAGE_MIME_TYPES,
  ...CHAT_TEXT_EXTENSIONS.map((extension) => `.${extension}`),
  "text/*",
].join(",");

export function isSupportedImageMimeType(
  value: string,
): value is (typeof CHAT_IMAGE_MIME_TYPES)[number] {
  return (CHAT_IMAGE_MIME_TYPES as readonly string[]).includes(
    value.toLowerCase(),
  );
}

export function getFileExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

export type AttachmentFileLike = { name: string; type: string; size: number };

export type AttachmentClassification =
  | { kind: "image" }
  | { kind: "file" }
  | { kind: "unsupported"; reason: string };

export function classifyAttachmentFile(
  file: AttachmentFileLike,
): AttachmentClassification {
  const mime = (file.type || "").toLowerCase();
  if (isSupportedImageMimeType(mime)) return { kind: "image" };
  if (mime.startsWith("image/")) {
    return {
      kind: "unsupported",
      reason: `${file.name} is not a supported image. Use PNG, JPEG, WebP, or GIF.`,
    };
  }
  const extension = getFileExtension(file.name);
  const isTextMime =
    mime.startsWith("text/") ||
    (TEXT_APPLICATION_TYPES as readonly string[]).includes(mime);
  const isTextExtension = (CHAT_TEXT_EXTENSIONS as readonly string[]).includes(
    extension,
  );
  if (isTextMime || isTextExtension) return { kind: "file" };
  return {
    kind: "unsupported",
    reason: `${file.name} is not a supported file. Add images or text files like TXT, MD, CSV, or JSON.`,
  };
}

export function validateAttachmentFile(
  file: AttachmentFileLike,
): { ok: true; kind: "image" | "file" } | { ok: false; reason: string } {
  if (file.size <= 0) return { ok: false, reason: `${file.name} is empty.` };
  const classification = classifyAttachmentFile(file);
  if (classification.kind === "unsupported") {
    return { ok: false, reason: classification.reason };
  }
  if (
    classification.kind === "image" &&
    file.size > CHAT_ATTACHMENT_IMAGE_MAX_SOURCE_BYTES
  ) {
    return {
      ok: false,
      reason: `${file.name} is larger than 12 MB. Choose a smaller image.`,
    };
  }
  if (
    classification.kind === "file" &&
    file.size > CHAT_ATTACHMENT_TEXT_MAX_SOURCE_BYTES
  ) {
    return {
      ok: false,
      reason: `${file.name} is larger than 1 MB. Choose a smaller text file.`,
    };
  }
  return { ok: true, kind: classification.kind };
}

export function clampAttachmentText(text: string): string {
  const normalized = text.replace(/\r\n/g, "\n");
  if (normalized.length <= CHAT_ATTACHMENT_TEXT_MAX_CHARS) return normalized;
  return `${normalized.slice(
    0,
    CHAT_ATTACHMENT_TEXT_MAX_CHARS - TRUNCATION_MARKER.length,
  )}${TRUNCATION_MARKER}`;
}

export function formatAttachmentSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function loadImageElement(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not read that image."));
    image.src = url;
  });
}

async function encodeImage(
  file: File,
  maxDimension: number,
  quality: number,
): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImageElement(url);
    const longest = Math.max(image.naturalWidth, image.naturalHeight);
    if (!Number.isFinite(longest) || longest <= 0) {
      throw new Error("Could not read that image.");
    }
    const scale = Math.min(1, maxDimension / longest);
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not read that image.");
    // JPEG has no alpha channel, so fill transparent areas with white first.
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    return canvas.toDataURL("image/jpeg", quality);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Downscale and re-encode an image so it fits the chat request budget. */
export async function createImageAttachment(
  file: File,
): Promise<ChatImageAttachment> {
  const attempts = [
    { dimension: CHAT_ATTACHMENT_IMAGE_MAX_DIMENSION, quality: 0.82 },
    { dimension: 768, quality: 0.75 },
    { dimension: 512, quality: 0.68 },
  ] as const;
  let dataUrl = "";
  for (const attempt of attempts) {
    dataUrl = await encodeImage(file, attempt.dimension, attempt.quality);
    if (dataUrl.length <= CHAT_ATTACHMENT_IMAGE_DATA_URL_MAX_CHARS) break;
  }
  if (!dataUrl || dataUrl.length > CHAT_ATTACHMENT_IMAGE_DATA_URL_MAX_CHARS) {
    throw new Error(`${file.name} is too large to attach. Choose a smaller image.`);
  }
  return {
    kind: "image",
    name: file.name.slice(0, 120),
    mimeType: "image/jpeg",
    dataUrl,
  };
}

export async function createFileAttachment(
  file: File,
): Promise<Extract<ChatAttachment, { kind: "file" }>> {
  const raw = await file.text();
  const text = clampAttachmentText(raw).trim();
  if (!text) throw new Error(`${file.name} is empty.`);
  return {
    kind: "file",
    name: file.name.slice(0, 120),
    mimeType: file.type || "text/plain",
    text,
  };
}

export async function createChatAttachment(file: File): Promise<ChatAttachment> {
  const validation = validateAttachmentFile(file);
  if (!validation.ok) throw new Error(validation.reason);
  return validation.kind === "image"
    ? createImageAttachment(file)
    : createFileAttachment(file);
}
