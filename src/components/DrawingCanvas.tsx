"use client";

import { useCallback, useEffect, useRef } from "react";
import { getNormalizedPoint, renderStrokes } from "@/lib/canvasRenderer";
import type {
  PlaybackStatus,
  SessionPhase,
  Stroke,
  StrokePoint,
} from "@/types/drawing";

interface DrawingCanvasProps {
  phase: SessionPhase;
  strokes: Stroke[];
  activeStroke: Stroke | null;
  selectedColor: string;
  selectedSizeRatio: number;
  playbackStatus: PlaybackStatus;
  playbackTimeMs: number | null;
  playbackProgress: number;
  getElapsedMs: () => number;
  onBeginStroke: (color: string, sizeRatio: number, point: StrokePoint) => void;
  onAppendPoint: (point: StrokePoint) => void;
  onEndStroke: () => void;
  compact?: boolean;
}

export function DrawingCanvas({
  phase,
  strokes,
  activeStroke,
  selectedColor,
  selectedSizeRatio,
  playbackStatus,
  playbackTimeMs,
  playbackProgress,
  getElapsedMs,
  onBeginStroke,
  onAppendPoint,
  onEndStroke,
  compact = false,
}: DrawingCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasSizeRef = useRef<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const activePointerIdRef = useRef<number | null>(null);
  const usingPointerEventsRef = useRef(false);
  const lastPointerDownAtRef = useRef(0);

  const isPlaybackActive =
    playbackStatus === "playing" || playbackStatus === "paused";
  const canDraw =
    (phase === "waiting" || phase === "drawing") && !isPlaybackActive;

  const drawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { width, height } = canvasSizeRef.current;
    if (width <= 0 || height <= 0) return;

    const strokesToDraw =
      playbackTimeMs !== null
        ? strokes
        : activeStroke
          ? [...strokes, activeStroke]
          : strokes;

    renderStrokes(
      ctx,
      strokesToDraw,
      width,
      height,
      playbackTimeMs ?? undefined,
    );
  }, [activeStroke, playbackTimeMs, strokes]);

  const drawCanvasRef = useRef(drawCanvas);
  useEffect(() => {
    drawCanvasRef.current = drawCanvas;
  }, [drawCanvas]);

  // キャンバスサイズ変更に追従し、devicePixelRatio と割合座標で再描画する
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const syncCanvasSize = () => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(1, Math.floor(rect.width));
      const height = Math.max(1, Math.floor(rect.height));
      const dpr = window.devicePixelRatio || 1;

      canvasSizeRef.current = { width, height };
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);

      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      drawCanvasRef.current();
    };

    syncCanvasSize();

    const observer = new ResizeObserver(() => {
      syncCanvasSize();
    });
    observer.observe(container);

    return () => {
      observer.disconnect();
    };
  }, []);

  // ストロークや再生時刻の変化に応じて再描画
  useEffect(() => {
    drawCanvas();
  }, [drawCanvas]);

  // 描画終了時に進行中のポインター追跡を解除
  useEffect(() => {
    if (phase === "finished") {
      activePointerIdRef.current = null;
    }
  }, [phase]);

  // キャンバス外でマウス／ポインターを離した場合もストロークを確定する
  useEffect(() => {
    if (phase !== "waiting" && phase !== "drawing") return;

    const handleWindowRelease = () => {
      if (activePointerIdRef.current === null) return;
      activePointerIdRef.current = null;
      onEndStroke();
    };

    window.addEventListener("pointerup", handleWindowRelease);
    window.addEventListener("mouseup", handleWindowRelease);
    return () => {
      window.removeEventListener("pointerup", handleWindowRelease);
      window.removeEventListener("mouseup", handleWindowRelease);
    };
  }, [onEndStroke, phase]);

  const beginStrokeAt = (
    clientX: number,
    clientY: number,
    target: HTMLCanvasElement,
  ) => {
    const rect = target.getBoundingClientRect();
    const point = getNormalizedPoint(clientX, clientY, rect, getElapsedMs());
    onBeginStroke(selectedColor, selectedSizeRatio, point);
  };

  const appendPointAt = (
    clientX: number,
    clientY: number,
    target: HTMLCanvasElement,
  ) => {
    const rect = target.getBoundingClientRect();
    const point = getNormalizedPoint(clientX, clientY, rect, getElapsedMs());
    onAppendPoint(point);
  };

  const endActiveStroke = (target?: HTMLCanvasElement, pointerId?: number) => {
    if (activePointerIdRef.current === null) return;
    const prevId = activePointerIdRef.current;
    activePointerIdRef.current = null;

    const releaseId = pointerId ?? prevId;
    if (target && releaseId >= 0) {
      try {
        if (target.hasPointerCapture(releaseId)) {
          target.releasePointerCapture(releaseId);
        }
      } catch {
        // ポインターキャプチャ未対応・既に解除済みの環境は無視する
      }
    }
    onEndStroke();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canDraw) return;
    if (e.pointerType === "mouse" && e.button !== 0 && e.buttons !== 1) return;

    e.preventDefault();
    usingPointerEventsRef.current = true;
    lastPointerDownAtRef.current = performance.now();
    activePointerIdRef.current = e.pointerId;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // マウス／環境によって pointer capture が失敗しても描画は継続する
    }

    beginStrokeAt(e.clientX, e.clientY, e.currentTarget);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canDraw) return;
    if (activePointerIdRef.current !== e.pointerId) return;

    if (e.pointerType === "mouse" && e.buttons === 0) {
      endActiveStroke(e.currentTarget, e.pointerId);
      return;
    }

    e.preventDefault();
    appendPointAt(e.clientX, e.clientY, e.currentTarget);
  };

  const finishPointerStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    endActiveStroke(e.currentTarget, e.pointerId);
  };

  // Pointer Events が発火しない環境向けのマウスフォールバック
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!canDraw) return;
    if (
      usingPointerEventsRef.current &&
      performance.now() - lastPointerDownAtRef.current < 1000
    ) {
      return;
    }
    if (e.button !== 0 && e.buttons !== 1) return;

    e.preventDefault();
    activePointerIdRef.current = -1;
    beginStrokeAt(e.clientX, e.clientY, e.currentTarget);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!canDraw) return;
    if (activePointerIdRef.current !== -1) return;
    if ((e.buttons & 1) === 0) {
      endActiveStroke(e.currentTarget);
      return;
    }

    e.preventDefault();
    appendPointAt(e.clientX, e.clientY, e.currentTarget);
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== -1) return;
    endActiveStroke(e.currentTarget);
  };

  return (
    <div
      ref={containerRef}
      className={`relative w-full overflow-hidden rounded-2xl border-2 border-[#E3D9CA] bg-[#FFFDF9] shadow-[0_8px_22px_-10px_rgba(92,75,56,0.16)] ${
        compact
          ? "aspect-[4/3] min-h-[200px]"
          : "aspect-[4/3] min-h-[240px] max-h-[58dvh] rounded-3xl"
      }`}
    >
      <canvas
        ref={canvasRef}
        draggable={false}
        onDragStart={(e) => e.preventDefault()}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishPointerStroke}
        onPointerCancel={finishPointerStroke}
        onLostPointerCapture={finishPointerStroke}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        aria-label="お絵描きキャンバス"
        className={`absolute inset-0 block h-full w-full touch-none select-none ${
          canDraw ? "cursor-crosshair" : "cursor-default"
        }`}
      />

      {/* 白紙待機中の案内（描き始めると即座に20秒カウントダウン開始） */}
      {phase === "waiting" && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4 text-center">
          <p className="rounded-2xl border border-[#E6DDD0] bg-[#FAF6F0]/90 px-4 py-2 text-xs font-medium text-[#7A6D60] sm:text-sm">
            ここをなぞると20秒カウントダウンが始まります
          </p>
        </div>
      )}

      {/* 終了後の控えめなロック表示 */}
      {phase === "finished" && !isPlaybackActive && (
        <div className="pointer-events-none absolute right-3 top-3 flex items-center justify-end">
          <span className="rounded-full border border-[#F0C8B8] bg-[#FFFDF9]/95 px-3 py-1 text-[11px] font-bold text-[#B85B3C] shadow-xs">
            描画ロック中
          </span>
        </div>
      )}

      {/* 1本も描かれずに終了した場合の案内 */}
      {phase === "finished" && strokes.length === 0 && !isPlaybackActive && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6 text-center">
          <p className="rounded-2xl border border-[#E6DDD0] bg-[#FAF6F0]/90 px-4 py-2.5 text-xs font-medium text-[#7A6D60] sm:text-sm">
            線はまだ描かれませんでした。「もう1回描く」からやり直せます。
          </p>
        </div>
      )}

      {/* 再生中・一時停止中のプログレスバー */}
      {phase === "finished" && isPlaybackActive && (
        <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-center gap-2.5 rounded-full border border-[#D8E2EC] bg-[#FFFDF9]/95 px-3.5 py-1.5 shadow-sm sm:inset-x-4">
          <span className="text-[11px] font-bold text-[#4C6D8A]">
            {playbackStatus === "paused" ? "一時停止" : "再生中"}
          </span>
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#E6EEF4]">
            <div
              className="h-full rounded-full bg-[#6A8EAE] transition-[width] duration-75"
              style={{ width: `${Math.round(playbackProgress * 100)}%` }}
            />
          </div>
          <span className="w-8 text-right text-[11px] font-bold tabular-nums text-[#4C6D8A]">
            {Math.round(playbackProgress * 100)}%
          </span>
        </div>
      )}
    </div>
  );
}
