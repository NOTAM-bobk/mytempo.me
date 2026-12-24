"use client";

import { useState } from "react";
import { Check, LoaderCircle, Save, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import {
  SegmentedControl,
  type SegmentedOption,
} from "@/components/ui/segmented-control";
import { inputClassName } from "@/components/ui/secret-input";
import {
  useActivityNote,
  useSaveActivityNote,
} from "@/hooks/use-activity-notes";
import {
  ACTIVITY_NOTE_MAX_LENGTH,
  type ActivityNoteVisibility,
} from "@/lib/activity-notes";

const VISIBILITY_OPTIONS: readonly SegmentedOption<ActivityNoteVisibility>[] = [
  { value: "self", label: "Only me" },
  { value: "coach", label: "My coach" },
];

/**
 * Side panel on the activity page for private notes. The athlete chooses if
 * the note stays with them or is visible to their coach.
 */
export function ActivityNotesPanel({
  activityId,
  activityName,
  activityDate,
  readOnly = false,
  onClose,
}: {
  activityId: string;
  activityName: string;
  activityDate: string;
  readOnly?: boolean;
  onClose: () => void;
}) {
  const noteQuery = useActivityNote(activityId);
  const saveNote = useSaveActivityNote(activityId);

  const [draftNote, setDraftNote] = useState<string | null>(null);
  const [draftVisibility, setDraftVisibility] =
    useState<ActivityNoteVisibility | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const saved = noteQuery.data?.note ?? null;
  const savedNote = saved?.note ?? "";
  const savedVisibility: ActivityNoteVisibility = saved?.visibility ?? "self";
  const note = draftNote ?? savedNote;
  const visibility = draftVisibility ?? savedVisibility;
  const available = noteQuery.data?.available === true;
  const unavailableMessage =
    noteQuery.data?.message ??
    "Notes need a zone2 account. Sign in to your account to keep notes.";
  const disabled = readOnly || !available;
  const dirty = note !== savedNote || visibility !== savedVisibility;

  async function handleSave() {
    if (disabled || saveNote.isPending) return;
    setError(null);
    setSavedMessage(null);
    try {
      await saveNote.mutateAsync({
        note,
        visibility,
        activityName,
        activityDate,
      });
      setDraftNote(null);
      setDraftVisibility(null);
      setSavedMessage(
        visibility === "coach"
          ? "Note saved. Your coach can see it on your athlete page."
          : "Note saved. Only you can see it.",
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save the note. Try again.");
    }
  }

  return (
    <section
      aria-labelledby="activity-notes-heading"
      className="rounded-2xl surface-3d p-4 shadow-panel sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2
            id="activity-notes-heading"
            className="display-title text-[1.35rem] text-on-surface"
          >
            Notes
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-muted">
            How did this session feel? Add a note for yourself or your coach.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close notes"
          className="grid size-8 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>

      {noteQuery.isPending ? (
        <div
          aria-busy="true"
          aria-label="Loading note"
          className="mt-4 space-y-3"
        >
          <span className="skeleton block h-28 w-full rounded-xl" />
          <span className="skeleton block h-9 w-44 rounded-full" />
        </div>
      ) : noteQuery.isError ? (
        <div className="mt-4 space-y-3">
          <InlineAlert tone="error">
            {noteQuery.error.message}
          </InlineAlert>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void noteQuery.refetch()}
            disabled={noteQuery.isFetching}
          >
            {noteQuery.isFetching ? "Trying again..." : "Try again"}
          </Button>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {disabled ? (
            <InlineAlert tone="info">
              {readOnly
                ? "Demo mode is read-only. Connect your account to keep notes."
                : unavailableMessage}
            </InlineAlert>
          ) : null}

          <div>
            <label
              htmlFor="activity-note-text"
              className="block text-xs font-medium text-on-surface"
            >
              Your note
            </label>
            <textarea
              id="activity-note-text"
              value={note}
              onChange={(event) => {
                setDraftNote(event.target.value);
                setSavedMessage(null);
              }}
              maxLength={ACTIVITY_NOTE_MAX_LENGTH}
              rows={8}
              disabled={disabled}
              placeholder="Legs felt strong. Kept the pace easy and steady."
              className={inputClassName(false, "mt-1.5 min-h-32 w-full py-2 text-sm")}
            />
            <p className="tnum mt-1 text-right text-[0.68rem] text-muted">
              {note.length.toLocaleString("en-US")} /{" "}
              {ACTIVITY_NOTE_MAX_LENGTH.toLocaleString("en-US")}
            </p>
          </div>

          <fieldset className="min-w-0">
            <legend
              id="activity-note-visibility-label"
              className="text-xs font-medium text-on-surface"
            >
              Who can see this note
            </legend>
            <SegmentedControl
              name="activity-note-visibility"
              value={visibility}
              options={VISIBILITY_OPTIONS}
              onChange={(value) => {
                setDraftVisibility(value);
                setSavedMessage(null);
              }}
              labelledBy="activity-note-visibility-label"
              disabled={disabled}
              className="mt-1.5"
            />
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              {visibility === "coach"
                ? "Your coach can read this note on your athlete page. Other people never see it."
                : "Only you can see this note."}
            </p>
          </fieldset>

          {error ? <InlineAlert tone="error">{error}</InlineAlert> : null}
          {savedMessage ? (
            <p
              role="status"
              className="flex items-start gap-1.5 text-xs font-medium text-secondary"
            >
              <Check
                aria-hidden="true"
                className="mt-0.5 size-3.5 shrink-0"
                strokeWidth={2.2}
              />
              <span className="min-w-0 break-words">{savedMessage}</span>
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => void handleSave()}
              disabled={disabled || !dirty || saveNote.isPending}
            >
              {saveNote.isPending ? (
                <LoaderCircle
                  aria-hidden="true"
                  className="size-3.5 animate-spin motion-reduce:animate-none"
                />
              ) : (
                <Save aria-hidden="true" className="size-3.5" strokeWidth={1.9} />
              )}
              {saveNote.isPending ? "Saving..." : "Save note"}
            </Button>
            {dirty && !disabled ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setDraftNote(null);
                  setDraftVisibility(null);
                  setError(null);
                  setSavedMessage(null);
                }}
                disabled={saveNote.isPending}
              >
                Reset
              </Button>
            ) : null}
          </div>
        </div>
      )}
    </section>
  );
}
