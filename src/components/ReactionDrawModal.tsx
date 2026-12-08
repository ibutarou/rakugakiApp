"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ReactionStrokeThumbnail } from "@/components/ReactionStrokeThumbnail";
import { ReactionSymbolIcon } from "@/components/ReactionSymbolIcon";
import { BRUSH_COLORS } from "@/constants/drawing";
import {
  FREE_REACTION_META,
  REACTION_BRUSH_SIZES,
  REACTION_DEFAULT_SIZE_RATIO,
  REACTION_MAX_STROKES,
  getReactionPresetMeta,
} from "@/constants/reactions";
import { getNormalizedPoint, renderStrokes } from "@/lib/canvasRenderer";
import type { Stroke } from "@/types/drawing";
import type { ReactionPresetId } from "@/types/reaction";

export type ReactionDrawModalMode =
  | {
      kind: "preset";
      presetId: ReactionPresetId;
      isRedraw: boolean;
      existingStrokes?: Stroke[];
    }
  | { kind: "free" };

interface ReactionDrawModalProps {
  mode: ReactionDrawModalMode | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onSavePresetOnly?: (presetId: ReactionPresetId, strokes: Stroke[]) => void;
  onSubmitPreset: (
    presetId: ReactionPresetId,
    strokes: Stroke[],
  ) => Promise<boolean>;
  onSubmitFree: (strokes: Stroke[]) => Promise<boolean>;
}

const SIZE_DOT_CLASS: Record<"thin" | "medium" | "thick", string> = {
  thin: "h-1.5 w-1.5",
  medium: "h-2.5 w-2.5",
  thick: "h-3.5 w-3.5",
};

