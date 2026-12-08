"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import { renderPageParts } from "@/lib/canvasRenderer";
import { normalizePageParts } from "@/lib/pageParts";
import type { PageDrawingPart, Stroke } from "@/types/drawing";

interface MemberTileCanvasProps {
  memberName: string;
  strokes?: Stroke[];
  parts?: PageDrawingPart[];
  /** 指定時はその経過ミリ秒までを描画（描画中の進行や軌跡再生用） */
  displayTimeMs?: number;
  /** 1本も描かれなかった場合のメッセージ */
  emptyMessage?: string;
}

/**
 * メンバーの絵（単一または複数配置パーツ）を割合座標（0.0〜1.0）と sizeRatio で表示・軌跡再生する専用キャンバス。
 */
export function MemberTileCanvas({
  memberName,
  strokes = [],
  parts,
  displayTimeMs,
  emptyMessage,
}: MemberTileCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sizeRef = useRef<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  const normalizedParts = useMemo(
    () => normalizePageParts(parts, strokes),
    [parts, strokes],
  );

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { width, height } = sizeRef.current;
    if (width <= 0 || height <= 0) return;

    renderPageParts(ctx, normalizedParts, width, height, displayTimeMs);
  }, [displayTimeMs, normalizedParts]);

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
      className="relative mx-auto aspect-[4/3] w-full max-w-[min(100%,calc(min(54dvh,440px)*4/3))] overflow-hidden"
    >
      <canvas
        ref={canvasRef}
        aria-label={`${memberName}の落書き`}
        className="absolute inset-0 block h-full w-full mix-blend-multiply"
      />

      {emptyMessage &&
        normalizedParts.length === 0 &&
        displayTimeMs === undefined && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-3 text-center">
          <p className="rounded-xl bg-[#EFE7DA]/85 px-3 py-1.5 text-[11px] font-medium text-[#7A6D60] sm:text-xs">
            {emptyMessage}
          </p>
        </div>
      )}
    </div>
  );
}
