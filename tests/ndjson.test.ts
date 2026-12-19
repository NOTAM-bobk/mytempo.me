import { describe, expect, it } from "vitest";
import { encodeNdjsonEvent, readNdjsonStream } from "@/lib/ai/ndjson";

function streamFromChunks(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
}

describe("NDJSON helpers", () => {
  it("encodes one JSON event per line", () => {
    expect(encodeNdjsonEvent({ type: "status", label: "Thinking" })).toBe(
      '{"type":"status","label":"Thinking"}\n',
    );
  });

  it("reads events split across chunks and a final line without a newline", async () => {
    const events: unknown[] = [];
    await readNdjsonStream<unknown>(
      streamFromChunks([
        '{"type":"status","label":"Think',
        'ing"}\n\n{"type":"delta","te',
        'xt":"Hello"}\n{"type":"done","result":{"reply":"Hello"}}',
      ]),
      (event) => events.push(event),
    );

    expect(events).toEqual([
      { type: "status", label: "Thinking" },
      { type: "delta", text: "Hello" },
      { type: "done", result: { reply: "Hello" } },
    ]);
  });

  it("handles an empty stream", async () => {
    const events: unknown[] = [];
    await readNdjsonStream<unknown>(streamFromChunks([]), (event) =>
      events.push(event),
    );
    expect(events).toEqual([]);
  });
});
