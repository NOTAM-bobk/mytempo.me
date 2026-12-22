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
export type XmlElementMatch = {
  /** Text inside the opening tag, without the tag name and brackets. */
  attributes: string;
  /** Text between the opening and closing tags. Empty for self-closing tags. */
  body: string;
  selfClosing: boolean;
};

type ScannedTag = {
  start: number;
  end: number;
  local: string;
  closing: boolean;
  selfClosing: boolean;
  attributes: string;
};

const TAG_NAME = /^[A-Za-z_][\w.:-]*$/;
const MAX_TAG_NAME_LENGTH = 64;

/**
 * Index just after a comment, CDATA section, declaration, or processing
 * instruction that starts at `start`. Returns `start` for normal tags and
 * null when the construct never closes.
 */
function skipMarkup(xml: string, start: number): number | null {
  let openLength: number;
  let close: string;
  if (xml.startsWith("<!--", start)) {
    openLength = 4;
    close = "-->";
  } else if (xml.startsWith("<![CDATA[", start)) {
    openLength = 9;
    close = "]]>";
  } else if (xml.startsWith("<?", start)) {
    openLength = 2;
    close = "?>";
  } else if (xml.startsWith("<!", start)) {
    openLength = 2;
    close = ">";
  } else {
    return start;
  }
  const end = xml.indexOf(close, start + openLength);
  return end < 0 ? null : end + close.length;
}

function readTagAt(xml: string, start: number): ScannedTag | null {
  let index = start + 1;
  if (index >= xml.length) return null;
  let closing = false;
  if (xml.charCodeAt(index) === 47 /* / */) {
    closing = true;
    index += 1;
  }
  const nameStart = index;
  while (index < xml.length) {
    const code = xml.charCodeAt(index);
    if (
      code === 62 /* > */ ||
      code === 47 /* / */ ||
      code === 60 /* < */ ||
      code === 32 ||
      code === 9 ||
      code === 10 ||
      code === 13
    ) {
      break;
    }
    index += 1;
  }
  const rawName = xml.slice(nameStart, index);
  if (
    rawName.length === 0 ||
    rawName.length > MAX_TAG_NAME_LENGTH ||
    !TAG_NAME.test(rawName)
  ) {
    return null;
  }
  const gt = xml.indexOf(">", index);
  if (gt < 0) return null;
  let attributes = xml.slice(index, gt);
  const selfClosing = !closing && attributes.trimEnd().endsWith("/");
  if (selfClosing) attributes = attributes.trimEnd().slice(0, -1);
  const colon = rawName.lastIndexOf(":");
  const local = (colon >= 0 ? rawName.slice(colon + 1) : rawName).toLowerCase();
  return { start, end: gt + 1, local, closing, selfClosing, attributes };
}

/**
 * Collect elements with the given local name (namespace prefix optional) in
 * one forward pass. A lazy tag regex becomes quadratic when an opening tag
 * has no closing tag, so uploads need this linear scanner. Scanning stops at
 * the first opening tag that has no closing tag.
 */
export function scanXmlElements(
  xml: string,
  localName: string,
  limit: number = Number.POSITIVE_INFINITY,
): XmlElementMatch[] {
  const target = localName.toLowerCase();
  const results: XmlElementMatch[] = [];
  let pos = 0;
  while (results.length < limit) {
    const lt = xml.indexOf("<", pos);
    if (lt < 0) break;
    const skipped = skipMarkup(xml, lt);
    if (skipped === null) break;
    if (skipped !== lt) {
      pos = skipped;
      continue;
    }
    const tag = readTagAt(xml, lt);
    if (!tag) {
      const gt = xml.indexOf(">", lt + 1);
      if (gt < 0) break;
      pos = gt + 1;
      continue;
    }
    if (tag.closing || tag.local !== target) {
      pos = tag.end;
      continue;
    }
    if (tag.selfClosing) {
      results.push({ attributes: tag.attributes, body: "", selfClosing: true });
      pos = tag.end;
      continue;
    }

    // Find the matching close tag, counting nested tags of the same name.
    let depth = 1;
    let scan = tag.end;
    let closeStart = -1;
    let closeEnd = -1;
    while (scan < xml.length) {
      const next = xml.indexOf("<", scan);
      if (next < 0) break;
      const innerSkipped = skipMarkup(xml, next);
      if (innerSkipped === null) break;
      if (innerSkipped !== next) {
        scan = innerSkipped;
        continue;
      }
      const inner = readTagAt(xml, next);
      if (!inner) {
        const gt = xml.indexOf(">", next + 1);
        if (gt < 0) break;
        scan = gt + 1;
        continue;
      }
      scan = inner.end;
      if (inner.local !== target) continue;
      if (inner.closing) {
        depth -= 1;
        if (depth === 0) {
          closeStart = inner.start;
          closeEnd = inner.end;
          break;
        }
      } else if (!inner.selfClosing) {
        depth += 1;
      }
    }
    if (closeStart < 0) break;
    results.push({
      attributes: tag.attributes,
      body: xml.slice(tag.end, closeStart),
      selfClosing: false,
    });
    pos = closeEnd;
  }
  return results;
}

/** First element with the given local name, or null. */
export function firstXmlElement(
  xml: string,
  localName: string,
): XmlElementMatch | null {
  return scanXmlElements(xml, localName, 1)[0] ?? null;
}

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
