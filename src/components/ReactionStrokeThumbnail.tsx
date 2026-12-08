"use client";

import { useCallback, useEffect, useRef } from "react";
import { renderStrokes } from "@/lib/canvasRenderer";
import type { Stroke } from "@/types/drawing";

interface ReactionStrokeThumbnailProps {
  strokes: Stroke[];
  label: string;
  className?: string;
}

/**
 * 割合座標（0.0〜1.0）と sizeRatio で保存されたリアクションストロークを
 * perfect-freehand で正方形サムネイルに描画するコンポーネント。
 */
export function ReactionStrokeThumbnail({
  strokes,
  label,
  className = "h-7 w-7",
}: ReactionStrokeThumbnailProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sizeRef = useRef<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { width, height } = sizeRef.current;
    if (width <= 0 || height <= 0) return;

    renderStrokes(ctx, strokes, width, height);
  }, [strokes]);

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

  return (
    <div
      ref={containerRef}
      className={`relative shrink-0 overflow-hidden ${className}`}
    >
      <canvas
        ref={canvasRef}
        aria-label={label}
        className="block h-full w-full mix-blend-multiply"
      />
    </div>
  );
}