function createStrokeId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `reaction-stroke-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

interface ReactionDrawDialogBodyProps {
  mode: ReactionDrawModalMode;
  isSubmitting: boolean;
  onClose: () => void;
  onSavePresetOnly?: (presetId: ReactionPresetId, strokes: Stroke[]) => void;
  onSubmitPreset: (
    presetId: ReactionPresetId,
    strokes: Stroke[],
  ) => Promise<boolean>;
  onSubmitFree: (strokes: Stroke[]) => Promise<boolean>;
}

function ReactionDrawDialogBody({
  mode,
  isSubmitting,
  onClose,
  onSavePresetOnly,
  onSubmitPreset,
  onSubmitFree,
}: ReactionDrawDialogBodyProps) {
  const isPreset = mode.kind === "preset";
  const presetMeta = isPreset ? getReactionPresetMeta(mode.presetId) : null;

  const [selectedColor, setSelectedColor] = useState<string>(() =>
    presetMeta ? presetMeta.defaultColor : FREE_REACTION_META.defaultColor,
  );
  const [selectedSizeRatio, setSelectedSizeRatio] = useState<number>(
    REACTION_DEFAULT_SIZE_RATIO,
  );
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [activeStroke, setActiveStroke] = useState<Stroke | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sizeRef = useRef<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const activePointerIdRef = useRef<number | null>(null);
  const activeStrokeRef = useRef<Stroke | null>(null);
  const startedAtRef = useRef<number | null>(null);

  const getElapsedMs = useCallback(() => {
    if (startedAtRef.current === null) {
      startedAtRef.current = performance.now();
      return 0;
    }
    return Math.max(0, performance.now() - startedAtRef.current);
  }, []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { width, height } = sizeRef.current;
    if (width <= 0 || height <= 0) return;

    const allStrokes = activeStroke ? [...strokes, activeStroke] : strokes;
    renderStrokes(ctx, allStrokes, width, height);
  }, [activeStroke, strokes]);

  const drawRef = useRef(draw);
  useEffect(() => {
    drawRef.current = draw;
  }, [draw]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(1, Math.floor(rect.width));
      const height = Math.max(1, Math.floor(rect.height));
      const dpr = window.devicePixelRatio || 1;

      sizeRef.current = { width, height };
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);

      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      drawRef.current();
    };

    syncSize();

    const observer = new ResizeObserver(() => {
      syncSize();
    });
    observer.observe(container);

    return () => {
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    draw();
  }, [draw]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isSubmitting, onClose]);

  const finishActiveStroke = useCallback(() => {
    const current = activeStrokeRef.current;
    activeStrokeRef.current = null;
    activePointerIdRef.current = null;
    setActiveStroke(null);

    if (current && current.points.length > 0) {
      setStrokes((prev) =>
        prev.length >= REACTION_MAX_STROKES ? prev : [...prev, current],
      );
    }
  }, []);

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (isSubmitting) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (activePointerIdRef.current !== null) return;
    if (strokes.length >= REACTION_MAX_STROKES) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    event.preventDefault();
    event.stopPropagation();

    activePointerIdRef.current = event.pointerId;
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // setPointerCapture 非対応環境ではそのまま続行する
    }

    const rect = canvas.getBoundingClientRect();
    const point = getNormalizedPoint(
      event.clientX,
      event.clientY,
      rect,
      getElapsedMs(),
    );

    const stroke: Stroke = {
      id: createStrokeId(),
      color: selectedColor,
      sizeRatio: selectedSizeRatio,
      points: [point],
    };

    activeStrokeRef.current = stroke;
    setActiveStroke(stroke);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== event.pointerId) return;
    const current = activeStrokeRef.current;
    const canvas = canvasRef.current;
    if (!current || !canvas) return;

    event.preventDefault();
    event.stopPropagation();

    const rect = canvas.getBoundingClientRect();
    const point = getNormalizedPoint(
      event.clientX,
      event.clientY,
      rect,
      getElapsedMs(),
    );

    const last = current.points[current.points.length - 1];
    if (last && Math.hypot(point.x - last.x, point.y - last.y) < 0.002) {
      return;
    }

    const updated: Stroke = {
      ...current,
      points: [...current.points, point],
    };
    activeStrokeRef.current = updated;
    setActiveStroke(updated);
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== event.pointerId) return;
    event.stopPropagation();
    try {
      canvasRef.current?.releasePointerCapture(event.pointerId);
    } catch {
      // 無視
    }
    finishActiveStroke();
  };

  const handlePointerCancel = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== event.pointerId) return;
    event.stopPropagation();
    activeStrokeRef.current = null;
    activePointerIdRef.current = null;
    setActiveStroke(null);
  };

  const handleUndo = () => {
    if (isSubmitting || strokes.length === 0) return;
    setStrokes((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    if (isSubmitting) return;
    activeStrokeRef.current = null;
    activePointerIdRef.current = null;
    setActiveStroke(null);
    setStrokes([]);
  };

  const handleSubmit = async () => {
    if (strokes.length === 0 || isSubmitting) return;
    const ok =
      mode.kind === "preset"
        ? await onSubmitPreset(mode.presetId, strokes)
        : await onSubmitFree(strokes);
    if (ok) {
      onClose();
    }
  };

  const handleSaveOnly = () => {
    if (mode.kind !== "preset" || strokes.length === 0 || isSubmitting) return;
    onSavePresetOnly?.(mode.presetId, strokes);
    onClose();
  };

  const isCustomColorSelected = !BRUSH_COLORS.some(
    (color) => color.hex.toLowerCase() === selectedColor.toLowerCase(),
  );

  const colorPickerControls = (
    <div
      role="group"
      aria-label="ペンの色"
      className="flex flex-wrap items-center gap-1.5"
    >
      {BRUSH_COLORS.map((color) => {
        const selected =
          selectedColor.toLowerCase() === color.hex.toLowerCase();
        return (
          <button
            key={color.id}
            type="button"
            onClick={() => setSelectedColor(color.hex)}
            aria-label={color.label}
            aria-pressed={selected}
            className={`h-6 w-6 rounded-full transition ${
              selected
                ? "scale-110 ring-2 ring-[#3D352E] ring-offset-2 ring-offset-[#FFFDF9]"
                : "ring-1 ring-[#D9CEBF] hover:scale-105"
            }`}
            style={{ backgroundColor: color.hex }}
          />
        );
      })}

      <label
        title="好きな色を選ぶ"
        className={`relative flex h-6 w-6 cursor-pointer items-center justify-center rounded-full transition ${
          isCustomColorSelected
            ? "scale-110 ring-2 ring-[#3D352E] ring-offset-2 ring-offset-[#FFFDF9]"
            : "ring-1 ring-[#D9CEBF] hover:scale-105"
        }`}
        style={{
          background: isCustomColorSelected
            ? selectedColor
            : "conic-gradient(from 0deg, #D97757, #D9A441, #6B8E6E, #6A8EAE, #9B7E9E, #D97757)",
        }}
      >
        <input
          type="color"
          value={selectedColor}
          onChange={(e) => setSelectedColor(e.target.value)}
          aria-label="好きな色を自由に選ぶ"
          className="sr-only"
        />
        <span
          aria-hidden="true"
          className="flex h-3 w-3 items-center justify-center rounded-full bg-[#FFFDF9]/90 text-[9px] font-bold leading-none text-[#3D352E]"
        >
          +
        </span>
      </label>
    </div>
  );

  const canSubmit = strokes.length > 0 && !isSubmitting;
  const headingText =
    mode.kind === "preset"
      ? mode.isRedraw
        ? "スタンプを描き直す"
        : "スタンプを描く"
      : "手書きリアクション";
  const accessibleTitle =
    mode.kind === "preset"
      ? mode.isRedraw
        ? `${presetMeta?.label ?? ""}スタンプを描き直す`
        : `${presetMeta?.label ?? ""}スタンプを描く`
      : "自由描きリアクション";
  const hintText = presetMeta ? presetMeta.hint : FREE_REACTION_META.hint;
  const symbolKind = mode.kind === "preset" ? mode.presetId : "free";
  const symbolColor = presetMeta
    ? presetMeta.defaultColor
    : FREE_REACTION_META.defaultColor;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#3D352E]/35 p-4 backdrop-blur-[1px]"
      onTouchStart={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="reaction-draw-modal-title"
        className="w-full max-w-sm rounded-2xl border border-[#E6DDD0] bg-[#FFFDF9] p-4 text-[#3D352E] shadow-lg sm:p-5"
      >
        {/* ヘッダー */}
        <div className="flex items-start justify-between gap-2 pb-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#FAF6F0] ring-1 ring-[#E6DDD0]"
                style={{ color: symbolColor }}
              >
                <ReactionSymbolIcon kind={symbolKind} className="h-4 w-4" />
              </span>
              <h2
                id="reaction-draw-modal-title"
                className="text-sm font-bold sm:text-base"
              >
                {headingText}
              </h2>
              {mode.kind === "preset" &&
                mode.isRedraw &&
                mode.existingStrokes &&
                mode.existingStrokes.length > 0 && (
                  <span
                    className="inline-flex items-center gap-1 rounded-full bg-[#FAF6F0] px-2 py-0.5 text-[10px] font-bold text-[#7A6D60] ring-1 ring-[#E6DDD0]"
                    title="いまのスタンプ"
                  >
                    <ReactionStrokeThumbnail
                      strokes={mode.existingStrokes}
                      label="いまのスタンプ"
                      className="h-5 w-5"
                    />
                    <span>現在</span>
                  </span>
                )}
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[#7A6D60]">
              {hintText}
            </p>
          </div>

          <button
            type="button"
            onClick={() => !isSubmitting && onClose()}
            disabled={isSubmitting}
            aria-label="閉じる"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FAF6F0] text-[#6E6256] transition hover:bg-[#EFE7DA] disabled:opacity-50"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>

        {/* 正方形ミニ手書きキャンバス */}
        <div
          ref={containerRef}
          className="relative mx-auto aspect-square w-full max-w-[240px] overflow-hidden rounded-2xl border border-dashed border-[#D9CEBF] bg-[#FAF6F0] sm:max-w-[260px]"
        >
          <canvas
            ref={canvasRef}
            aria-label={accessibleTitle}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerCancel}
            className="block h-full w-full touch-none select-none cursor-crosshair"
          />

          {strokes.length === 0 && !activeStroke && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1.5 p-4 text-center">
              <span className="opacity-35" style={{ color: symbolColor }}>
                <ReactionSymbolIcon kind={symbolKind} className="h-10 w-10" />
              </span>
              <span className="text-[11px] font-medium text-[#9A8C7D]">
                指やペンでなぞって描けます
              </span>
            </div>
          )}
        </div>

        {/* プリセット・自由描き共通で色を自由に変更可能（プリセットのみ太さも調整可能） */}
        <div className="mt-3 space-y-2">
          <div
            className={`flex flex-wrap items-center gap-2 ${
              isPreset ? "justify-between" : "justify-center"
            }`}
          >
            {colorPickerControls}

            {isPreset && (
              <div
                role="group"
                aria-label="スタンプの太さ"
                className="flex items-center gap-1 rounded-full bg-[#EFE7DA]/85 p-0.5"
              >
                {REACTION_BRUSH_SIZES.map((size) => {
                  const selected = selectedSizeRatio === size.sizeRatio;
                  return (
                    <button
                      key={size.id}
                      type="button"
                      onClick={() => setSelectedSizeRatio(size.sizeRatio)}
                      aria-label={`太さ: ${size.label}`}
                      aria-pressed={selected}
                      className={`flex h-6 min-w-[1.85rem] items-center justify-center rounded-full px-1.5 transition ${
                        selected
                          ? "bg-[#FFFDF9] ring-1 ring-[#D5C9B8]"
                          : "hover:bg-[#E7DAC7]"
                      }`}
                    >
                      <span
                        className={`rounded-full ${SIZE_DOT_CLASS[size.id]}`}
                        style={{ backgroundColor: selectedColor }}
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleUndo}
              disabled={strokes.length === 0 || isSubmitting}
              className="rounded-full bg-[#EFE7DA]/85 px-3 py-1.5 text-xs font-bold text-[#4D433A] transition hover:bg-[#E7DAC7] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
            >
              1手戻る
            </button>
            <button
              type="button"
              onClick={handleClear}
              disabled={strokes.length === 0 || isSubmitting}
              className="rounded-full bg-[#F5E4DC]/90 px-3 py-1.5 text-xs font-bold text-[#A55237] transition hover:bg-[#EED5C9] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
            >
              消す
            </button>
          </div>
        </div>

        {/* フッターアクション */}
        <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-[#EFE7DA] pt-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-full bg-[#FAF6F0] px-3.5 py-2 text-xs font-bold text-[#6E6256] transition hover:bg-[#EFE7DA] disabled:opacity-50"
          >
            キャンセル
          </button>

          {mode.kind === "preset" && mode.isRedraw && onSavePresetOnly && (
            <button
              type="button"
              onClick={handleSaveOnly}
              disabled={!canSubmit}
              className="rounded-full bg-[#EFE7DA] px-3.5 py-2 text-xs font-bold text-[#4D433A] transition hover:bg-[#E7DAC7] active:scale-95 disabled:cursor-not-allowed disabled:opacity-45"
            >
              保存のみ
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={!canSubmit}
            className="rounded-full bg-[#D97757] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#C96747] active:scale-95 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {isSubmitting
              ? "送信中..."
              : mode.kind === "preset"
                ? "保存して送る"
                : "送る"}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * 6種プリセットの作成・描き直し、および自由描きリアクションを作成するモーダル。
 */
export function ReactionDrawModal({
  mode,
  isSubmitting = false,
  onClose,
  onSavePresetOnly,
  onSubmitPreset,
  onSubmitFree,
}: ReactionDrawModalProps) {
  if (!mode) return null;

  const modalKey =
    mode.kind === "preset"
      ? `preset-${mode.presetId}-${mode.isRedraw ? "redraw" : "new"}`
      : "free";

  return (
    <ReactionDrawDialogBody
      key={modalKey}
      mode={mode}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSavePresetOnly={onSavePresetOnly}
      onSubmitPreset={onSubmitPreset}
      onSubmitFree={onSubmitFree}
    />
  );
}
