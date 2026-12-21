/**
 * Minimal wrapper around the browser Web Speech API for voice input. The
 * interfaces stay local so tests and non-browser code do not need DOM libs.
 */

export type SpeechRecognitionAlternativeLike = { transcript: string };

export type SpeechRecognitionResultLike = {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
};

export type SpeechRecognitionEventLike = {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
};

export type SpeechRecognitionErrorEventLike = {
  error: string;
  message?: string;
};

export interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  onstart?: (() => void) | null;
}

export type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

type SpeechScope = {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
};

/** Find the browser speech recognition constructor, or null when unavailable. */
export function getSpeechRecognitionConstructor(
  scope: unknown = typeof window === "undefined" ? undefined : window,
): SpeechRecognitionConstructor | null {
  if (!scope || typeof scope !== "object") return null;
  const candidate = scope as SpeechScope;
  if (typeof candidate.SpeechRecognition === "function") {
    return candidate.SpeechRecognition;
  }
  if (typeof candidate.webkitSpeechRecognition === "function") {
    return candidate.webkitSpeechRecognition;
  }
  return null;
}

/** Plain-language message for a speech recognition error code. */
export function speechErrorMessage(code: string): string {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return "Microphone access is blocked. Allow the microphone in your browser settings and try again.";
    case "no-speech":
      return "I did not catch that. Tap the microphone and try again.";
    case "audio-capture":
      return "No microphone was found. Check your microphone and try again.";
    case "network":
      return "Voice input needs a network connection. Check your connection and try again.";
    case "language-not-supported":
      return "Voice input does not support your browser language yet.";
    case "aborted":
      return "";
    default:
      return "Voice input stopped. Tap the microphone to try again.";
  }
}

/**
 * Join dictation text with whatever was already typed in the composer.
 * Keeps existing trailing whitespace and adds a single space between parts.
 */
export function appendTranscript(existing: string, transcript: string): string {
  const addition = transcript.replace(/^\s+/, "");
  if (!addition) return existing;
  if (!existing) return addition;
  if (/\s$/.test(existing)) return `${existing}${addition}`;
  return `${existing} ${addition}`;
}
