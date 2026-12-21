"use client";

import { useId, useMemo, useState, type FormEvent } from "react";
import { Plus, Save, Trash2 } from "lucide-react";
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

function NoteEditor({
  node,
  onSave,
  onRemove,
}: {
  node: BrainNode;
  onSave: (patch: {
    title: string;
    detail: string;
    category: BrainCategory;
  }) => void;
  onRemove: () => void;
}) {
  const formId = useId();
  const [title, setTitle] = useState(node.title);
  const [detail, setDetail] = useState(node.detail);
  const [category, setCategory] = useState<BrainCategory>(node.category);
  const [error, setError] = useState<string | null>(null);

  const readOnly = node.isFact;
  const trimmedTitle = title.trim();
  const trimmedDetail = detail.trim();
  const changed =
    trimmedTitle !== node.title ||
    trimmedDetail !== node.detail ||
    category !== node.category;
  const canSave =
    !readOnly &&
    changed &&
    trimmedTitle.length > 0 &&
    trimmedDetail.length > 0;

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
    onSave({ title: trimmedTitle, detail: trimmedDetail, category });
  }

  return (
    <div className="overflow-hidden rounded-xl border border-outline bg-surface shadow-panel">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline px-4 py-3">
        <h2 className="text-sm font-semibold text-on-surface">
          {readOnly ? "Activity fact" : "Open note"}
        </h2>
        <SourceBadge node={node} />
      </div>

      {readOnly ? (
        <div className="space-y-3 px-4 py-4">
          <div>
            <p className="text-base font-semibold text-on-surface">
              {node.title}
            </p>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              {node.detail}
            </p>
          </div>
          <p className="text-xs leading-relaxed text-muted">
            The site collected this from your activity history. New sessions
            update it automatically.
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
        <form onSubmit={handleSubmit} noValidate className="space-y-3 px-4 py-4">
          {error ? (
            <p role="alert" className="text-xs font-medium text-error">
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
              id={`${formId}-title`}
              type="text"
              value={title}
              maxLength={BRAIN_TITLE_MAX}
              onChange={(event) => {
                setTitle(event.target.value);
                setError(null);
              }}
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
              className={cn(FIELD_CLASS, "mt-1.5 min-h-24 resize-y py-2.5 leading-relaxed")}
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
              <Save aria-hidden="true" className="size-3.5" />
              Save note
            </Button>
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
          </div>
        </form>
      )}
    </div>
  );
}

function AddNoteForm({
  onAdd,
}: {
  onAdd: (input: {
    title: string;
    detail: string;
    category: BrainCategory;
  }) => void;
}) {
  const formId = useId();
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [category, setCategory] = useState<BrainCategory>("profile");
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedTitle = title.trim();
    const trimmedDetail = detail.trim();
    if (!trimmedTitle) {
      setError("Add a short title.");
      return;
    }
    if (!trimmedDetail) {
      setError("Add the detail to save.");
      return;
    }
    setError(null);
    onAdd({ title: trimmedTitle, detail: trimmedDetail, category });
    setTitle("");
    setDetail("");
    setCategory("profile");
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="overflow-hidden rounded-xl border border-outline bg-surface shadow-panel"
    >
      <div className="border-b border-outline px-4 py-3">
        <h2 className="text-sm font-semibold text-on-surface">
          Add a detail about you
        </h2>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">
          Injuries, goals, routines, likes, or anything the AI should know.
        </p>
      </div>
      <div className="space-y-3 px-4 py-4">
        {error ? (
          <p role="alert" className="text-xs font-medium text-error">
            {error}
          </p>
        ) : null}
        <div>
          <label
            htmlFor={`${formId}-add-title`}
            className="block text-xs font-semibold text-on-surface"
          >
            Title
          </label>
          <input
            id={`${formId}-add-title`}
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
            htmlFor={`${formId}-add-detail`}
            className="block text-xs font-semibold text-on-surface"
          >
            Detail
          </label>
          <textarea
            id={`${formId}-add-detail`}
            rows={3}
            value={detail}
            maxLength={BRAIN_DETAIL_MAX}
            onChange={(event) => {
              setDetail(event.target.value);
              setError(null);
            }}
            placeholder="e.g. Feels tight on downhills after long runs. Keep easy days flat."
            className={cn(FIELD_CLASS, "mt-1.5 min-h-20 resize-y py-2.5 leading-relaxed")}
          />
        </div>
        <div>
          <label
            htmlFor={`${formId}-add-category`}
            className="block text-xs font-semibold text-on-surface"
          >
            Category
          </label>
          <select
            id={`${formId}-add-category`}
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
        <Button type="submit" size="sm">
          <Plus aria-hidden="true" className="size-3.5" />
          Add to brain
        </Button>
      </div>
    </form>
  );
}

/**
 * Athlete Brain page: a 3D canvas of facts about the athlete from activities,
 * the AI, and the athlete. Everything stays on this device.
 */
export function AthleteBrainView({
  intervalsConnected,
}: {
  intervalsConnected: boolean;
}) {
  const { nodes, factsPending, addEntry, updateEntry, removeEntry, setPosition } =
    useBrainNodes(intervalsConnected);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const links = useMemo(() => buildBrainLinks(nodes), [nodes]);
  const selectedNode = nodes.find((node) => node.id === selectedId) ?? null;

  const factCount = nodes.filter((node) => node.source === "activity").length;
  const aiCount = nodes.filter((node) => node.source === "ai").length;
  const youCount = nodes.filter((node) => node.source === "you").length;

  return (
    <div className="space-y-5">
      <header className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="display-title text-[1.55rem] leading-tight text-on-surface sm:text-[1.85rem]">
            Athlete Brain
          </h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
            Living notes about you: facts the site collects from your
            activities, what the AI learns, and details you add. The AI reads
            this brain in chat and can add or edit notes with your
            confirmation. Everything stays on this device.
          </p>
          <p className="tnum mt-2 text-xs text-muted">
            <span className="font-semibold text-on-surface">{nodes.length}</span>{" "}
            {nodes.length === 1 ? "note" : "notes"} · {factCount} from
            activities · {aiCount} from AI · {youCount} from you
            {factsPending ? " · Loading activity facts..." : ""}
          </p>
        </div>
        <MascotBadge
          pose="think"
          size={52}
          className="hidden shrink-0 sm:inline-grid"
        />
      </header>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          <BrainCanvas
            nodes={nodes}
            links={links}
            selectedId={selectedNode?.id ?? null}
            onSelect={setSelectedId}
            onMove={setPosition}
          />
          {!intervalsConnected ? (
            <p className="mt-2 text-xs leading-relaxed text-muted">
              Connect intervals.icu in Settings to let the site collect activity
              facts automatically.
            </p>
          ) : null}
        </div>

        <div className="space-y-4">
          {selectedNode ? (
            <NoteEditor
              key={selectedNode.id}
              node={selectedNode}
              onSave={(patch) => updateEntry(selectedNode.id, patch)}
              onRemove={() => {
                removeEntry(selectedNode.id);
                setSelectedId(null);
              }}
            />
          ) : (
            <div className="rounded-xl border border-dashed border-outline bg-surface-muted/40 px-4 py-4 text-sm leading-relaxed text-muted">
              Click a box on the brain to see its details, edit it, or move it.
            </div>
          )}

          <AddNoteForm
            onAdd={(input) => {
              const entry = addEntry({ ...input, source: "you" });
              setSelectedId(entry.id);
            }}
          />

          <div className="rounded-xl border border-outline bg-surface-muted/40 px-4 py-3">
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
        </div>
      </div>
    </div>
  );
}
