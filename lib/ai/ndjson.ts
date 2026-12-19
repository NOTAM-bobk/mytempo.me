/** Encode one server-sent event as a newline-delimited JSON line. */
export function encodeNdjsonEvent(event: unknown): string {
  return `${JSON.stringify(event)}\n`;
}

/**
 * Read newline-delimited JSON from a streaming response body. Partial lines
 * are buffered until their newline arrives, and a final line without a
 * newline is still delivered.
 */
export async function readNdjsonStream<T>(
  body: ReadableStream<Uint8Array>,
  onEvent: (event: T) => void,
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const deliver = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    onEvent(JSON.parse(trimmed) as T);
  };

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newline = buffer.indexOf("\n");
      while (newline !== -1) {
        const line = buffer.slice(0, newline);
        buffer = buffer.slice(newline + 1);
        deliver(line);
        newline = buffer.indexOf("\n");
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) deliver(buffer);
  } finally {
    reader.releaseLock();
  }
}
