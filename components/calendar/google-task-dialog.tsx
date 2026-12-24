"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Check, LoaderCircle, Trash2, X } from "lucide-react";
import { ApiClientError, apiJson } from "@/lib/api-client";
import { isValidDateKey, type DateKey } from "@/lib/date-keys";
import type { GoogleTask } from "@/lib/google/tasks";
import { cn } from "@/lib/utils";

type FieldErrors = Partial<Record<"title" | "dueDate" | "notes", string>>;

export type GoogleTaskDialogResult = {
  task: GoogleTask;
  action: "created" | "updated" | "completed" | "deleted";
};

type PendingAction = "save" | "complete" | "delete" | null;

function fieldClass(hasError: boolean): string {
  return cn(
    "h-11 w-full rounded-xl border bg-surface px-3 text-sm text-on-surface outline-none transition-colors placeholder:text-muted/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60",
    hasError ? "border-error" : "border-outline",
  );
}

export function GoogleTaskDialog({
  date,
  task,
  onClose,
  onChanged,
}: {
  date?: DateKey;
  task?: GoogleTask;
  onClose: () => void;
  onChanged: (result: GoogleTaskDialogResult) => void;
}) {
  const editing = task !== undefined;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const formId = useId();

  const [title, setTitle] = useState(task?.title ?? "");
  const [dueDate, setDueDate] = useState(task?.dueDate ?? date ?? "");
  const [notes, setNotes] = useState(task?.notes ?? "");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const isBusy = pendingAction !== null;
  const isCompleted = task?.completed === true;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    if (window.matchMedia("(pointer: fine)").matches) {
      titleInputRef.current?.focus();
    }
    return () => {
      if (dialog.open) dialog.close();
      document.documentElement.style.overflow = previousOverflow;
    };
  }, []);

  function requestClose() {
    if (!isBusy) onClose();
  }

  function handleError(error: unknown, fallback: string) {
    if (error instanceof ApiClientError) {
      if (
        error.field === "title" ||
        error.field === "dueDate" ||
        error.field === "notes"
      ) {
        setErrors({ [error.field]: error.message });
        const element = document.querySelector<HTMLElement>(
          `[data-task-field="${error.field}"]`,
        );
        element?.focus();
      } else {
        setServerError(error.message);
      }
    } else {
      setServerError(fallback);
    }
    setPendingAction(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isBusy) return;
    setServerError(null);

    const nextErrors: FieldErrors = {};
    const cleanTitle = title.trim();
    if (!cleanTitle) nextErrors.title = "Add a title for the task.";
    else if (cleanTitle.length > 160) {
      nextErrors.title = "Keep the title to 160 characters or fewer.";
    }
    if (!isValidDateKey(dueDate)) nextErrors.dueDate = "Choose a valid date.";
    const cleanNotes = notes.trim();
    if (cleanNotes.length > 1_000) {
      nextErrors.notes = "Keep the notes to 1,000 characters or fewer.";
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      const first = (["title", "dueDate", "notes"] as const).find(
        (field) => nextErrors[field],
      );
      if (first) {
        const element = document.querySelector<HTMLElement>(
          `[data-task-field="${first}"]`,
        );
        element?.focus();
      }
      return;
    }

    setErrors({});
    setPendingAction("save");
    try {
      if (editing && task) {
        const data = await apiJson<{ task: GoogleTask }>("/api/google/tasks", {
          method: "PATCH",
          body: JSON.stringify({
            taskId: task.id,
            listId: task.listId,
            title: cleanTitle,
            dueDate,
            notes: cleanNotes,
          }),
        });
        onChanged({ task: data.task, action: "updated" });
      } else {
        const data = await apiJson<{ task: GoogleTask }>("/api/google/tasks", {
          method: "POST",
          body: JSON.stringify({
            title: cleanTitle,
            dueDate,
            ...(cleanNotes ? { notes: cleanNotes } : {}),
          }),
        });
        onChanged({ task: data.task, action: "created" });
      }
    } catch (error) {
      handleError(error, "Could not save the task. Try again.");
    }
  }

  async function handleComplete() {
    if (!editing || !task || isBusy) return;
    setServerError(null);
    setPendingAction("complete");
    try {
      const data = await apiJson<{ task: GoogleTask }>("/api/google/tasks", {
        method: "PATCH",
        body: JSON.stringify({
          taskId: task.id,
          listId: task.listId,
          completed: true,
        }),
      });
      onChanged({ task: data.task, action: "completed" });
    } catch (error) {
      handleError(error, "Could not complete the task. Try again.");
    }
  }

  async function handleDelete() {
    if (!editing || !task || isBusy) return;
    setServerError(null);
    setPendingAction("delete");
    try {
      const params = new URLSearchParams({
        taskId: task.id,
        listId: task.listId,
      });
      await apiJson<{ ok: true }>(`/api/google/tasks?${params.toString()}`, {
        method: "DELETE",
      });
      onChanged({ task, action: "deleted" });
    } catch (error) {
      setConfirmDelete(false);
      handleError(error, "Could not delete the task. Try again.");
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="sheet-dialog"
      aria-labelledby={`${formId}-title`}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <div className="pointer-events-none flex h-full w-full items-end justify-center sm:items-center sm:p-6">
        <div className="sheet-panel pointer-events-auto flex max-h-[88dvh] w-full max-w-[480px] flex-col overflow-hidden rounded-t-2xl bg-surface text-on-surface shadow-panel sm:rounded-2xl">
          <div className="flex items-start justify-between gap-4 border-b border-outline px-5 pb-4 pt-5 sm:px-6">
            <div className="min-w-0">
              <h2
                id={`${formId}-title`}
                className="display-title text-[clamp(1.3rem,4.5vw,1.5rem)] text-on-surface"
              >
                {editing ? "Edit Google Task" : "New Google Task"}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                {editing
                  ? "Changes save to Google Tasks. The task stays on the calendar on its due date."
                  : "The task goes to Google Tasks and shows on this calendar on its due date."}
              </p>
            </div>
            <button
              type="button"
              onClick={requestClose}
              disabled={isBusy}
              aria-label="Close task dialog"
              className="grid size-10 shrink-0 place-items-center rounded-xl border border-outline-strong bg-surface text-muted transition-colors hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
            >
              <X aria-hidden="true" className="size-5" />
            </button>
          </div>

          <form
            onSubmit={handleSubmit}
            noValidate
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
              {serverError ? (
                <div
                  role="alert"
                  className="mb-5 rounded-xl border border-error/35 bg-error-container/60 px-4 py-3 text-sm text-on-error-container"
                >
                  {serverError}
                </div>
              ) : null}

              <div className="space-y-4">
                <div>
                  <label
                    htmlFor={`${formId}-title-input`}
                    className="block text-xs font-semibold text-on-surface"
                  >
                    Title
                  </label>
                  <input
                    ref={titleInputRef}
                    id={`${formId}-title-input`}
                    data-task-field="title"
                    type="text"
                    value={title}
                    onChange={(event) => {
                      setTitle(event.target.value);
                      setErrors((current) => ({
                        ...current,
                        title: undefined,
                      }));
                      setServerError(null);
                    }}
                    maxLength={160}
                    required
                    autoComplete="off"
                    placeholder="e.g. Book bike service"
                    disabled={isBusy}
                    aria-invalid={errors.title ? true : undefined}
                    aria-describedby={
                      errors.title ? `${formId}-title-error` : undefined
                    }
                    className={cn(fieldClass(Boolean(errors.title)), "mt-1.5")}
                  />
                  {errors.title ? (
                    <p
                      id={`${formId}-title-error`}
                      className="mt-1.5 text-xs font-medium text-error"
                    >
                      {errors.title}
                    </p>
                  ) : null}
                </div>

                <div>
                  <label
                    htmlFor={`${formId}-date`}
                    className="block text-xs font-semibold text-on-surface"
                  >
                    Due date
                  </label>
                  <input
                    id={`${formId}-date`}
                    data-task-field="dueDate"
                    type="date"
                    value={dueDate}
                    onChange={(event) => {
                      setDueDate(event.target.value);
                      setErrors((current) => ({
                        ...current,
                        dueDate: undefined,
                      }));
                      setServerError(null);
                    }}
                    required
                    disabled={isBusy}
                    aria-invalid={errors.dueDate ? true : undefined}
                    aria-describedby={
                      errors.dueDate ? `${formId}-date-error` : undefined
                    }
                    className={cn(
                      fieldClass(Boolean(errors.dueDate)),
                      "tnum mt-1.5",
                    )}
                  />
                  {errors.dueDate ? (
                    <p
                      id={`${formId}-date-error`}
                      className="mt-1.5 text-xs font-medium text-error"
                    >
                      {errors.dueDate}
                    </p>
                  ) : null}
                </div>

                <div>
                  <label
                    htmlFor={`${formId}-notes`}
                    className="flex items-baseline justify-between gap-2 text-xs font-semibold text-on-surface"
                  >
                    <span>Notes</span>
                    <span className="text-[0.68rem] font-normal text-muted">
                      {notes.length}/1,000
                    </span>
                  </label>
                  <textarea
                    id={`${formId}-notes`}
                    data-task-field="notes"
                    rows={3}
                    value={notes}
                    onChange={(event) => {
                      setNotes(event.target.value);
                      setErrors((current) => ({
                        ...current,
                        notes: undefined,
                      }));
                      setServerError(null);
                    }}
                    maxLength={1_000}
                    disabled={isBusy}
                    placeholder="Optional details."
                    aria-invalid={errors.notes ? true : undefined}
                    aria-describedby={
                      errors.notes ? `${formId}-notes-error` : undefined
                    }
                    className={cn(
                      "mt-1.5 min-h-24 w-full resize-y rounded-xl border bg-surface px-3 py-2.5 text-sm leading-relaxed text-on-surface outline-none transition-colors placeholder:text-muted/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60",
                      errors.notes ? "border-error" : "border-outline",
                    )}
                  />
                  {errors.notes ? (
                    <p
                      id={`${formId}-notes-error`}
                      className="mt-1.5 text-xs font-medium text-error"
                    >
                      {errors.notes}
                    </p>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-outline bg-surface px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 sm:px-6">
              {editing && confirmDelete ? (
                <>
                  <p className="mr-auto text-sm font-medium text-on-surface">
                    Delete this task in Google Tasks?
                  </p>
                  <button
                    type="button"
                    autoFocus
                    onClick={() => setConfirmDelete(false)}
                    disabled={isBusy}
                    className="inline-flex h-10 items-center justify-center rounded-xl border border-outline-strong bg-surface px-4 text-sm font-medium text-on-surface transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
                  >
                    Keep task
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete()}
                    disabled={isBusy}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-error/40 bg-surface px-4 text-sm font-medium text-error transition-colors hover:bg-error-container/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
                  >
                    {pendingAction === "delete" ? (
                      <LoaderCircle
                        aria-hidden="true"
                        className="size-4 animate-spin"
                      />
                    ) : (
                      <Trash2 aria-hidden="true" className="size-4" />
                    )}
                    Delete task
                  </button>
                </>
              ) : (
                <>
                  {editing && task ? (
                    <div className="mr-auto flex flex-wrap items-center gap-2">
                      {!isCompleted ? (
                        <button
                          type="button"
                          onClick={() => void handleComplete()}
                          disabled={isBusy}
                          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-outline-strong bg-surface px-4 text-sm font-medium text-on-surface transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
                        >
                          {pendingAction === "complete" ? (
                            <LoaderCircle
                              aria-hidden="true"
                              className="size-4 animate-spin"
                            />
                          ) : (
                            <Check aria-hidden="true" className="size-4" />
                          )}
                          Complete
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        disabled={isBusy}
                        className="inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-muted transition-colors hover:bg-surface-muted hover:text-error focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
                      >
                        <Trash2 aria-hidden="true" className="size-4" />
                        Delete
                      </button>
                    </div>
                  ) : null}
                  <button
                    type="button"
                    onClick={requestClose}
                    disabled={isBusy}
                    className="inline-flex h-10 items-center justify-center rounded-xl border border-outline-strong bg-surface px-4 text-sm font-medium text-on-surface transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isBusy}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
                  >
                    {pendingAction === "save" ? (
                      <LoaderCircle
                        aria-hidden="true"
                        className="size-4 animate-spin"
                      />
                    ) : null}
                    {editing ? "Save changes" : "Add task"}
                  </button>
                </>
              )}
            </div>
          </form>
        </div>
      </div>
    </dialog>
  );
}
