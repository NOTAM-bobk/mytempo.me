"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Plus, Save, Trash2, X } from "lucide-react";
import { BrainCanvas } from "@/components/brain/brain-canvas";
import { MascotBadge } from "@/components/ui/mascot";
import { Button } from "@/components/ui/button";
import { useBrainNodes } from "@/hooks/use-athlete-brain";
import {
  BRAIN_CATEGORIES,
  BRAIN_CATEGORY_OPTIONS,
  BRAIN_DETAIL_MAX,
  BRAIN_SOURCE_LABELS,
  BRAIN_TITLE_MAX,
  buildBrainLinks,
  type BrainCategory,
  type BrainNode,
} from "@/lib/brain";
import { cn } from "@/lib/utils";

const CATEGORY_LABELS: Record<BrainCategory, string> = Object.fromEntries(
  BRAIN_CATEGORY_OPTIONS.map((option) => [option.value, option.label]),
) as Record<BrainCategory, string>;

const CATEGORY_COLOR: Record<BrainCategory, string> = {
  profile: "var(--primary)",
  training: "var(--sport-run)",
  health: "var(--chart-hr)",
  goals: "var(--zone-4)",
  preferences: "var(--secondary)",
  other: "var(--sport-other)",
};

const FIELD_CLASS =
  "w-full rounded-xl border border-outline bg-surface px-3 text-sm text-on-surface outline-none transition-colors placeholder:text-muted/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60";

function SourceBadge({ node }: { node: BrainNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-outline bg-surface-muted px-2 py-0.5 text-[0.68rem] font-medium text-muted">
      <span
        aria-hidden="true"
        className="size-2 rounded-full"
        style={{ backgroundColor: CATEGORY_COLOR[node.category] }}
      />
      {BRAIN_SOURCE_LABELS[node.source]} · {CATEGORY_LABELS[node.category]}
    </span>
  );
}

type BrainDialogState = { mode: "add" } | { mode: "edit"; nodeId: string };

type EntryInput = {
  title: string;
  detail: string;
  category: BrainCategory;
};

