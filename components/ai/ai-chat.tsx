"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import Link from "next/link";
import {
  Activity,
  ArrowUp,
  CalendarDays,
  Check,
  CircleAlert,
  Copy,
  FileText,
  Globe,
  HeartPulse,
  ImageIcon,
  LoaderCircle,
  Mail,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Square,
  SquarePen,
  Telescope,
  TrendingUp,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Markdown } from "@/components/ai/markdown";
import { VoiceWaveIcon } from "@/components/ai/voice-wave-icon";
import { usePreferences } from "@/components/providers/preferences-provider";
import { Button, buttonClassName } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { Mascot, MascotBadge } from "@/components/ui/mascot";
import { useBrainNodes } from "@/hooks/use-athlete-brain";
import { useTodayKey } from "@/hooks/use-today-key";
import { useUnitSystem } from "@/hooks/use-unit-system";
import { ApiClientError, apiJson } from "@/lib/api-client";
import {
  CHAT_IMAGE_MIME_TYPES,
  CHAT_TEXT_EXTENSIONS,
  MAX_CHAT_ATTACHMENTS,
  createChatAttachment,
} from "@/lib/ai/attachments";
import type {
  ChatAction,
  ChatAttachment,
  ChatAttachmentSummary,
  ChatResult,
  ChatStreamEvent,
  PendingAction,
} from "@/lib/ai/chat-events";
import { readNdjsonStream } from "@/lib/ai/ndjson";
import {
  appendTranscript,
  getSpeechRecognitionConstructor,
  speechErrorMessage,
  type SpeechRecognitionLike,
} from "@/lib/ai/speech";
import { toBrainChatEntry } from "@/lib/brain";
import {
  DEFAULT_CHAT_MASCOT_POSE,
  MASCOT_POSES,
  type MascotPose,
} from "@/lib/mascot";
import type { ProviderStatus } from "@/lib/providers";
import { cn } from "@/lib/utils";
import { Beam } from "@/components/ui/beam";

type ChatEntryAttachment = {
  kind: "image" | "file";
  name: string;
  mimeType?: string;
  /** Present while the chat is in memory; saved history keeps only name and kind. */
  dataUrl?: string;
  text?: string;
};

type ChatEntry = {
  id: string;
  role: "user" | "assistant";
  content: string;
  attachments?: ChatEntryAttachment[];
  actions?: ChatAction[];
  pending?: PendingAction[];
  pendingCancelled?: boolean;
  streaming?: boolean;
  stopped?: boolean;
};

type ChatHistoryMessage = {
  role: "user" | "assistant";
  content: string;
  attachments?: ChatAttachment[];
};

type FailedRequest = { history: ChatHistoryMessage[]; entryId: string };

type ConfirmationError = { entryId: string; message: string };

type RateLimitState = { until: number; message: string };

const SUGGESTION_CARDS: readonly {
  icon: LucideIcon;
  title: string;
  hint: string;
  prompt: string;
}[] = [
  {
    icon: TrendingUp,
    title: "Training load",
    hint: "How has my training load looked this week?",
    prompt: "How has my training load looked this week?",
  },
  {
    icon: HeartPulse,
    title: "Recovery check",
    hint: "How is my sleep and HRV this week?",
    prompt: "How is my sleep and HRV this week?",
  },
  {
    icon: Activity,
    title: "Analyze a session",
    hint: "Pace, heart rate, and splits",
    prompt: "Analyze my last run",
  },
  {
    icon: CalendarDays,
    title: "Plan ahead",
    hint: "What races or workouts are coming up?",
    prompt: "What races or workouts are coming up?",
  },
];

const MORE_PROMPTS = [
  "Am I at risk of overtraining?",
  "Show my last 5 runs",
  "What are my personal bests?",
  "Add a tempo run to my calendar tomorrow",
] as const;

const FOLLOW_UP_TOPICS: ReadonlyArray<{
  pattern: RegExp;
  prompts: readonly string[];
}> = [
  {
    pattern: /sleep|hrv|resting heart|bedtime|recovery|sore/i,
    prompts: [
      "How can I improve my sleep for recovery?",
      "Should I train easy today?",
    ],
  },
  {
    pattern: /load|acwr|overtrain|fatigue|tsb|monotony|strain|ramp/i,
    prompts: [
      "Should I take an easy day?",
      "Plan my next week of training",
    ],
  },
  {
    pattern: /race|5k|10k|marathon|half|pace|personal best|split/i,
    prompts: [
      "What pace should I target for my next race?",
      "Predict my race times from a recent run",
    ],
  },
  {
    pattern: /calendar|workout|planned|week|session|run/i,
    prompts: [
      "Add an easy run to my calendar tomorrow",
      "How has my training load looked this week?",
    ],
  },
];

const DEFAULT_FOLLOW_UPS = [
  "Analyze my training load",
  "How is my sleep and HRV this week?",
  "What should I focus on next week?",
] as const;

const CHAT_STORAGE_KEY = "mytempo-ai-chat-v1";
const MAX_STORED_ENTRIES = 40;
const MAX_HISTORY = 16;
const MAX_MESSAGE_CHARS = 4000;
const MAX_COMPOSER_HEIGHT = 160;
const MAX_HISTORY_ATTACHMENT_CHARS = 2_800_000;

function toFullAttachment(
  attachment: ChatEntryAttachment,
): ChatAttachment | null {
  if (attachment.kind === "image") {
    const mimeType = attachment.mimeType;
    if (
      !attachment.dataUrl ||
      (mimeType !== "image/png" &&
        mimeType !== "image/jpeg" &&
        mimeType !== "image/webp" &&
        mimeType !== "image/gif")
    ) {
      return null;
    }
    return {
      kind: "image",
      name: attachment.name,
      mimeType,
      dataUrl: attachment.dataUrl,
    };
  }
  if (typeof attachment.text !== "string" || !attachment.text) return null;
  return {
    kind: "file",
    name: attachment.name,
    mimeType: attachment.mimeType || "text/plain",
    text: attachment.text,
  };
}

/**
 * Turn chat entries into API messages. Text files stay in history, while image
 * payloads are kept for the newest messages first so the request stays small.
 */
function buildHistoryMessages(
  source: readonly {
    role: "user" | "assistant";
    content: string;
    attachments?: readonly ChatEntryAttachment[];
  }[],
): ChatHistoryMessage[] {
  const messages: ChatHistoryMessage[] = [];
  for (const entry of source) {
    const files: ChatAttachment[] = [];
    for (const attachment of entry.attachments ?? []) {
      if (attachment.kind !== "file") continue;
      const full = toFullAttachment(attachment);
      if (full && full.kind === "file") files.push(full);
    }
    messages.push({
      role: entry.role,
      content: entry.content.slice(0, MAX_MESSAGE_CHARS),
      ...(files.length > 0 ? { attachments: files } : {}),
    });
  }

  let imageChars = 0;
  for (let index = source.length - 1; index >= 0; index -= 1) {
    const entry = source[index]!;
    if (entry.role !== "user") continue;
    const message = messages[index]!;
    for (const attachment of entry.attachments ?? []) {
      if (attachment.kind !== "image") continue;
      const full = toFullAttachment(attachment);
      if (!full || full.kind !== "image") continue;
      if (imageChars + full.dataUrl.length > MAX_HISTORY_ATTACHMENT_CHARS) {
        continue;
      }
      imageChars += full.dataUrl.length;
      message.attachments = [...(message.attachments ?? []), full];
    }
  }

  for (const message of messages) {
    if (
      message.role === "user" &&
      message.content.trim().length === 0 &&
      (message.attachments?.length ?? 0) === 0
    ) {
      message.content = "I shared an attachment earlier.";
    }
  }
  return messages;
}

