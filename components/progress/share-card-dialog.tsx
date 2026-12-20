"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, Copy, Download, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { RadarAxis, RankProgress } from "@/lib/progress/types";

const CARD_WIDTH = 1080;
const CARD_HEIGHT = 1350;

const COLORS = {
  bgTop: "#0b191d",
  bgBottom: "#10262c",
  ink: "#edf4f1",
  muted: "#9bb2b0",
  faint: "#6e8a88",
  papaya: "#ff9a70",
  aqua: "#5fe0cc",
  grid: "rgba(213, 235, 230, 0.14)",
  panel: "rgba(255, 255, 255, 0.045)",
} as const;

export type ShareCardData = {
  weekLabel: string;
  complianceScore: number | null;
  complianceMode: "planned" | "fallback" | "empty";
  rank: RankProgress;
  radar: readonly RadarAxis[];
};

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawRadar(
  ctx: CanvasRenderingContext2D,
  axes: readonly RadarAxis[],
  cx: number,
  cy: number,
  radius: number,
  fontFamily: string,
): void {
  if (axes.length === 0) return;
  const angleAt = (index: number) => ((-90 + index * 72) * Math.PI) / 180;
  const pointAt = (index: number, ratio: number) => {
    const angle = angleAt(index);
    return {
      x: cx + Math.cos(angle) * radius * ratio,
      y: cy + Math.sin(angle) * radius * ratio,
    };
  };

  ctx.lineWidth = 2;
  ctx.strokeStyle = COLORS.grid;
  for (const level of [0.25, 0.5, 0.75, 1]) {
    ctx.beginPath();
    axes.forEach((_, index) => {
      const point = pointAt(index, level);
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });
    ctx.closePath();
    ctx.stroke();
  }

  ctx.beginPath();
  axes.forEach((_, index) => {
    const point = pointAt(index, 1);
    ctx.moveTo(cx, cy);
    ctx.lineTo(point.x, point.y);
  });
  ctx.stroke();

  ctx.beginPath();
  axes.forEach((axis, index) => {
    const point = pointAt(index, axis.available ? axis.score / 100 : 0);
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.closePath();
  ctx.fillStyle = "rgba(255, 154, 112, 0.22)";
  ctx.fill();
  ctx.strokeStyle = COLORS.papaya;
  ctx.lineWidth = 4;
  ctx.lineJoin = "round";
  ctx.stroke();

  axes.forEach((axis, index) => {
    const point = pointAt(index, axis.available ? axis.score / 100 : 0);
    ctx.beginPath();
    ctx.arc(point.x, point.y, 9, 0, Math.PI * 2);
    ctx.fillStyle = axis.available ? COLORS.papaya : COLORS.faint;
    ctx.fill();
    ctx.strokeStyle = COLORS.bgTop;
    ctx.lineWidth = 3;
    ctx.stroke();
  });

  ctx.font = `600 24px ${fontFamily}`;
  ctx.fillStyle = COLORS.muted;
  ctx.textBaseline = "middle";
  axes.forEach((axis, index) => {
    const angle = angleAt(index);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const x = cx + cos * (radius + 46);
    const y = cy + sin * (radius + 40);
    ctx.textAlign = Math.abs(cos) < 0.2 ? "center" : cos > 0 ? "left" : "right";
    ctx.fillText(axis.label, x, y);
  });
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
}

/** Draw the share card on a canvas using fixed colors and the app font. */
export function renderShareCard(data: ShareCardData): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const fontFamily =
    (typeof document !== "undefined" &&
      window.getComputedStyle(document.body).fontFamily) ||
    "system-ui, sans-serif";

  const background = ctx.createLinearGradient(0, 0, 0, CARD_HEIGHT);
  background.addColorStop(0, COLORS.bgTop);
  background.addColorStop(1, COLORS.bgBottom);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  const glow = ctx.createRadialGradient(940, 80, 0, 940, 80, 540);
  glow.addColorStop(0, "rgba(184, 66, 18, 0.5)");
  glow.addColorStop(1, "rgba(184, 66, 18, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, CARD_WIDTH, 700);

  const glowBottom = ctx.createRadialGradient(80, 1320, 0, 80, 1320, 460);
  glowBottom.addColorStop(0, "rgba(11, 107, 96, 0.45)");
  glowBottom.addColorStop(1, "rgba(11, 107, 96, 0)");
  ctx.fillStyle = glowBottom;
  ctx.fillRect(0, 800, CARD_WIDTH, CARD_HEIGHT - 800);

  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.font = `700 26px ${fontFamily}`;
  ctx.fillStyle = COLORS.papaya;
  ctx.fillText("MYTEMPO · PROGRESS", 80, 108);

  ctx.font = `600 46px ${fontFamily}`;
  ctx.fillStyle = COLORS.ink;
  ctx.fillText(data.weekLabel, 80, 176, 920);

  ctx.font = `600 24px ${fontFamily}`;
  ctx.fillStyle = COLORS.muted;
  ctx.fillText("WEEKLY COMPLIANCE", 80, 262);

  ctx.font = `700 176px ${fontFamily}`;
  ctx.fillStyle = COLORS.papaya;
  const scoreText =
    data.complianceScore === null ? "—" : `${data.complianceScore}%`;
  ctx.fillText(scoreText, 76, 452);
  const scoreWidth = ctx.measureText(scoreText).width;
  if (data.complianceScore !== null) {
    ctx.font = `600 44px ${fontFamily}`;
    ctx.fillStyle = COLORS.muted;
    ctx.fillText("/ 100", 76 + scoreWidth + 22, 452);
  }

  ctx.font = `400 26px ${fontFamily}`;
  ctx.fillStyle = COLORS.muted;
  const subtitle =
    data.complianceMode === "planned"
      ? "Planned sessions, duration, zones, and rest days"
      : data.complianceMode === "fallback"
        ? "No planned sessions: active-day consistency and recovery"
        : "No scored sessions or recovery readings this week";
  ctx.fillText(subtitle, 80, 512, 920);

  // Rank panel
  roundedRectPath(ctx, 80, 560, 920, 150, 28);
  ctx.fillStyle = COLORS.panel;
  ctx.fill();
  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.font = `600 20px ${fontFamily}`;
  ctx.fillStyle = COLORS.muted;
  ctx.fillText("RANK", 116, 606);
  ctx.font = `600 38px ${fontFamily}`;
  ctx.fillStyle = COLORS.ink;
  ctx.fillText(data.rank.current.name, 116, 662, 420);

  ctx.textAlign = "right";
  ctx.font = `700 38px ${fontFamily}`;
  ctx.fillStyle = COLORS.ink;
  ctx.fillText(
    `${data.rank.totalXp.toLocaleString("en-US")} XP`,
    964,
    626,
  );
  ctx.font = `400 24px ${fontFamily}`;
  ctx.fillStyle = COLORS.muted;
  const nextLine = data.rank.next
    ? `${data.rank.xpToNext.toLocaleString("en-US")} XP to ${data.rank.next.name}`
    : "Top rank reached";
  ctx.fillText(nextLine, 964, 666, 520);
  ctx.textAlign = "left";

  // Radar
  ctx.font = `600 24px ${fontFamily}`;
  ctx.fillStyle = COLORS.muted;
  ctx.fillText("ATHLETE PROFILE", 80, 770);
  drawRadar(ctx, data.radar, 540, 985, 158, fontFamily);

  // Footer
  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(80, 1248);
  ctx.lineTo(1000, 1248);
  ctx.stroke();
  ctx.font = `500 24px ${fontFamily}`;
  ctx.fillStyle = COLORS.faint;
  ctx.textAlign = "center";
  ctx.fillText(
    "Calculated on this device · mytempo.me/progress",
    CARD_WIDTH / 2,
    1300,
  );
  ctx.textAlign = "left";

  return canvas;
}

export function ShareCardDialog({
  data,
  onClose,
}: {
  data: ShareCardData;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // The dialog mounts only after a click in the browser, so the card is drawn
  // once on mount. The week selector sits behind the modal and cannot change
  // while it is open.
  const [canvas] = useState<HTMLCanvasElement>(() => renderShareCard(data));
  const [previewUrl] = useState<string>(() => canvas.toDataURL("image/png"));
  const [status, setStatus] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      if (dialog.open) dialog.close();
      document.documentElement.style.overflow = previousOverflow;
    };
  }, []);

  function handleDownload() {
    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = "mytempo-progress-card.png";
    link.click();
    setStatus("Image downloaded.");
  }

  async function handleCopy() {
    try {
      if (
        typeof ClipboardItem === "undefined" ||
        typeof navigator.clipboard?.write !== "function"
      ) {
        throw new Error("Clipboard images are not supported.");
      }
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/png"),
      );
      if (!blob) throw new Error("Could not create the image.");
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": blob }),
      ]);
      setCopied(true);
      setStatus("Image copied to clipboard.");
    } catch {
      setStatus("Copy is not available in this browser. Use Download PNG.");
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="sheet-dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="pointer-events-none flex h-full w-full items-end justify-center sm:items-center sm:p-6">
        <div className="sheet-panel pointer-events-auto flex max-h-[92dvh] w-full max-w-[440px] flex-col overflow-hidden rounded-xl border border-outline bg-surface text-on-surface shadow-panel">
          <div className="flex items-start justify-between gap-4 border-b border-outline px-5 pb-4 pt-5">
            <div className="min-w-0">
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted">
                Share Card
              </p>
              <h2
                id={titleId}
                className="display-title mt-0.5 text-[1.35rem] text-on-surface"
              >
                Your Progress card
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close share card"
              className="grid size-10 shrink-0 place-items-center rounded-xl border border-outline-strong bg-surface text-muted transition-colors hover:bg-surface-muted hover:text-on-surface"
            >
              <X aria-hidden="true" className="size-5" />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            {previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- generated locally as a data URL, not an optimized remote image.
              <img
                src={previewUrl}
                alt={`Progress share card for ${data.weekLabel}: rank ${data.rank.current.name}, ${
                  data.complianceScore === null
                    ? "no weekly score"
                    : `${data.complianceScore}% weekly compliance`
                }`}
                className="mx-auto block h-auto max-h-[48dvh] w-auto max-w-[320px] rounded-xl border border-outline"
              />
            ) : (
              <Skeleton className="mx-auto aspect-[4/5] w-full max-w-[280px]" rounded="xl" />
            )}
            <p className="mt-3 text-center text-xs leading-relaxed text-muted">
              The image is drawn on this device. Nothing is uploaded or shared
              unless you save or copy it.
            </p>
          </div>

          <div className="border-t border-outline px-5 py-4">
            {status ? (
              <p
                role="status"
                className="mb-3 flex items-center justify-center gap-1.5 text-center text-xs text-muted"
              >
                {copied ? (
                  <Check
                    aria-hidden="true"
                    className="size-3.5 text-secondary"
                    strokeWidth={2.2}
                  />
                ) : null}
                {status}
              </p>
            ) : null}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button size="sm" onClick={handleDownload}>
                <Download
                  aria-hidden="true"
                  className="size-3.5"
                  strokeWidth={1.9}
                />
                Download PNG
              </Button>
              <Button variant="outline" size="sm" onClick={() => void handleCopy()}>
                <Copy
                  aria-hidden="true"
                  className="size-3.5"
                  strokeWidth={1.9}
                />
                Copy image
              </Button>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}
