"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { CalendarPlus, FileUp, LoaderCircle, Trash2 } from "lucide-react";
import { buttonClassName } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { useImportedCalendar } from "@/hooks/use-imported-calendar";
import {
  buildImportedCalendar,
  CalendarImportError,
  MAX_IMPORT_BYTES,
} from "@/lib/calendar-import";

function formatImportedAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  try {
    return date.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

export function ImportCalendarSettings() {
  const { calendar, saveCalendar, removeCalendar } = useImportedCalendar();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [message, setMessage] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  async function handleImport() {
    if (!file || importing) return;
    setMessage(null);
    if (file.size > MAX_IMPORT_BYTES) {
      setMessage({
        tone: "error",
        text: "This file is larger than 1 MB. Choose a smaller .ics calendar file.",
      });
      return;
    }
    setImporting(true);
    try {
      const text = await file.text();
      const next = buildImportedCalendar(file.name, text);
      const result = saveCalendar(next);
      if (!result.ok) {
        setMessage({ tone: "error", text: result.error });
        return;
      }
      setFile(null);
      if (inputRef.current) inputRef.current.value = "";
      setMessage({
        tone: "success",
        text: `Imported ${next.events.length} ${
          next.events.length === 1 ? "date" : "dates"
        } from ${next.fileName}. Open your calendar to see them.`,
      });
    } catch (error) {
      setMessage({
        tone: "error",
        text:
          error instanceof CalendarImportError
            ? error.message
            : "Could not read this file. Choose an .ics calendar file.",
      });
    } finally {
      setImporting(false);
    }
  }

  function handleRemove() {
    removeCalendar();
    setFile(null);
    if (inputRef.current) inputRef.current.value = "";
    setMessage({
      tone: "success",
      text: "Imported calendar removed. Its dates no longer show on the calendar.",
    });
  }

  const importedAt = calendar ? formatImportedAt(calendar.importedAt) : "";

  return (
    <section
      aria-labelledby="import-calendar-heading"
      className="overflow-hidden rounded-xl border border-outline bg-surface shadow-panel"
    >
      <div className="px-5 pt-5 sm:px-6 sm:pt-6">
        <h2
          id="import-calendar-heading"
          className="text-base font-semibold text-on-surface"
        >
          Imported calendar
        </h2>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
          Upload an .ics calendar file to fill dates on your calendar. Imported
          dates show as read-only entries and stay on this device. You can
          replace or remove the import at any time.
        </p>
      </div>

      <div className="mt-4 space-y-4 border-t border-outline px-5 py-5 sm:px-6">
        {calendar ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline bg-surface-muted/50 px-4 py-3">
            <div className="flex min-w-0 items-start gap-3">
              <CalendarPlus
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-secondary"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-on-surface">
                  {calendar.fileName}
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  {calendar.events.length}{" "}
                  {calendar.events.length === 1 ? "date" : "dates"} imported
                  {importedAt ? ` on ${importedAt}` : ""}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/calendar"
                className={buttonClassName({ variant: "outline", size: "sm" })}
              >
                Open calendar
              </Link>
              <button
                type="button"
                onClick={handleRemove}
                className={buttonClassName({
                  variant: "ghost",
                  size: "sm",
                  className:
                    "text-error hover:bg-error-surface hover:text-error",
                })}
              >
                <Trash2 aria-hidden="true" className="size-3.5" />
                Remove
              </button>
            </div>
          </div>
        ) : null}

        <div className="space-y-3">
          <label
            htmlFor="import-calendar-file"
            className="block text-xs font-semibold text-on-surface"
          >
            Choose an .ics file
          </label>
          <input
            ref={inputRef}
            id="import-calendar-file"
            type="file"
            accept=".ics,text/calendar"
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
              setMessage(null);
            }}
            className="block w-full cursor-pointer rounded-xl border border-outline bg-surface text-sm text-muted file:mr-3 file:cursor-pointer file:rounded-l-xl file:border-0 file:border-r file:border-outline file:bg-surface-muted file:px-3 file:py-2.5 file:text-xs file:font-medium file:text-on-surface hover:file:bg-surface-strong"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleImport()}
              disabled={!file || importing}
              className={buttonClassName({ size: "sm" })}
            >
              {importing ? (
                <LoaderCircle
                  aria-hidden="true"
                  className="size-3.5 animate-spin"
                />
              ) : (
                <FileUp aria-hidden="true" className="size-3.5" />
              )}
              {calendar ? "Replace imported calendar" : "Import calendar"}
            </button>
            {file ? (
              <span className="min-w-0 max-w-full truncate text-xs text-muted">
                {file.name}
              </span>
            ) : null}
          </div>
        </div>

        {message ? (
          <InlineAlert tone={message.tone}>{message.text}</InlineAlert>
        ) : null}
      </div>
    </section>
  );
}