function historySources(
  entries: readonly ChatEntry[],
): { role: "user" | "assistant"; content: string; attachments?: ChatEntryAttachment[] }[] {
  return entries
    .filter(
      (entry) =>
        entry.content.trim().length > 0 ||
        (entry.attachments?.length ?? 0) > 0,
    )
    .map((entry) => ({
      role: entry.role,
      content: entry.content,
      ...(entry.attachments ? { attachments: entry.attachments } : {}),
    }));
}

/** Suggest up to three useful follow-ups from the latest reply. */
function buildFollowUps(entries: readonly ChatEntry[]): string[] {
  const lastAssistant = [...entries]
    .reverse()
    .find((entry) => entry.role === "assistant");
  if (!lastAssistant) return [];
  const recentUser = new Set(
    entries
      .filter((entry) => entry.role === "user")
      .slice(-6)
      .map((entry) => entry.content.trim().toLowerCase()),
  );
  const topicPrompts = FOLLOW_UP_TOPICS.find((topic) =>
    topic.pattern.test(lastAssistant.content),
  )?.prompts;
  const pool = [...(topicPrompts ?? []), ...DEFAULT_FOLLOW_UPS];
  const picked: string[] = [];
  for (const prompt of pool) {
    if (recentUser.has(prompt.toLowerCase())) continue;
    if (picked.includes(prompt)) continue;
    picked.push(prompt);
    if (picked.length >= 3) break;
  }
  return picked;
}

function apiErrorFromPayload(
  status: number,
  payload: unknown,
  retryAfterSeconds?: number,
): ApiClientError {
  const error = (
    payload as {
      error?: { code?: unknown; message?: unknown };
    } | null
  )?.error;
  return new ApiClientError(
    status,
    typeof error?.code === "string" ? error.code : "unknown",
    typeof error?.message === "string"
      ? error.message
      : "The assistant could not answer. Try again.",
    undefined,
    retryAfterSeconds,
  );
}

function readRetryAfter(response: Response): number | undefined {
  const header = response.headers.get("retry-after")?.trim();
  if (!header || !/^\d+$/.test(header)) return undefined;
  const seconds = Number(header);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : undefined;
}

function deadlineIn(seconds: number): number {
  return Date.now() + seconds * 1000;
}

function formatRetryWait(seconds: number): string {
  if (seconds >= 3600) return `${Math.ceil(seconds / 3600)} h`;
  if (seconds >= 60) return `${Math.ceil(seconds / 60)} min`;
  return `${seconds} s`;
}

// Voice input depends on the browser Web Speech API, which exists only on the
// client. This external-store read stays hydration-safe without an effect.
const subscribeSpeechSupport = () => () => {};
function getSpeechSupportClientSnapshot(): boolean {
  return getSpeechRecognitionConstructor(window) !== null;
}
function getSpeechSupportServerSnapshot(): boolean {
  return false;
}

function resizeComposer(element: HTMLTextAreaElement | null): void {
  if (!element) return;
  element.style.height = "auto";
  element.style.height = `${Math.min(element.scrollHeight, MAX_COMPOSER_HEIGHT)}px`;
}

/** Files the images picker accepts. */
const IMAGE_ACCEPT = CHAT_IMAGE_MIME_TYPES.join(",");

/** Files the text file picker accepts. */
const FILE_ACCEPT = [
  ...CHAT_TEXT_EXTENSIONS.map((extension) => `.${extension}`),
  "text/*",
  "application/json",
  "application/xml",
  "text/xml",
].join(",");

/** Options in the composer plus menu. Images and files work now. */
type ComposerTool = {
  id: "images" | "files" | "web-search" | "deep-research" | "image-gen" | "email";
  label: string;
  hint: string;
  icon: LucideIcon;
  soon: boolean;
};

const COMPOSER_TOOLS: readonly ComposerTool[] = [
  {
    id: "images",
    label: "Images",
    hint: "Attach a photo or screenshot",
    icon: ImageIcon,
    soon: false,
  },
  {
    id: "files",
    label: "Files",
    hint: "Attach a text or data file",
    icon: FileText,
    soon: false,
  },
  {
    id: "web-search",
    label: "Web search",
    hint: "Find current race, gear, and travel facts",
    icon: Globe,
    soon: true,
  },
  {
    id: "deep-research",
    label: "Deep research",
    hint: "A longer, sourced look at one question",
    icon: Telescope,
    soon: true,
  },
  {
    id: "image-gen",
    label: "Image gen",
    hint: "Make a chart or picture for your plan",
    icon: Sparkles,
    soon: true,
  },
  {
    id: "email",
    label: "Email sender",
    hint: "Send a plan or recap to your inbox",
    icon: Mail,
    soon: true,
  },
];

/** Remember the last welcome hare pose so each visit shows a new one. */
const CENTER_POSE_STORAGE_KEY = "splitline:ai-center-pose:v1";

function readLastCenterPose(): MascotPose | null {
  try {
    const stored = window.sessionStorage.getItem(CENTER_POSE_STORAGE_KEY);
    return MASCOT_POSES.includes(stored as MascotPose)
      ? (stored as MascotPose)
      : null;
  } catch {
    return null;
  }
}

/** Pick a different hare pose from the last one shown. */
function nextCenterPose(avoid?: MascotPose): MascotPose {
  const previous = avoid ?? readLastCenterPose();
  const pool = MASCOT_POSES.filter((pose) => pose !== previous);
  const choices = pool.length > 0 ? pool : [...MASCOT_POSES];
  const picked =
    choices[Math.floor(Math.random() * choices.length)] ??
    DEFAULT_CHAT_MASCOT_POSE;
  try {
    window.sessionStorage.setItem(CENTER_POSE_STORAGE_KEY, picked);
  } catch {
    // Storage is off. The pose still changes for this visit.
  }
  return picked;
}

/**
 * Welcome hare pose store. The server snapshot keeps hydration stable; the
 * client snapshot picks a new pose for each visit to AI Coach. Unsubscribing
 * the last listener clears it, so the next visit picks another pose.
 */
let centerPoseSnapshot: MascotPose | null = null;
const centerPoseListeners = new Set<() => void>();

function subscribeCenterPose(listener: () => void) {
  centerPoseListeners.add(listener);
  return () => {
    centerPoseListeners.delete(listener);
    if (centerPoseListeners.size === 0) centerPoseSnapshot = null;
  };
}

function getCenterPoseSnapshot(): MascotPose {
  if (centerPoseSnapshot === null) {
    centerPoseSnapshot = nextCenterPose();
  }
  return centerPoseSnapshot;
}

function getCenterPoseServerSnapshot(): MascotPose {
  return DEFAULT_CHAT_MASCOT_POSE;
}

/** Swap to a new welcome hare pose, for a fresh chat. */
function rotateCenterPose(): void {
  centerPoseSnapshot = nextCenterPose(centerPoseSnapshot ?? undefined);
  for (const listener of centerPoseListeners) listener();
}

