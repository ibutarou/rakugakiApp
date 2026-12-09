"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { resolveCoverVisualStyle } from "@/components/BookCoverPreview";
import {
  COVER_MAX_STROKES,
  type BookCoverStyle,
} from "@/constants/bookCover";
import { BRUSH_COLORS, BRUSH_SIZES } from "@/constants/drawing";
import { getNormalizedPoint, renderStrokes } from "@/lib/canvasRenderer";
import type { BrushSize, Stroke } from "@/types/drawing";

export interface CoverDrawCanvasProps {
  strokes: Stroke[];
  coverColor?: string | null;
  coverStyle?: BookCoverStyle | null;
  disabled?: boolean;
  onChangeStrokes: (nextStrokes: Stroke[]) => void;
}

const WHITE_PEN_HEX = "#FFFDF8";

const SIZE_DOT_CLASS: Record<BrushSize["id"], string> = {
  thin: "h-1.5 w-1.5",
  medium: "h-2.5 w-2.5",
  thick: "h-3.5 w-3.5",
};

function createCoverStrokeId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `cover-stroke-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * 表紙設定モーダル内で 3:4 の本の表紙に直接手描きイラストを描けるキャンバスコンポーネント。
 * 割合座標 (0.0〜1.0) と sizeRatio でストロークを管理し、本棚カード上でも同一バランスで再現される。
 */
export function CoverDrawCanvas({
  strokes,
  coverColor,
  coverStyle,
  disabled = false,
  onChangeStrokes,
}: CoverDrawCanvasProps) {
  const visual = resolveCoverVisualStyle(coverColor);
  const resolvedStyle: BookCoverStyle = coverStyle ?? "plain";

  const [selectedColor, setSelectedColor] = useState<string>(() =>
    visual.isDark ? WHITE_PEN_HEX : BRUSH_COLORS[0].hex,
  );
  const [selectedSizeRatio, setSelectedSizeRatio] = useState<number>(
    BRUSH_SIZES[1].sizeRatio,
  );
  const [activeStroke, setActiveStroke] = useState<Stroke | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sizeRef = useRef<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const activePointerIdRef = useRef<number | null>(null);
  const activeStrokeRef = useRef<Stroke | null>(null);
  const strokesRef = useRef<Stroke[]>(strokes);
  const startedAtRef = useRef<number | null>(null);

  useEffect(() => {
    strokesRef.current = strokes;
  }, [strokes]);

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
      const width = rect.width > 0 ? rect.width : 1;
      const height = rect.height > 0 ? rect.height : 1;
      const dpr = window.devicePixelRatio || 1;
      const pixelWidth = Math.max(1, Math.round(width * dpr));
      const pixelHeight = Math.max(1, Math.round(height * dpr));

      sizeRef.current = { width, height };
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;

      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0);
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

  const finishActiveStroke = useCallback(() => {
    const current = activeStrokeRef.current;
    activeStrokeRef.current = null;
    activePointerIdRef.current = null;
    setActiveStroke(null);

    if (current && current.points.length > 0) {
      const prev = strokesRef.current;
      if (prev.length < COVER_MAX_STROKES) {
        onChangeStrokes([...prev, current]);
      }
    }
  }, [onChangeStrokes]);

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (activePointerIdRef.current !== null) return;
    if (strokesRef.current.length >= COVER_MAX_STROKES) return;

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
      id: createCoverStrokeId(),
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
    if (disabled || strokes.length === 0) return;
    onChangeStrokes(strokes.slice(0, -1));
  };

  const handleClear = () => {
    if (disabled) return;
    activeStrokeRef.current = null;
    activePointerIdRef.current = null;
    setActiveStroke(null);
    onChangeStrokes([]);
  };

  const paletteColors = [
    ...BRUSH_COLORS,
    { id: "paper-white", label: "しろ", hex: WHITE_PEN_HEX },
  ];
  const isCustomColorSelected = !paletteColors.some(
    (color) => color.hex.toLowerCase() === selectedColor.toLowerCase(),
  );

  return (
    <div className="space-y-3">
      {/* 3:4 本の表紙キャンバス */}
      <div className="rounded-2xl border border-[#EAE0D0] bg-[#F5EDE0]/70 py-3">
        <div
          ref={containerRef}
          style={{
            backgroundColor: visual.backgroundColor,
            backgroundImage: visual.backgroundImage,
            borderColor: visual.borderColor,
          }}
          className="relative mx-auto aspect-[3/4] w-full max-w-[208px] overflow-hidden rounded-r-[11px] rounded-l-[4px] border shadow-[2px_2px_0_#F6EFE4,3px_3px_0_rgba(182,166,146,0.55),5px_4px_0_#EFE6D7,6px_5px_0_rgba(176,158,136,0.4),0_8px_16px_-6px_rgba(61,53,46,0.2)] sm:max-w-[228px]"
        >
          {resolvedStyle === "linen" && (
            <span
              aria-hidden="true"
              style={{ backgroundImage: visual.linenOverlay }}
              className="pointer-events-none absolute inset-0"
            />
          )}

          {resolvedStyle === "frame" && (
            <span
              aria-hidden="true"
              style={{ borderColor: visual.frameBorderColor }}
              className="pointer-events-none absolute inset-y-2.5 right-2.5 left-5 rounded-[6px] border"
            />
          )}

          <canvas
            ref={canvasRef}
            aria-label="表紙の絵を描くキャンバス"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerCancel}
            className={`relative z-10 block h-full w-full touch-none select-none cursor-crosshair ${
              visual.isDark ? "" : "mix-blend-multiply"
            }`}
          />

          {/* 左側の綴じ目・右端の小口ライン */}
          <span
            aria-hidden="true"
            style={{ background: visual.spineBackground }}
            className="pointer-events-none absolute inset-y-0 left-0 z-20 w-3.5"
          />
          <span
            aria-hidden="true"
            style={{ backgroundColor: visual.creaseColor }}
            className="pointer-events-none absolute inset-y-0 left-3 z-20 w-[1px]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-[13px] z-20 w-[1px] bg-white/35"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-1.5 right-0 z-20 w-[2.5px] border-l border-[#DFD3C2]/75 bg-[#FAF6EE]/90"
          />

          {strokes.length === 0 && !activeStroke && (
            <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center p-4 pl-6 text-center">
              <span
                style={{ color: visual.titleColor }}
                className="text-xs font-bold opacity-55"
              >
                指やペンで表紙に描けます
              </span>
              <span
                style={{ color: visual.titleColor }}
                className="mt-1 text-[10px] opacity-40"
              >
                このまま本棚の本に表示されます
              </span>
            </div>
          )}
        </div>
      </div>

      {/* ペン色・太さ・取り消しツールバー */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="group"
            aria-label="ペンの色"
            className="flex flex-wrap items-center gap-1.5"
          >
            {paletteColors.map((color) => {
              const selected =
                selectedColor.toLowerCase() === color.hex.toLowerCase();
              return (
                <button
                  key={color.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => setSelectedColor(color.hex)}
                  aria-label={color.label}
                  aria-pressed={selected}
                  title={color.label}
                  style={{ backgroundColor: color.hex }}
                  className={`h-6 w-6 rounded-full transition disabled:opacity-50 ${
                    selected
                      ? "scale-110 ring-2 ring-[#3D352E] ring-offset-2 ring-offset-[#FFFDF9]"
                      : "ring-1 ring-[#D9CEBF] hover:scale-105"
                  }`}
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
                disabled={disabled}
                value={selectedColor}
                onChange={(e) => setSelectedColor(e.target.value)}
                aria-label="好きな色を自由に選ぶ"
                className="sr-only"
              />
              {!isCustomColorSelected && (
                <span
                  aria-hidden="true"
                  className="flex h-3 w-3 items-center justify-center rounded-full bg-[#FFFDF9]/90 text-[9px] font-bold leading-none text-[#3D352E]"
                >
                  +
                </span>
              )}
            </label>
          </div>

          <div
            role="group"
            aria-label="ペンの太さ"
            className="flex items-center gap-1 rounded-full bg-[#EFE7DA]/85 p-0.5"
          >
            {BRUSH_SIZES.map((size) => {
              const selected = selectedSizeRatio === size.sizeRatio;
              return (
                <button
                  key={size.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => setSelectedSizeRatio(size.sizeRatio)}
                  aria-label={`太さ: ${size.label}`}
                  aria-pressed={selected}
                  className={`flex h-6 min-w-[1.85rem] items-center justify-center rounded-full px-1.5 transition disabled:opacity-50 ${
                    selected
                      ? "bg-[#FFFDF9] ring-1 ring-[#D5C9B8]"
                      : "hover:bg-[#E7DAC7]"
                  }`}
                >
                  <span
                    className={`rounded-full ${SIZE_DOT_CLASS[size.id]}`}
                    style={{
                      backgroundColor:
                        selectedColor.toUpperCase() === WHITE_PEN_HEX
                          ? "#9A8C7D"
                          : selectedColor,
                    }}
                  />
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleUndo}
            disabled={disabled || strokes.length === 0}
            className="flex-1 rounded-full bg-[#EFE7DA]/85 px-3 py-1.5 text-xs font-bold text-[#4D433A] transition hover:bg-[#E7DAC7] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
          >
            1手戻る
          </button>
          <button
            type="button"
            onClick={handleClear}
            disabled={disabled || strokes.length === 0}
            className="flex-1 rounded-full bg-[#F5E4DC]/90 px-3 py-1.5 text-xs font-bold text-[#A55237] transition hover:bg-[#EED5C9] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
          >
            絵を消す
          </button>
          {strokes.length > 0 && (
            <span className="shrink-0 text-[11px] font-bold tabular-nums text-[#8A7B6D]">
              {strokes.length}画
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
