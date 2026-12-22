/** Small, safe helpers for reading GPX and TCX text. No DTD or entity expansion. */

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

/** Decode XML text for UTF-8 payloads and strip a leading byte-order mark. */
export function decodeXmlText(bytes: Uint8Array): string {
  let text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  return text;
}

/**
 * Remove document type declarations, processing instructions, and comments.
 * Activity files never need them, and dropping them keeps entity expansion
 * and external references out of the parser.
 */
export function stripXmlNoise(text: string): string {
  return text
    .replace(/<!DOCTYPE[^[>]*(?:\[[\s\S]*?\])?\s*>/gi, "")
    .replace(/<\?[\s\S]*?\?>/g, "")
    .replace(/<!--[\s\S]*?-->/g, "");
}

/** Decode the five XML entities and numeric character references. */
export function decodeXmlEntities(value: string): string {
  return value.replace(
    /&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g,
    (match, entity: string) => {
      const lower = entity.toLowerCase();
      if (lower in NAMED_ENTITIES) return NAMED_ENTITIES[lower]!;
      const codePoint =
        lower.startsWith("#x")
          ? Number.parseInt(lower.slice(2), 16)
          : lower.startsWith("#")
            ? Number.parseInt(lower.slice(1), 10)
            : Number.NaN;
      if (
        !Number.isInteger(codePoint) ||
        codePoint < 1 ||
        codePoint > 0x10ffff ||
        (codePoint >= 0xd800 && codePoint <= 0xdfff)
      ) {
        return match;
      }
      return String.fromCodePoint(codePoint);
    },
  );
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Inner text of the first matching leaf tag, with optional namespace prefix. */
export function firstXmlTag(
  block: string,
  names: readonly string[],
): string | null {
  for (const name of names) {
    const escaped = escapeRegExp(name);
    const regex = new RegExp(
      `<(?:[A-Za-z_][\\w.-]*:)?${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:[A-Za-z_][\\w.-]*:)?${escaped}\\s*>`,
      "i",
    );
    const match = regex.exec(block);
    if (match) return decodeXmlEntities((match[1] ?? "").trim());
  }
  return null;
}

/** First finite number inside one of the named leaf tags. */
export function firstXmlNumber(
  block: string,
  names: readonly string[],
): number | null {
  for (const name of names) {
    const text = firstXmlTag(block, [name]);
    if (text === null) continue;
    const value = Number.parseFloat(text);
    if (Number.isFinite(value)) return value;
  }
  return null;
}

/** Read a numeric attribute (single or double quoted) from an attribute list. */
export function xmlAttributeNumber(
  attributes: string,
  name: string,
): number | null {
  const regex = new RegExp(
    `(?:^|\\s)${escapeRegExp(name)}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`,
    "i",
  );
  const match = regex.exec(attributes);
  if (!match) return null;
  const text = (match[1] ?? match[2] ?? "").trim();
  if (text.length === 0) return null;
  const value = Number.parseFloat(text);
  return Number.isFinite(value) ? value : null;
}

/** Read a text attribute (single or double quoted) from an attribute list. */
export function xmlAttributeText(
  attributes: string,
  name: string,
): string | null {
  const regex = new RegExp(
    `(?:^|\\s)${escapeRegExp(name)}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`,
    "i",
  );
  const match = regex.exec(attributes);
  if (!match) return null;
  const text = decodeXmlEntities((match[1] ?? match[2] ?? "").trim());
  return text.length > 0 ? text : null;
}

/**
 * Parse an ISO 8601 time stamp. A time without a zone is treated as UTC so
 * results do not depend on the server's timezone.
 */
export function parseIsoTimeMs(value: string | null | undefined): number | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  let normalized = trimmed.replace(" ", "T");
  if (!/(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized)) normalized = `${normalized}Z`;
  const ms = Date.parse(normalized);
  return Number.isFinite(ms) ? ms : null;
}