export function AiChat({ providers }: { providers: ProviderStatus }) {
  const todayKey = useTodayKey();
  const { preferences, setPreference } = usePreferences();
  const unitSystem = useUnitSystem();
  const brain = useBrainNodes(providers.intervals);
  const chatPose = preferences.chatMascotPose ?? DEFAULT_CHAT_MASCOT_POSE;
  // The welcome hare shows a different pose on every visit and new chat.
  const centerPose = useSyncExternalStore(
    subscribeCenterPose,
    getCenterPoseSnapshot,
    getCenterPoseServerSnapshot,
  );
  const [toolsOpen, setToolsOpen] = useState(false);

  const [entries, setEntries] = useState<ChatEntry[]>([]);
  const [input, setInput] = useState("");
  const [isPending, setIsPending] = useState(false);
  const [statusLabel, setStatusLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [failedRequest, setFailedRequest] = useState<FailedRequest | null>(
    null,
  );
  const [rateLimit, setRateLimit] = useState<RateLimitState | null>(null);
  const [rateLimitSeconds, setRateLimitSeconds] = useState(0);
  const [confirmingEntryId, setConfirmingEntryId] = useState<string | null>(
    null,
  );
  const [confirmationError, setConfirmationError] =
    useState<ConfirmationError | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [attaching, setAttaching] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [composerFocused, setComposerFocused] = useState(false);
  const speechSupported = useSyncExternalStore(
    subscribeSpeechSupport,
    getSpeechSupportClientSnapshot,
    getSpeechSupportServerSnapshot,
  );

  const idRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const messagesRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const toolsButtonRef = useRef<HTMLButtonElement>(null);
  const toolsMenuRef = useRef<HTMLDivElement>(null);
  const toolsMenuId = useId();
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const voiceBaseRef = useRef("");
  const voiceFinalRef = useRef("");
  const wasPendingRef = useRef(false);
  const savedOnceRef = useRef(false);

  const isLocked = isPending || rateLimit !== null;

  // Keep the newest message in view without scrolling the page itself.
  // On the empty welcome screen, stay at the top so the first row of prompt
  // suggestions is never clipped.
  useEffect(() => {
    const region = messagesRef.current;
    if (!region) return;
    if (entries.length === 0 && !isPending && !error) {
      region.scrollTop = 0;
      return;
    }
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    region.scrollTo({
      top: region.scrollHeight,
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }, [entries, isPending, error]);

  // Return focus to the composer when an answer arrives, but never steal
  // focus on first load (mobile keyboards would open right away).
  useEffect(() => {
    if (wasPendingRef.current && !isPending && providers.ai && !rateLimit) {
      textareaRef.current?.focus({ preventScroll: true });
    }
    wasPendingRef.current = isPending;
  }, [isPending, providers.ai, rateLimit]);

  // Move focus into the plus menu when it opens and close it on an outside
  // press. The plus button toggles itself, so it is not an outside press.
  useEffect(() => {
    if (!toolsOpen) return;
    const firstItem = toolsMenuRef.current?.querySelector<HTMLButtonElement>(
      '[role="menuitem"]:not(:disabled)',
    );
    firstItem?.focus({ preventScroll: true });
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (toolsMenuRef.current?.contains(target)) return;
      if (toolsButtonRef.current?.contains(target)) return;
      setToolsOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [toolsOpen]);

  // Grow the composer with its text, up to a limit.
  useEffect(() => {
    resizeComposer(textareaRef.current);
  }, [input]);

  // Count down the rate-limit wait, then unlock the composer.
  useEffect(() => {
    if (!rateLimit) return;
    const update = () => {
      const remaining = Math.ceil((rateLimit.until - Date.now()) / 1000);
      if (remaining <= 0) {
        setRateLimit(null);
        setRateLimitSeconds(0);
      } else {
        setRateLimitSeconds(remaining);
      }
    };
    update();
    const timer = window.setInterval(update, 500);
    return () => window.clearInterval(timer);
  }, [rateLimit]);

  // Abort an in-flight answer and any dictation when the chat unmounts.
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      const recognition = recognitionRef.current;
      recognitionRef.current = null;
      if (!recognition) return;
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      try {
        recognition.abort();
      } catch {
        // Already stopped.
      }
    };
  }, []);

  // Restore the saved conversation so a reload keeps the chat.
  useEffect(() => {
    let cancelled = false;
    const restored: ChatEntry[] = [];
    try {
      const raw = window.localStorage.getItem(CHAT_STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (!item || typeof item !== "object") continue;
            const record = item as Record<string, unknown>;
            if (record.role !== "user" && record.role !== "assistant") {
              continue;
            }
            const content =
              typeof record.content === "string" ? record.content : "";
            const restoredAttachments: ChatEntryAttachment[] = [];
            if (Array.isArray(record.attachments)) {
              for (const rawAttachment of record.attachments) {
                if (!rawAttachment || typeof rawAttachment !== "object") {
                  continue;
                }
                const item = rawAttachment as Record<string, unknown>;
                if (
                  (item.kind !== "image" && item.kind !== "file") ||
                  typeof item.name !== "string" ||
                  !item.name.trim()
                ) {
                  continue;
                }
                restoredAttachments.push({
                  kind: item.kind,
                  name: item.name.slice(0, 120),
                });
              }
            }
            if (!content.trim() && restoredAttachments.length === 0) {
              continue;
            }
            idRef.current += 1;
            restored.push({
              id: `chat-entry-${idRef.current}`,
              role: record.role,
              content: content.slice(0, 12_000),
              ...(restoredAttachments.length > 0
                ? { attachments: restoredAttachments }
                : {}),
              ...(Array.isArray(record.actions)
                ? { actions: record.actions as ChatAction[] }
                : {}),
            });
          }
        }
      }
    } catch {
      // Private mode or full storage: keep the chat in memory only.
    }
    if (restored.length > 0) {
      const slice = restored.slice(-MAX_STORED_ENTRIES);
      queueMicrotask(() => {
        if (!cancelled) setEntries(slice);
      });
    }
    return () => {
      cancelled = true;
    };
  }, []);

  // Save the conversation on every change after the first render.
  useEffect(() => {
    if (!savedOnceRef.current) {
      savedOnceRef.current = true;
      return;
    }
    try {
      const stored = entries
        .filter(
          (entry) =>
            entry.content.trim().length > 0 ||
            (entry.attachments?.length ?? 0) > 0,
        )
        .slice(-MAX_STORED_ENTRIES)
        .map((entry) => ({
          role: entry.role,
          content: entry.content,
          ...(entry.attachments && entry.attachments.length > 0
            ? {
                attachments: entry.attachments.map(
                  (attachment): ChatAttachmentSummary => ({
                    kind: attachment.kind,
                    name: attachment.name,
                  }),
                ),
              }
            : {}),
          ...(entry.actions && entry.actions.length > 0
            ? { actions: entry.actions }
            : {}),
        }));
      if (stored.length === 0) {
        window.localStorage.removeItem(CHAT_STORAGE_KEY);
      } else {
        window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(stored));
      }
    } catch {
      // Storage may be unavailable; the chat still works in memory.
    }
  }, [entries]);

  function nextId(): string {
    idRef.current += 1;
    return `chat-entry-${idRef.current}`;
  }

  function updateEntry(
    id: string,
    update: (entry: ChatEntry) => ChatEntry,
  ): void {
    setEntries((current) =>
      current.map((entry) => (entry.id === id ? update(entry) : entry)),
    );
  }

  function removeEmptyEntry(id: string): void {
    setEntries((current) =>
      current.flatMap((entry) => {
        if (entry.id !== id) return [entry];
        if (entry.content.trim().length === 0) return [];
        return [{ ...entry, streaming: false }];
      }),
    );
  }

  async function requestReply(
    history: ChatHistoryMessage[],
    replaceEntryId?: string,
    restoreOnRateLimit?: {
      userEntryId: string;
      content: string;
      attachments?: ChatAttachment[];
    },
  ) {
    if (!todayKey || isPending || rateLimit) return;
    const controller = new AbortController();
    abortRef.current = controller;
    const assistantId = nextId();

    setIsPending(true);
    setStatusLabel("Reading your recent training");
    setError(null);
    setFailedRequest(null);
    setConfirmationError(null);
    setEntries((current) => {
      const base = replaceEntryId
        ? current.filter((entry) => entry.id !== replaceEntryId)
        : current;
      return [
        ...base,
        { id: assistantId, role: "assistant", content: "", streaming: true },
      ];
    });

    try {
      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/x-ndjson",
        },
        credentials: "same-origin",
        cache: "no-store",
        signal: controller.signal,
        body: JSON.stringify({
          messages: history.map((message) => ({
            role: message.role,
            content: message.content.slice(0, MAX_MESSAGE_CHARS),
            ...(message.attachments && message.attachments.length > 0
              ? { attachments: message.attachments }
              : {}),
          })),
          today: todayKey,
          weekStartsOn: preferences.firstDayOfWeek,
          units: unitSystem,
          preferences,
          brain: brain.nodes.slice(0, 60).map(toBrainChatEntry),
        }),
      });

      if (!response.ok) {
        let payload: unknown = null;
        try {
          payload = await response.json();
        } catch {
          payload = null;
        }
        throw apiErrorFromPayload(
          response.status,
          payload,
          readRetryAfter(response),
        );
      }
      if (!response.body) {
        throw new ApiClientError(
          response.status,
          "invalid_response",
          "The assistant sent an answer zone2.fyi could not read. Try again.",
        );
      }

      let streamFailed: unknown = null;
      await readNdjsonStream<ChatStreamEvent>(response.body, (event) => {
        if (event.type === "status") {
          setStatusLabel(event.label);
          return;
        }
        if (event.type === "delta") {
          updateEntry(assistantId, (entry) => ({
            ...entry,
            content: entry.content + event.text,
          }));
          return;
        }
        if (event.type === "done") {
          const result: ChatResult = event.result;
          updateEntry(assistantId, (entry) => ({
            ...entry,
            content:
              entry.content.trim().length > 0 ? entry.content : result.reply,
            actions: result.actions,
            pending: result.pending.length > 0 ? result.pending : undefined,
            streaming: false,
          }));
          return;
        }
        if (event.type === "error") {
          streamFailed = new ApiClientError(
            event.error.status,
            event.error.code,
            event.error.message,
            undefined,
            event.error.retryAfterSeconds,
          );
        }
      });
      if (streamFailed) throw streamFailed;
    } catch (caught) {
      if (controller.signal.aborted) {
        setEntries((current) =>
          current.flatMap((entry) => {
            if (entry.id !== assistantId) return [entry];
            if (entry.content.trim().length === 0) return [];
            return [{ ...entry, streaming: false, stopped: true }];
          }),
        );
        setError(null);
      } else if (caught instanceof ApiClientError && caught.status === 429) {
        const wait = Math.max(1, caught.retryAfterSeconds ?? 60);
        setRateLimit({
          until: deadlineIn(wait),
          message: caught.message,
        });
        setRateLimitSeconds(wait);
        setError(null);
        setFailedRequest(null);
        removeEmptyEntry(assistantId);
        // A rate-limited message did not go through. Take it out of the
        // thread and put it back in the composer, ready to send later.
        if (restoreOnRateLimit) {
          const {
            userEntryId,
            content,
            attachments: restoredAttachments,
          } = restoreOnRateLimit;
          setEntries((current) =>
            current.filter((entry) => entry.id !== userEntryId),
          );
          setInput((current) =>
            current.trim().length === 0 ? content : current,
          );
          setAttachments((current) =>
            current.length === 0 && restoredAttachments?.length
              ? restoredAttachments
              : current,
          );
        }
      } else {
        const message =
          caught instanceof ApiClientError
            ? caught.message
            : "The assistant could not answer. Try again.";
        setError(message);
        setFailedRequest({ history, entryId: assistantId });
        removeEmptyEntry(assistantId);
      }
    } finally {
      abortRef.current = null;
      setIsPending(false);
      setStatusLabel("");
      wasPendingRef.current = true;
    }
  }

  async function handleFilesSelected(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;
    setAttachmentError(null);
    setAttaching(true);
    const next = [...attachments];
    let problem: string | null = null;
    try {
      for (const file of files) {
        if (next.length >= MAX_CHAT_ATTACHMENTS) {
          problem = `You can attach up to ${MAX_CHAT_ATTACHMENTS} images or files at a time.`;
          break;
        }
        try {
          const prepared = await createChatAttachment(file);
          if (
            next.some(
              (item) =>
                item.kind === prepared.kind && item.name === prepared.name,
            )
          ) {
            problem = `${prepared.name} is already attached.`;
            continue;
          }
          next.push(prepared);
        } catch (caught) {
          problem =
            caught instanceof Error
              ? caught.message
              : `Could not attach ${file.name}.`;
        }
      }
    } finally {
      setAttachments(next);
      if (problem) setAttachmentError(problem);
      setAttaching(false);
    }
  }

  function removeAttachment(index: number) {
    setAttachments((current) => current.filter((_, i) => i !== index));
    setAttachmentError(null);
  }

  function closeTools(returnFocus = false) {
    setToolsOpen(false);
    if (returnFocus) toolsButtonRef.current?.focus({ preventScroll: true });
  }

  function pickTool(id: ComposerTool["id"]) {
    closeTools();
    if (id === "images") imageInputRef.current?.click();
    else if (id === "files") fileInputRef.current?.click();
  }

  // Arrow keys move through the plus menu; Escape closes it.
  function handleToolsKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeTools(true);
      return;
    }
    if (
      event.key !== "ArrowDown" &&
      event.key !== "ArrowUp" &&
      event.key !== "Home" &&
      event.key !== "End"
    ) {
      return;
    }
    const items = Array.from(
      toolsMenuRef.current?.querySelectorAll<HTMLButtonElement>(
        '[role="menuitem"]:not(:disabled)',
      ) ?? [],
    );
    if (items.length === 0) return;
    event.preventDefault();
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    let next = 0;
    if (event.key === "ArrowDown") next = (index + 1) % items.length;
    else if (event.key === "ArrowUp")
      next = (index - 1 + items.length) % items.length;
    else if (event.key === "End") next = items.length - 1;
    items[next]?.focus({ preventScroll: true });
  }

  function stopListening(abort = false) {
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    setListening(false);
    if (!recognition) return;
    if (abort) {
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
    }
    try {
      if (abort) recognition.abort();
      else recognition.stop();
    } catch {
      // Already stopped.
    }
  }

  function toggleListening() {
    if (isPending || rateLimit || attaching) return;
    if (listening) {
      stopListening();
      return;
    }
    const Recognition = getSpeechRecognitionConstructor(window);
    if (!Recognition) return;
    const recognition = new Recognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang =
      document.documentElement.lang || navigator.language || "en-US";
    voiceBaseRef.current = input;
    voiceFinalRef.current = "";
    recognition.onresult = (event) => {
      let finalAdd = "";
      let interim = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (!result) continue;
        const transcript = result[0]?.transcript ?? "";
        if (!transcript) continue;
        if (result.isFinal) finalAdd += transcript;
        else interim += transcript;
      }
      if (finalAdd.trim()) {
        voiceFinalRef.current = appendTranscript(
          voiceFinalRef.current,
          finalAdd.trim(),
        );
      }
      const dictation = appendTranscript(voiceFinalRef.current, interim.trim());
      const combined = appendTranscript(voiceBaseRef.current, dictation).slice(
        0,
        MAX_MESSAGE_CHARS,
      );
      setInput(combined);
    };
    recognition.onerror = (event) => {
      const message = speechErrorMessage(event.error);
      if (message) setVoiceError(message);
      setListening(false);
      recognitionRef.current = null;
    };
    recognition.onend = () => {
      setListening(false);
      if (recognitionRef.current === recognition) {
        recognitionRef.current = null;
      }
    };
    recognitionRef.current = recognition;
    setVoiceError(null);
    try {
      recognition.start();
      setListening(true);
    } catch {
      recognitionRef.current = null;
      setListening(false);
      setVoiceError(
        "Voice input could not start. Tap the microphone and try again.",
      );
    }
  }

  function handleSend(
    raw: string,
    clearInput: boolean,
    outgoingAttachments: ChatAttachment[] = [],
  ) {
    const content = raw.trim().slice(0, MAX_MESSAGE_CHARS);
    const outgoing = outgoingAttachments.slice(0, MAX_CHAT_ATTACHMENTS);
    if (
      (!content && outgoing.length === 0) ||
      isPending ||
      !todayKey ||
      rateLimit
    ) {
      return;
    }
    stopListening(true);
    setToolsOpen(false);
    const source = historySources([
      ...entries,
      {
        id: "outgoing",
        role: "user",
        content,
        ...(outgoing.length > 0 ? { attachments: outgoing } : {}),
      },
    ]).slice(-MAX_HISTORY);
    const history = buildHistoryMessages(source);
    const userEntry: ChatEntry = {
      id: nextId(),
      role: "user",
      content,
      ...(outgoing.length > 0
        ? {
            attachments: outgoing.map((item) => ({ ...item })),
          }
        : {}),
    };
    setEntries((current) => [...current, userEntry]);
    if (clearInput) {
      setInput("");
      setAttachments([]);
      setAttachmentError(null);
    }
    setVoiceError(null);
    void requestReply(history, undefined, {
      userEntryId: userEntry.id,
      content,
      attachments: outgoing,
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    handleSend(input, true, attachments);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey) return;
    if (event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (
      (input.trim().length > 0 || attachments.length > 0) &&
      !isPending &&
      !rateLimit &&
      todayKey
    ) {
      handleSend(input, true, attachments);
    }
  }

  function stopGenerating() {
    abortRef.current?.abort();
  }

  function startNewChat() {
    if (isPending) return;
    stopListening(true);
    setToolsOpen(false);
    rotateCenterPose();
    setEntries([]);
    setInput("");
    setAttachments([]);
    setAttachmentError(null);
    setError(null);
    setVoiceError(null);
    setFailedRequest(null);
    setConfirmationError(null);
    setConfirmingEntryId(null);
    setCopiedId(null);
    textareaRef.current?.focus({ preventScroll: true });
  }

  async function copyEntry(id: string, content: string) {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === id ? null : current));
      }, 1600);
    } catch {
      // Clipboard access can be blocked by the browser.
    }
  }

  function regenerate(entryId: string) {
    if (isPending || !todayKey || rateLimit) return;
    const index = entries.findIndex((entry) => entry.id === entryId);
    if (index < 0) return;
    const history = buildHistoryMessages(
      historySources(entries.slice(0, index)).slice(-MAX_HISTORY),
    );
    if (history.length === 0) return;
    void requestReply(history, entryId);
  }

  async function confirmPending(entryId: string, pending: PendingAction[]) {
    if (confirmingEntryId) return;
    setConfirmingEntryId(entryId);
    setConfirmationError(null);
    try {
      const data = await apiJson<{ ok: true; actions: ChatAction[] }>(
        "/api/ai/confirm",
        {
          method: "POST",
          body: JSON.stringify({
            actions: pending.map((action) => ({
              tool: action.tool,
              arguments: action.arguments,
            })),
          }),
        },
      );
      // Settings changes and Athlete Brain notes are stored in this browser;
      // apply confirmed results right away so the app updates without a reload.
      const appliedActions: ChatAction[] = [];
      for (const action of data.actions) {
        if (!action.ok) {
          appliedActions.push(action);
          continue;
        }
        if (action.preferences) {
          setPreference(action.preferences);
        }
        if (action.brain) {
          brain.addEntry({ ...action.brain, source: "ai" });
        }
        const edit = action.brainEdit;
        if (edit) {
          const exists = brain.state.entries.some(
            (entry) => entry.id === edit.id,
          );
          if (!exists) {
            appliedActions.push({
              ...action,
              ok: false,
              detail:
                "That note is no longer in your Athlete Brain. It may have been removed.",
            });
            continue;
          }
          brain.updateEntry(edit.id, {
            title: edit.title,
            detail: edit.detail,
            ...(edit.category ? { category: edit.category } : {}),
          });
        }
        appliedActions.push(action);
      }
      updateEntry(entryId, (entry) => ({
        ...entry,
        pending: undefined,
        pendingCancelled: false,
        actions: [...(entry.actions ?? []), ...appliedActions],
      }));
    } catch (caught) {
      setConfirmationError({
        entryId,
        message:
          caught instanceof ApiClientError
            ? caught.message
            : "Could not complete the change. Try again.",
      });
    } finally {
      setConfirmingEntryId(null);
    }
  }

  function discardPending(entryId: string) {
    if (confirmingEntryId) return;
    updateEntry(entryId, (entry) => ({
      ...entry,
      pending: undefined,
      pendingCancelled: true,
    }));
    setConfirmationError((current) =>
      current?.entryId === entryId ? null : current,
    );
  }

  if (!providers.ai) {
    return (
      <div className="relative flex h-full min-h-0 items-center justify-center px-4 py-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_60%_at_50%_0%,color-mix(in_oklab,var(--primary)_14%,transparent),transparent_70%)]"
        />
        <section className="relative flex w-full max-w-sm flex-col items-center text-center">
          <MascotBadge pose="think" size={80} />
          <h1 className="display-title mt-4 text-[1.6rem] text-on-surface">
            Set up AI Coach
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">
            Add an AI key in Settings to start chatting.
          </p>
          <Link
            href="/settings"
            className={buttonClassName({ className: "mt-5" })}
          >
            Open Settings
          </Link>
        </section>
      </div>
    );
  }

  const lastEntry = entries[entries.length - 1];
  const canRegenerateId =
    lastEntry &&
    lastEntry.role === "assistant" &&
    !lastEntry.streaming &&
    !lastEntry.pending &&
    entries.length > 1
      ? lastEntry.id
      : null;
  const followUps =
    lastEntry &&
    lastEntry.role === "assistant" &&
    !lastEntry.streaming &&
    !lastEntry.pending &&
    !isPending
      ? buildFollowUps(entries)
      : [];

  const hasContent = input.trim().length > 0 || attachments.length > 0;
  const canSubmit = !isLocked && !attaching && Boolean(todayKey) && hasContent;
  const canListen = !isLocked && !attaching && Boolean(todayKey);

  // Bare voice mark, no ring. With no words typed it sits in the Send slot.
  // Once words are typed it moves out beside Send and enters from the side.
  function renderVoiceButton(movedOut: boolean) {
    return (
      <button
        type="button"
        onClick={toggleListening}
        disabled={!canListen}
        aria-label={listening ? "Stop voice input" : "Start voice input"}
        aria-pressed={listening}
        title={listening ? "Stop voice input" : "Voice input"}
        className={cn(
          "relative grid size-11 shrink-0 place-items-center rounded-xl text-muted transition-colors duration-150 hover:bg-surface-muted/70 hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-40",
          movedOut && "composer-tool-enter",
          listening && "text-primary",
        )}
      >
        {listening ? (
          <span aria-hidden="true" className="voice-listening-aura" />
        ) : null}
        <VoiceWaveIcon active={listening} className="relative" />
      </button>
    );
  }

  return (
    <div className="relative flex h-full min-h-0 flex-col overflow-hidden bg-background">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-outline/70 px-4 py-2.5 sm:px-6 sm:py-3">
        <p className="truncate text-sm font-semibold text-on-surface">
          AI Coach
        </p>
        {entries.length > 0 || isPending ? (
          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              variant="ghost"
              size="sm"
              onClick={startNewChat}
              disabled={isPending}
              aria-label="New chat"
              className="h-9 rounded-full px-3"
            >
              <SquarePen
                aria-hidden="true"
                className="size-4"
                strokeWidth={1.9}
              />
              <span className="hidden sm:inline">New chat</span>
            </Button>
          </div>
        ) : null}
      </header>

      <div
        ref={messagesRef}
        aria-busy={isPending || undefined}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
      >
        <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col px-4 sm:px-6">
          {entries.length === 0 && !isPending ? (
            <div className="flex flex-1 flex-col items-center justify-center py-8 text-center sm:py-10">
              <div className="relative">
                <span
                  aria-hidden="true"
                  className="absolute inset-2 -z-10 rounded-full bg-primary/20 blur-2xl"
                />
                <MascotBadge
                  key={centerPose}
                  pose={centerPose}
                  size={104}
                  className="pose-enter"
                />
              </div>
              <h2 className="display-title mt-5 text-[1.65rem] leading-tight text-on-surface sm:text-[1.95rem]">
                What should we look at?
              </h2>
              <div className="stagger mt-6 grid w-full max-w-2xl gap-2.5 sm:grid-cols-2">
                {SUGGESTION_CARDS.map((card) => {
                  const Icon = card.icon;
                  return (
                    <button
                      key={card.title}
                      type="button"
                      onClick={() => handleSend(card.prompt, false)}
                      disabled={isLocked || !todayKey}
                      className="group flex items-start gap-3 rounded-xl border border-outline bg-surface p-3.5 text-left shadow-panel transition-[background-color,border-color] duration-150 hover:border-outline-strong hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
                    >
                      <span
                        aria-hidden="true"
                        className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary-container text-on-primary-container transition-colors duration-150 group-hover:bg-primary group-hover:text-on-primary"
                      >
                        <Icon className="size-4" strokeWidth={1.9} />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[0.8125rem] font-semibold text-on-surface">
                          {card.title}
                        </span>
                        <span className="mt-0.5 block text-xs leading-snug text-muted">
                          {card.hint}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-4 flex max-w-2xl flex-wrap justify-center gap-2">
                {MORE_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => handleSend(prompt, false)}
                    disabled={isLocked || !todayKey}
                    className="rounded-full bg-surface px-3.5 py-2 text-[0.8125rem] font-medium text-on-surface shadow-panel transition-[background-color,border-color,transform] duration-150 hover:-translate-y-0.5 hover:border-outline-strong hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50 motion-reduce:hover:translate-y-0"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <ul className="flex flex-col gap-5 py-3 sm:py-5">
              {entries.map((entry) => (
                <li
                  key={entry.id}
                  className={cn(
                    "row-enter flex flex-col",
                    entry.role === "user" ? "items-end" : "items-start",
                  )}
                >
                  {entry.role === "user" ? (
                    <div className="flex max-w-[88%] flex-col items-end gap-1.5">
                      {entry.attachments && entry.attachments.length > 0 ? (
                        <ul
                          aria-label="Attachments"
                          className="flex flex-wrap justify-end gap-1.5"
                        >
                          {entry.attachments.map((attachment, index) => (
                            <li
                              key={`${entry.id}-attachment-${index}`}
                              className="flex max-w-[14rem] items-center gap-2 rounded-2xl surface-3d px-2 py-1.5 text-xs text-on-surface shadow-panel"
                            >
                              {attachment.kind === "image" ? (
                                attachment.dataUrl ? (
                                  // Device-local data URL preview, so no image loader is needed.
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={attachment.dataUrl}
                                    alt={attachment.name}
                                    draggable={false}
                                    className="size-12 shrink-0 rounded-xl object-cover"
                                  />
                                ) : (
                                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface-muted text-muted">
                                    <ImageIcon
                                      aria-hidden="true"
                                      className="size-4"
                                      strokeWidth={1.8}
                                    />
                                  </span>
                                )
                              ) : (
                                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface-muted text-muted">
                                  <FileText
                                    aria-hidden="true"
                                    className="size-4"
                                    strokeWidth={1.8}
                                  />
                                </span>
                              )}
                              <span className="min-w-0 truncate font-medium">
                                {attachment.name}
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                      {entry.content ? (
                        <p className="max-w-full whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-sm leading-relaxed text-on-primary shadow-panel">
                          {entry.content}
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <div className="flex w-full min-w-0 items-start gap-3">
                      <Mascot
                        pose={chatPose}
                        size={30}
                        className="mt-0.5 rounded-xl shadow-panel ring-1 ring-outline"
                      />
                      <div className="min-w-0 flex-1 rounded-2xl rounded-tl-md border border-outline bg-surface px-4 py-3 shadow-panel">
                        {entry.content ? (
                          <>
                            <Markdown content={entry.content} />
                            {entry.streaming ? (
                              <span
                                aria-hidden="true"
                                className="ml-0.5 inline-block h-4 w-1.5 animate-pulse rounded-sm bg-primary align-middle motion-reduce:animate-none"
                              />
                            ) : null}
                          </>
                        ) : null}
                        {entry.streaming && isPending ? (
                          <p
                            role="status"
                            className={cn(
                              "flex items-center gap-2 text-xs text-muted",
                              entry.content ? "mt-1.5" : "mt-0",
                            )}
                          >
                            <span
                              aria-hidden="true"
                              className="inline-flex shrink-0 items-center gap-1"
                            >
                              <span className="size-1.5 animate-pulse rounded-full bg-primary motion-reduce:animate-none" />
                              <span className="size-1.5 animate-pulse rounded-full bg-primary [animation-delay:140ms] motion-reduce:animate-none" />
                              <span className="size-1.5 animate-pulse rounded-full bg-primary [animation-delay:280ms] motion-reduce:animate-none" />
                            </span>
                            <span className="truncate">
                              {statusLabel || "Thinking..."}
                            </span>
                          </p>
                        ) : null}
                        {entry.stopped ? (
                          <p className="mt-1 text-xs text-muted">Stopped.</p>
                        ) : null}

                        {entry.actions && entry.actions.length > 0 ? (
                          <ul
                            aria-label="Actions taken"
                            className="mt-2.5 flex flex-col gap-1.5"
                          >
                            {entry.actions.map((action, index) => (
                              <li
                                key={`${entry.id}-action-${index}`}
                                className="rounded-lg border border-outline bg-surface px-2.5 py-2 text-xs"
                              >
                                <div className="flex items-start gap-2">
                                  {action.ok ? (
                                    <Check
                                      aria-hidden="true"
                                      className="mt-0.5 size-3.5 shrink-0 text-secondary"
                                      strokeWidth={2}
                                    />
                                  ) : (
                                    <CircleAlert
                                      aria-hidden="true"
                                      className="mt-0.5 size-3.5 shrink-0 text-error"
                                      strokeWidth={1.9}
                                    />
                                  )}
                                  <div className="min-w-0">
                                    <p
                                      className={cn(
                                        "font-medium",
                                        action.ok
                                          ? "text-on-surface"
                                          : "text-error",
                                      )}
                                    >
                                      {action.label}
                                    </p>
                                    {action.detail ? (
                                      <p className="mt-0.5 break-words leading-relaxed text-muted">
                                        {action.detail}
                                      </p>
                                    ) : null}
                                  </div>
                                </div>
                              </li>
                            ))}
                          </ul>
                        ) : null}

                        {entry.pending && entry.pending.length > 0 ? (
                          <div className="mt-3 rounded-xl border border-primary/35 bg-primary-container/25 p-3.5">
                            <p className="flex items-center gap-2 text-xs font-semibold text-on-surface">
                              <ShieldAlert
                                aria-hidden="true"
                                className="size-4 shrink-0 text-primary"
                                strokeWidth={1.9}
                              />
                              Needs your confirmation
                            </p>
                            <ul className="mt-2 flex flex-col gap-1">
                              {entry.pending.map((action) => (
                                <li
                                  key={action.id}
                                  className="text-sm font-medium text-on-surface"
                                >
                                  {action.label}
                                </li>
                              ))}
                            </ul>
                            <p className="mt-1.5 text-xs leading-relaxed text-muted">
                              Nothing changes until you confirm.
                            </p>
                            {confirmationError?.entryId === entry.id ? (
                              <p
                                role="alert"
                                className="mt-2 text-xs font-medium text-error"
                              >
                                {confirmationError.message}
                              </p>
                            ) : null}
                            <div className="mt-3 flex flex-wrap gap-2">
                              <Button
                                type="button"
                                size="sm"
                                onClick={() =>
                                  void confirmPending(entry.id, entry.pending!)
                                }
                                disabled={confirmingEntryId !== null}
                              >
                                {confirmingEntryId === entry.id ? (
                                  <LoaderCircle
                                    aria-hidden="true"
                                    className="size-3.5 animate-spin motion-reduce:animate-none"
                                    strokeWidth={1.75}
                                  />
                                ) : (
                                  <Check
                                    aria-hidden="true"
                                    className="size-3.5"
                                    strokeWidth={2}
                                  />
                                )}
                                {confirmingEntryId === entry.id
                                  ? "Applying..."
                                  : "Confirm"}
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => discardPending(entry.id)}
                                disabled={confirmingEntryId !== null}
                              >
                                Discard
                              </Button>
                            </div>
                          </div>
                        ) : null}
                        {entry.pendingCancelled ? (
                          <p className="mt-2 text-xs text-muted">
                            Change discarded. Nothing was saved.
                          </p>
                        ) : null}

                        {!entry.streaming && entry.content ? (
                          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void copyEntry(entry.id, entry.content)}
                              aria-label="Copy answer"
                              className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium text-muted transition-colors hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                            >
                              {copiedId === entry.id ? (
                                <Check
                                  aria-hidden="true"
                                  className="size-3.5 text-secondary"
                                  strokeWidth={2}
                                />
                              ) : (
                                <Copy
                                  aria-hidden="true"
                                  className="size-3.5"
                                  strokeWidth={1.75}
                                />
                              )}
                              {copiedId === entry.id ? "Copied" : "Copy"}
                            </button>
                            {canRegenerateId === entry.id ? (
                              <button
                                type="button"
                                onClick={() => regenerate(entry.id)}
                                disabled={isLocked || !todayKey}
                                aria-label="Regenerate answer"
                                className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium text-muted transition-colors hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
                              >
                                <RefreshCw
                                  aria-hidden="true"
                                  className="size-3.5"
                                  strokeWidth={1.75}
                                />
                                Regenerate
                              </button>
                            ) : null}
                          </div>
                        ) : null}

                        {canRegenerateId === entry.id && followUps.length > 0 ? (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {followUps.map((prompt) => (
                              <button
                                key={prompt}
                                type="button"
                                onClick={() => handleSend(prompt, false)}
                                disabled={isLocked || !todayKey}
                                className="rounded-full border border-outline bg-surface px-2.5 py-1.5 text-xs font-medium text-on-surface transition-[background-color,border-color] duration-150 hover:border-outline-strong hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
                              >
                                {prompt}
                              </button>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="shrink-0 bg-[linear-gradient(to_bottom,transparent,var(--background)_45%)] px-3 pb-3 pt-1 sm:px-6 sm:pb-5">
        <div className="mx-auto w-full max-w-3xl">
          {rateLimit ? (
            <InlineAlert tone="info" role="status" className="mb-2.5">
              {rateLimit.message} Try again in {formatRetryWait(rateLimitSeconds)}.
            </InlineAlert>
          ) : null}
          {error ? (
            <InlineAlert tone="error" role="alert" className="mb-2.5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <span>{error}</span>
                {failedRequest ? (
                  <button
                    type="button"
                    onClick={() =>
                      void requestReply(
                        failedRequest.history,
                        failedRequest.entryId,
                      )
                    }
                    disabled={isLocked || !todayKey}
                    className="rounded-md text-xs font-medium text-on-surface underline decoration-outline-strong underline-offset-2 transition-colors hover:decoration-primary disabled:opacity-50"
                  >
                    Try again
                  </button>
                ) : null}
              </div>
            </InlineAlert>
          ) : null}
          {voiceError ? (
            <InlineAlert tone="error" role="alert" className="mb-2.5">
              {voiceError}
            </InlineAlert>
          ) : null}

          {/* The beam runs only while the composer is in use: focused,
              listening or waiting on a reply. At rest it keeps the bevel. */}
          <div className="relative">
          <Beam
            size="md"
            colorVariant="colorful"
            active={composerFocused || isPending || listening || toolsOpen}
          >
          <form
            onSubmit={handleSubmit}
            onFocus={() => setComposerFocused(true)}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                setComposerFocused(false);
              }
            }}
            noValidate
            className="rounded-[1.25rem] surface-3d p-1.5 transition-colors duration-150"
          >
            {attachments.length > 0 || attachmentError ? (
              <div className="px-2 pb-1 pt-1.5">
                {attachments.length > 0 ? (
                  <ul
                    className="flex flex-wrap gap-2"
                    aria-label="Attached files"
                  >
                    {attachments.map((attachment, index) => (
                      <li
                        key={`${attachment.kind}-${attachment.name}-${index}`}
                        className="flex max-w-[15rem] items-center gap-2 rounded-full border border-outline bg-surface-muted/60 py-1 pl-1 pr-1.5"
                      >
                        {attachment.kind === "image" ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={attachment.dataUrl}
                            alt=""
                            draggable={false}
                            className="size-8 shrink-0 rounded-full object-cover"
                          />
                        ) : (
                          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-surface text-muted">
                            <FileText
                              aria-hidden="true"
                              className="size-4"
                              strokeWidth={1.8}
                            />
                          </span>
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-medium text-on-surface">
                            {attachment.name}
                          </span>
                          <span className="block text-[0.65rem] leading-tight text-muted">
                            {attachment.kind === "image"
                              ? "Image"
                              : "Text file"}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => removeAttachment(index)}
                          disabled={isLocked || attaching}
                          aria-label={`Remove ${attachment.name}`}
                          className="grid size-6 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-surface-high hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
                        >
                          <X
                            aria-hidden="true"
                            className="size-3.5"
                            strokeWidth={2}
                          />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {attachmentError ? (
                  <p
                    role="alert"
                    className="mt-1.5 px-1 text-xs font-medium text-error"
                  >
                    {attachmentError}
                  </p>
                ) : null}
              </div>
            ) : null}

            <div className="flex items-end gap-1">
              <input
                ref={imageInputRef}
                type="file"
                multiple
                accept={IMAGE_ACCEPT}
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
                onChange={(event) => void handleFilesSelected(event)}
              />
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={FILE_ACCEPT}
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
                onChange={(event) => void handleFilesSelected(event)}
              />
              <button
                ref={toolsButtonRef}
                type="button"
                onClick={() => setToolsOpen((open) => !open)}
                disabled={
                  isLocked ||
                  attaching ||
                  attachments.length >= MAX_CHAT_ATTACHMENTS
                }
                aria-label="Add images, files, and more"
                title="Add images, files, and more"
                aria-haspopup="menu"
                aria-expanded={toolsOpen}
                aria-controls={toolsOpen ? toolsMenuId : undefined}
                className={cn(
                  "grid size-11 shrink-0 place-items-center rounded-xl text-muted transition-colors duration-150 hover:bg-surface-muted/70 hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-40",
                  toolsOpen && "bg-surface-muted/70 text-on-surface",
                )}
              >
                {attaching ? (
                  <LoaderCircle
                    aria-hidden="true"
                    className="size-4.5 animate-spin motion-reduce:animate-none"
                    strokeWidth={1.9}
                  />
                ) : (
                  <Plus
                    aria-hidden="true"
                    className={cn(
                      "size-5 transition-transform duration-200 motion-reduce:transition-none",
                      toolsOpen && "rotate-45",
                    )}
                    strokeWidth={1.9}
                  />
                )}
              </button>
              <label htmlFor="ai-message" className="sr-only">
                Message
              </label>
              <textarea
                ref={textareaRef}
                id="ai-message"
                name="message"
                rows={1}
                value={input}
                onChange={(event) => {
                  setInput(event.target.value);
                  if (voiceError) setVoiceError(null);
                }}
                onKeyDown={handleKeyDown}
                maxLength={MAX_MESSAGE_CHARS}
                disabled={isLocked}
                placeholder={
                  rateLimit
                    ? `Try again in ${formatRetryWait(rateLimitSeconds)}...`
                    : listening && input.length === 0
                      ? "Listening..."
                      : "Ask about your training..."
                }
                className="max-h-40 min-h-11 min-w-0 flex-1 resize-none bg-transparent py-2.5 text-sm leading-relaxed text-on-surface outline-none placeholder:text-muted disabled:cursor-not-allowed disabled:opacity-60"
              />
              {listening ? (
                <span role="status" className="sr-only">
                  Listening for voice input. Speak now.
                </span>
              ) : null}
              {isPending ? (
                <button
                  type="button"
                  onClick={stopGenerating}
                  aria-label="Stop generating"
                  className="grid size-11 shrink-0 place-items-center rounded-full border border-outline bg-surface text-on-surface transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <Square
                    aria-hidden="true"
                    className="size-3.5 fill-current"
                    strokeWidth={1.9}
                  />
                </button>
              ) : hasContent ? (
                <>
                  {speechSupported ? renderVoiceButton(true) : null}
                  <button
                    type="submit"
                    aria-label="Send message"
                    disabled={!canSubmit}
                    className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-on-primary transition-opacity duration-150 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <ArrowUp
                      aria-hidden="true"
                      className="size-4.5"
                      strokeWidth={2.25}
                    />
                  </button>
                </>
              ) : speechSupported ? (
                renderVoiceButton(false)
              ) : (
                <button
                  type="submit"
                  aria-label="Send message"
                  disabled
                  className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-on-primary transition-opacity duration-150 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <ArrowUp
                    aria-hidden="true"
                    className="size-4.5"
                    strokeWidth={2.25}
                  />
                </button>
              )}
            </div>
          </form>
          </Beam>

          {toolsOpen ? (
            <div
              ref={toolsMenuRef}
              id={toolsMenuId}
              role="menu"
              aria-label="Add to chat"
              onKeyDown={handleToolsKeyDown}
              className="composer-menu-enter absolute bottom-[calc(100%+0.5rem)] left-0 z-50 w-[19.5rem] max-w-[calc(100vw-1.5rem)] rounded-2xl surface-3d p-2 shadow-lift"
            >
              <p className="px-2 pb-1.5 pt-1 text-[0.68rem] font-semibold text-muted">
                Add to chat
              </p>
              <ul>
                {COMPOSER_TOOLS.map((tool) => {
                  const Icon = tool.icon;
                  return (
                    <li key={tool.id} className="composer-menu-item">
                      <button
                        type="button"
                        role="menuitem"
                        disabled={tool.soon}
                        aria-disabled={tool.soon || undefined}
                        onClick={() => pickTool(tool.id)}
                        className={cn(
                          "flex w-full items-start gap-3 rounded-xl px-2 py-2.5 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring",
                          tool.soon
                            ? "cursor-not-allowed opacity-55"
                            : "hover:bg-surface-muted",
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface-muted text-on-surface"
                        >
                          <Icon className="size-4" strokeWidth={1.8} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span className="text-sm font-medium leading-tight text-on-surface">
                              {tool.label}
                            </span>
                            {tool.soon ? (
                              <span className="rounded-full border border-outline bg-surface-muted/60 px-1.5 py-0.5 text-[0.6rem] font-semibold leading-none text-muted">
                                Soon
                              </span>
                            ) : null}
                          </span>
                          <span className="mt-1 block text-xs leading-snug text-muted">
                            {tool.hint}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
          </div>
          <p className="mt-2 hidden text-center text-[0.68rem] leading-relaxed text-muted sm:block">
            Enter to send · Shift+Enter for a new line · AI can make mistakes,
            so check important details.
          </p>
        </div>
      </div>
    </div>
  );
}

