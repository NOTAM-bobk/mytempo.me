import { describe, expect, it } from "vitest";
import {
  CHAT_ATTACHMENT_TEXT_MAX_CHARS,
  clampAttachmentText,
  classifyAttachmentFile,
  formatAttachmentSize,
  validateAttachmentFile,
} from "@/lib/ai/attachments";
import {
  appendTranscript,
  getSpeechRecognitionConstructor,
  speechErrorMessage,
} from "@/lib/ai/speech";

describe("chat attachment helpers", () => {
  it("classifies images and text files and rejects others", () => {
    expect(
      classifyAttachmentFile({ name: "run.png", type: "image/png", size: 100 }),
    ).toEqual({ kind: "image" });
    expect(
      classifyAttachmentFile({ name: "photo.HEIC", type: "image/heic", size: 100 }),
    ).toEqual({
      kind: "unsupported",
      reason: "photo.HEIC is not a supported image. Use PNG, JPEG, WebP, or GIF.",
    });
    expect(
      classifyAttachmentFile({ name: "plan.md", type: "", size: 100 }),
    ).toEqual({ kind: "file" });
    expect(
      classifyAttachmentFile({
        name: "data.json",
        type: "application/json",
        size: 100,
      }),
    ).toEqual({ kind: "file" });
    expect(
      classifyAttachmentFile({ name: "report.pdf", type: "application/pdf", size: 100 }),
    ).toEqual({
      kind: "unsupported",
      reason:
        "report.pdf is not a supported file. Add images or text files like TXT, MD, CSV, or JSON.",
    });
  });

  it("validates empty and oversized source files", () => {
    expect(
      validateAttachmentFile({ name: "empty.txt", type: "text/plain", size: 0 }),
    ).toEqual({ ok: false, reason: "empty.txt is empty." });
    expect(
      validateAttachmentFile({ name: "run.png", type: "image/png", size: 100 }),
    ).toEqual({ ok: true, kind: "image" });
    expect(
      validateAttachmentFile({
        name: "huge.png",
        type: "image/png",
        size: 13 * 1024 * 1024,
      }),
    ).toEqual({
      ok: false,
      reason: "huge.png is larger than 12 MB. Choose a smaller image.",
    });
    expect(
      validateAttachmentFile({
        name: "huge.txt",
        type: "text/plain",
        size: 2 * 1024 * 1024,
      }),
    ).toEqual({
      ok: false,
      reason: "huge.txt is larger than 1 MB. Choose a smaller text file.",
    });
  });

  it("normalizes and clamps text files", () => {
    expect(clampAttachmentText("line one\r\nline two")).toBe("line one\nline two");
    const long = "a".repeat(CHAT_ATTACHMENT_TEXT_MAX_CHARS + 500);
    const clamped = clampAttachmentText(long);
    expect(clamped.length).toBeLessThanOrEqual(CHAT_ATTACHMENT_TEXT_MAX_CHARS);
    expect(clamped.endsWith("[Truncated to fit the attachment limit.]")).toBe(
      true,
    );
  });

  it("formats attachment sizes", () => {
    expect(formatAttachmentSize(0)).toBe("");
    expect(formatAttachmentSize(512)).toBe("512 B");
    expect(formatAttachmentSize(2048)).toBe("2 KB");
    expect(formatAttachmentSize(1.5 * 1024 * 1024)).toBe("1.5 MB");
  });
});

describe("voice input helpers", () => {
  it("finds speech recognition constructors", () => {
    function FakeRecognition() {}
    expect(
      getSpeechRecognitionConstructor({ SpeechRecognition: FakeRecognition }),
    ).toBe(FakeRecognition);
    expect(
      getSpeechRecognitionConstructor({
        webkitSpeechRecognition: FakeRecognition,
      }),
    ).toBe(FakeRecognition);
    expect(getSpeechRecognitionConstructor({})).toBeNull();
    expect(getSpeechRecognitionConstructor(null)).toBeNull();
  });

  it("gives plain-language messages for speech errors", () => {
    expect(speechErrorMessage("not-allowed")).toContain("Microphone access is blocked");
    expect(speechErrorMessage("no-speech")).toContain("I did not catch that");
    expect(speechErrorMessage("audio-capture")).toContain("No microphone was found");
    expect(speechErrorMessage("network")).toContain("network connection");
    expect(speechErrorMessage("aborted")).toBe("");
    expect(speechErrorMessage("something-else")).toContain("Voice input stopped");
  });

  it("appends dictation to the typed composer text", () => {
    expect(appendTranscript("", "easy run")).toBe("easy run");
    expect(appendTranscript("Add a", "tempo run tomorrow")).toBe(
      "Add a tempo run tomorrow",
    );
    expect(appendTranscript("Add a ", "tempo run")).toBe("Add a tempo run");
    expect(appendTranscript("Add a", "   ")).toBe("Add a");
    expect(appendTranscript("Add a", "  tempo run")).toBe("Add a tempo run");
  });
});