function BrainEntryDialog({
  mode,
  node,
  onClose,
  onAdd,
  onUpdate,
  onRemove,
}: {
  mode: "add" | "edit";
  node: BrainNode | null;
  onClose: () => void;
  onAdd: (input: EntryInput) => void;
  onUpdate: (patch: EntryInput) => void;
  onRemove: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const firstFieldRef = useRef<HTMLInputElement>(null);
  const formId = useId();
  const titleId = `${formId}-dialog-title`;
  const readOnly = mode === "edit" && Boolean(node?.isFact);
  const [title, setTitle] = useState(node?.title ?? "");
  const [detail, setDetail] = useState(node?.detail ?? "");
  const [category, setCategory] = useState<BrainCategory>(
    node?.category ?? "profile",
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    (firstFieldRef.current ?? dialog).focus();
    return () => {
      if (dialog.open) dialog.close();
      document.documentElement.style.overflow = previousOverflow;
    };
  }, []);

  const trimmedTitle = title.trim();
  const trimmedDetail = detail.trim();
  const changed =
    !node ||
    trimmedTitle !== node.title ||
    trimmedDetail !== node.detail ||
    category !== node.category;
  const canSave =
    !readOnly &&
    trimmedTitle.length > 0 &&
    trimmedDetail.length > 0 &&
    (mode === "add" || changed);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (readOnly) return;
    if (!trimmedTitle) {
      setError("Add a short title.");
      return;
    }
    if (!trimmedDetail) {
      setError("Add the detail to save.");
      return;
    }
    setError(null);
    const input = {
      title: trimmedTitle,
      detail: trimmedDetail,
      category,
    };
    if (mode === "add") onAdd(input);
    else onUpdate(input);
  }

  const heading =
    mode === "add"
      ? "Add a detail"
      : readOnly
        ? "Activity fact"
        : "Open note";

  return (
    <dialog
      ref={dialogRef}
      className="sheet-dialog"
      aria-labelledby={titleId}
      tabIndex={-1}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="pointer-events-none flex h-full w-full items-end justify-center sm:items-center sm:p-6">
        <div className="sheet-panel pointer-events-auto flex max-h-[90dvh] w-full max-w-[540px] flex-col overflow-hidden rounded-t-2xl border border-outline bg-surface text-on-surface shadow-panel sm:max-h-[86dvh] sm:rounded-xl">
          <div className="flex items-start justify-between gap-4 border-b border-outline px-5 pb-4 pt-5 sm:px-6">
            <div className="min-w-0">
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted">
                Athlete Brain
              </p>
              <h2
                id={titleId}
                className="display-title mt-0.5 text-[1.35rem] text-on-surface"
              >
                {heading}
              </h2>
              {node ? (
                <div className="mt-2">
                  <SourceBadge node={node} />
                </div>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className="grid size-9 shrink-0 place-items-center rounded-xl border border-outline-strong bg-surface text-muted transition-colors hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <X aria-hidden="true" className="size-4" strokeWidth={1.9} />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
            {readOnly && node ? (
              <div className="space-y-3">
                <div>
                  <p className="text-base font-semibold text-on-surface">
                    {node.title}
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-muted">
                    {node.detail}
                  </p>
                </div>
                <p className="text-xs leading-relaxed text-muted">
                  The site collected this from your activity history. New
                  sessions update it automatically.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onRemove}
                  className="text-error hover:bg-error-surface hover:text-error"
                >
                  <Trash2 aria-hidden="true" className="size-3.5" />
                  Remove from brain
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                <p className="text-sm leading-relaxed text-muted">
                  {mode === "add"
                    ? "Injuries, goals, routines, likes, or anything the AI should know."
                    : "Edit this note, change its category, or remove it from your brain."}
                </p>
                {error ? (
                  <p
                    role="alert"
                    className="rounded-xl border border-error/35 bg-error-container/60 px-3.5 py-2.5 text-xs font-medium text-on-error-container"
                  >
                    {error}
                  </p>
                ) : null}
                <div>
                  <label
                    htmlFor={`${formId}-title`}
                    className="block text-xs font-semibold text-on-surface"
                  >
                    Title
                  </label>
                  <input
                    ref={firstFieldRef}
                    id={`${formId}-title`}
                    type="text"
                    value={title}
                    maxLength={BRAIN_TITLE_MAX}
                    onChange={(event) => {
                      setTitle(event.target.value);
                      setError(null);
                    }}
                    placeholder="e.g. Left knee niggle"
                    className={cn(FIELD_CLASS, "mt-1.5 h-10")}
                  />
                </div>
                <div>
                  <label
                    htmlFor={`${formId}-detail`}
                    className="block text-xs font-semibold text-on-surface"
                  >
                    Detail
                  </label>
                  <textarea
                    id={`${formId}-detail`}
                    rows={4}
                    value={detail}
                    maxLength={BRAIN_DETAIL_MAX}
                    onChange={(event) => {
                      setDetail(event.target.value);
                      setError(null);
                    }}
                    placeholder="e.g. Feels tight on downhills after long runs. Keep easy days flat."
                    className={cn(
                      FIELD_CLASS,
                      "mt-1.5 min-h-24 resize-y py-2.5 leading-relaxed",
                    )}
                  />
                </div>
                <div>
                  <label
                    htmlFor={`${formId}-category`}
                    className="block text-xs font-semibold text-on-surface"
                  >
                    Category
                  </label>
                  <select
                    id={`${formId}-category`}
                    value={category}
                    onChange={(event) =>
                      setCategory(event.target.value as BrainCategory)
                    }
                    className={cn(FIELD_CLASS, "mt-1.5 h-10")}
                  >
                    {BRAIN_CATEGORY_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button type="submit" size="sm" disabled={!canSave}>
                    {mode === "add" ? (
                      <Plus aria-hidden="true" className="size-3.5" />
                    ) : (
                      <Save aria-hidden="true" className="size-3.5" />
                    )}
                    {mode === "add" ? "Add to brain" : "Save note"}
                  </Button>
                  {mode === "edit" ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={onRemove}
                      className="text-error hover:bg-error-surface hover:text-error"
                    >
                      <Trash2 aria-hidden="true" className="size-3.5" />
                      Remove
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={onClose}
                    >
                      Cancel
                    </Button>
                  )}
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}

/**
 * Athlete Brain page: a large 3D canvas of facts about the athlete from
 * activities, the AI, and the athlete. Saves to the zone2 account when
 * backend sync is on, with a local copy on this device.
 */
export function AthleteBrainView({
  intervalsConnected,
}: {
  intervalsConnected: boolean;
}) {
  const { nodes, factsPending, addEntry, updateEntry, removeEntry, setPosition } =
    useBrainNodes(intervalsConnected);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<BrainDialogState | null>(null);
  const links = useMemo(() => buildBrainLinks(nodes), [nodes]);
  const editNode =
    dialog?.mode === "edit"
      ? (nodes.find((node) => node.id === dialog.nodeId) ?? null)
      : null;
  const activeDialog =
    dialog && (dialog.mode === "add" || editNode) ? dialog : null;

  const factCount = nodes.filter((node) => node.source === "activity").length;
  const aiCount = nodes.filter((node) => node.source === "ai").length;
  const youCount = nodes.filter((node) => node.source === "you").length;

  function closeDialog() {
    setDialog(null);
    setSelectedId(null);
  }

  function handleSelect(id: string | null) {
    setSelectedId(id);
    setDialog(id ? { mode: "edit", nodeId: id } : null);
  }

  return (
    <div className="space-y-5">
      <header className="rounded-2xl border border-outline bg-surface px-5 py-5 shadow-panel sm:px-6 sm:py-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <h1 className="display-title text-[1.55rem] leading-tight text-on-surface sm:text-[1.85rem]">
              Athlete Brain
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
              Living notes about you: facts the site collects from your
              activities, what the AI learns, and details you add. The AI reads
              this brain in chat and can add or edit notes with your
              confirmation. Notes save to your zone2 account when backend
              sync is on, with a local copy on this device.
            </p>
            <p className="tnum mt-2 text-xs text-muted">
              <span className="font-semibold text-on-surface">
                {nodes.length}
              </span>{" "}
              {nodes.length === 1 ? "note" : "notes"} · {factCount} from
              activities · {aiCount} from AI · {youCount} from you
              {factsPending ? " · Loading activity facts..." : ""}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <Button
              type="button"
              onClick={() => {
                setSelectedId(null);
                setDialog({ mode: "add" });
              }}
              className="h-10"
            >
              <Plus aria-hidden="true" className="size-4" />
              Add detail
            </Button>
            <MascotBadge
              pose="think"
              size={52}
              className="hidden shrink-0 sm:inline-grid"
            />
          </div>
        </div>
      </header>

      <div className="min-w-0">
        <BrainCanvas
          nodes={nodes}
          links={links}
          selectedId={selectedId}
          onSelect={handleSelect}
          onMove={setPosition}
        />
        {!intervalsConnected ? (
          <p className="mt-2 text-xs leading-relaxed text-muted">
            Connect intervals.icu in Settings to let the site collect activity
            facts automatically.
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-outline bg-surface-muted/40 px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div>
          <p className="text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-muted">
            Box colours
          </p>
          <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1.5 text-xs text-muted">
            {BRAIN_CATEGORIES.map((category) => (
              <li key={category} className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="size-2 rounded-full"
                  style={{ backgroundColor: CATEGORY_COLOR[category] }}
                />
                {CATEGORY_LABELS[category]}
              </li>
            ))}
          </ul>
        </div>
        <p className="max-w-md text-xs leading-relaxed text-muted sm:text-right">
          Click a box to open its details. Drag a box to move it. Drag the
          background to turn the brain.
        </p>
      </div>

      {activeDialog ? (
        <BrainEntryDialog
          key={
            activeDialog.mode === "edit"
              ? `edit:${activeDialog.nodeId}`
              : "add"
          }
          mode={activeDialog.mode}
          node={editNode}
          onClose={closeDialog}
          onAdd={(input) => {
            const entry = addEntry({ ...input, source: "you" });
            setDialog(null);
            setSelectedId(entry.id);
          }}
          onUpdate={(patch) => {
            if (!editNode) return;
            updateEntry(editNode.id, patch);
            closeDialog();
          }}
          onRemove={() => {
            if (editNode) removeEntry(editNode.id);
            closeDialog();
          }}
        />
      ) : null}
    </div>
  );
}
