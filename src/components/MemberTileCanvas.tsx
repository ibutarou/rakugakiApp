"use client";

import { useCallback, useEffect, useRef } from "react";
import { renderStrokes } from "@/lib/canvasRenderer";
import type { Stroke } from "@/types/drawing";

interface MemberTileCanvasProps {
  memberName: string;
  strokes: Stroke[];
  /** 指定時はその経過ミリ秒までを描画（描画中の進行や軌跡再生用） */
  displayTimeMs?: number;
  /** リザルト表示で描画ロック中バッジを出したい場合 */
  isLocked?: boolean;
  /** 1本も描かれなかった場合のメッセージ */
  emptyMessage?: string;
}

/**
 * メンバーの絵を割合座標（0.0〜1.0）と sizeRatio で表示・軌跡再生する専用キャンバス。
 */
export function MemberTileCanvas({
  memberName,
  strokes,
  displayTimeMs,
  isLocked = false,
  emptyMessage,
}: MemberTileCanvasProps) {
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

    renderStrokes(ctx, strokes, width, height, displayTimeMs);
  }, [displayTimeMs, strokes]);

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
      className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[#EAE1D3] bg-[#FFFDF9]"
    >
      <canvas
        ref={canvasRef}
        aria-label={`${memberName}の落書き`}
        className="absolute inset-0 block h-full w-full"
      />

      {isLocked && displayTimeMs === undefined && (
        <div className="pointer-events-none absolute right-2 top-2">
          <span className="rounded-full border border-[#F0C8B8] bg-[#FFFDF9]/95 px-2.5 py-0.5 text-[10px] font-bold text-[#B85B3C] shadow-xs">
            描画ロック中
          </span>
        </div>
      )}

      {emptyMessage && strokes.length === 0 && displayTimeMs === undefined && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-3 text-center">
          <p className="rounded-xl border border-[#E6DDD0] bg-[#FAF6F0]/90 px-3 py-1.5 text-[11px] font-medium text-[#7A6D60] sm:text-xs">
            {emptyMessage}
          </p>
        </div>
      )}
    </div>
  );
}
