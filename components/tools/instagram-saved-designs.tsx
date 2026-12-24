"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { BookmarkPlus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { inputClassName } from "@/components/ui/secret-input";
import {
  INSTA_FORMATS,
  INSTA_STYLES,
} from "@/lib/instagram-post";
import {
  MAX_INSTA_PRESET_NAME,
  type InstaPreset,
} from "@/lib/instagram-presets";

function swatchColors(preset: InstaPreset): readonly string[] {
  if (preset.design.style === "custom") {
    return [
      preset.design.custom.backgroundTop,
      preset.design.custom.accent,
      preset.design.custom.text,
    ];
  }
  const style = INSTA_STYLES.find((item) => item.id === preset.design.style);
  return style?.swatch ?? ["#101f24", "#ff7a45", "#f5f7f4"];
}

/**
 * Saved Insta designs. The list sits in the design card, above the style
 * picker. Designs stay in local storage on this device.
 */
export function InstagramSavedDesigns({
  presets,
  onApply,
  onSave,
  onDelete,
}: {
  presets: readonly InstaPreset[];
  onApply: (preset: InstaPreset) => void;
  onSave: (name: string) => void;
  onDelete: (id: string) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!saving) return;
    inputRef.current?.focus();
  }, [saving]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSave(name);
    setName("");
    setSaving(false);
  }

  return (
    <div className="mt-4 rounded-xl border border-outline bg-surface-muted/35 p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted">Saved designs</p>
          <p className="mt-0.5 text-[0.68rem] leading-snug text-muted">
            Your latest design is kept on this device. Save it with a name to
            use the same look on another post.
          </p>
        </div>
        {saving ? null : (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSaving(true)}
            className="shrink-0"
          >
            <BookmarkPlus
              aria-hidden="true"
              className="size-3.5"
              strokeWidth={1.9}
            />
            Save design
          </Button>
        )}
      </div>

      {saving ? (
        <form
          onSubmit={handleSubmit}
          className="mt-2.5 flex flex-wrap items-center gap-1.5"
        >
          <label htmlFor={inputId} className="sr-only">
            Design name
          </label>
          <input
            ref={inputRef}
            id={inputId}
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={MAX_INSTA_PRESET_NAME}
            placeholder="Name this design"
            autoComplete="off"
            className={inputClassName(false, "min-w-0 flex-1")}
          />
          <Button type="submit" size="sm">
            Save
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setSaving(false);
              setName("");
            }}
          >
            Cancel
          </Button>
        </form>
      ) : null}

      {presets.length > 0 ? (
        <ul className="mt-2.5 flex max-h-52 flex-col gap-1.5 overflow-y-auto pr-0.5">
          {presets.map((preset) => {
            const style = INSTA_STYLES.find(
              (item) => item.id === preset.design.style,
            );
            const format = INSTA_FORMATS.find(
              (item) => item.id === preset.design.format,
            );
            return (
              <li key={preset.id} className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onApply(preset)}
                  aria-label={`Use ${preset.name}`}
                  className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg border border-outline bg-surface px-2.5 py-2 text-left transition-colors duration-150 hover:bg-surface-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <span
                    aria-hidden="true"
                    className="flex h-7 w-9 shrink-0 overflow-hidden rounded-md border border-outline"
                  >
                    {swatchColors(preset).map((color, index) => (
                      <span
                        key={index}
                        className="flex-1"
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium text-on-surface">
                      {preset.name}
                    </span>
                    <span className="block truncate text-[0.68rem] text-muted">
                      {style?.label ?? "Style"} · {format?.label ?? "Format"}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(preset.id)}
                  aria-label={`Delete ${preset.name}`}
                  title="Delete design"
                  className="grid size-8 shrink-0 place-items-center rounded-lg text-muted transition-colors duration-150 hover:bg-surface-muted hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <Trash2
                    aria-hidden="true"
                    className="size-3.5"
                    strokeWidth={1.8}
                  />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
