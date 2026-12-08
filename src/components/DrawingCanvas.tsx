"use client";

import { useCallback, useEffect, useRef } from "react";
import {
  getNormalizedPoint,
  renderStrokes,
  renderTraceImage,
  TRACE_IMAGE_OPACITY,
} from "@/lib/canvasRenderer";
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
  traceImage?: HTMLImageElement | null;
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
  traceImage = null,
  compact = false,
}: DrawingCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const traceCanvasRef = useRef<HTMLCanvasElement | null>(null);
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
  const activeTraceImage =
    phase === "finished" || isPlaybackActive ? null : traceImage;

  const drawTraceLayer = useCallback(() => {
    const traceCanvas = traceCanvasRef.current;
    if (!traceCanvas) return;
    const ctx = traceCanvas.getContext("2d");
    if (!ctx) return;

    const { width, height } = canvasSizeRef.current;
    if (width <= 0 || height <= 0) return;

    renderTraceImage(
      ctx,
      activeTraceImage,
      width,
      height,
      TRACE_IMAGE_OPACITY,
    );
  }, [activeTraceImage]);

  const drawTraceLayerRef = useRef(drawTraceLayer);
  useEffect(() => {
    drawTraceLayerRef.current = drawTraceLayer;
  }, [drawTraceLayer]);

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
    const traceCanvas = traceCanvasRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const syncCanvasSize = () => {
      const rect = container.getBoundingClientRect();
      const width = rect.width > 0 ? rect.width : 1;
      const height = rect.height > 0 ? rect.height : 1;
      const dpr = window.devicePixelRatio || 1;
      const pixelWidth = Math.max(1, Math.round(width * dpr));
      const pixelHeight = Math.max(1, Math.round(height * dpr));
      const scaleX = pixelWidth / width;
      const scaleY = pixelHeight / height;

      canvasSizeRef.current = { width, height };

      if (traceCanvas) {
        traceCanvas.width = pixelWidth;
        traceCanvas.height = pixelHeight;
        const traceCtx = traceCanvas.getContext("2d");
        if (traceCtx) {
          traceCtx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
        }
      }

      canvas.width = pixelWidth;
      canvas.height = pixelHeight;

      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
      }
      drawTraceLayerRef.current();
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

  // 下絵画像やフェーズ切替時のみ背面レイヤーを再描画する（pointermove ごとの再描画を避ける）
  useEffect(() => {
    drawTraceLayer();
  }, [drawTraceLayer]);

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
      className={`relative mx-auto aspect-[4/3] w-full overflow-hidden rounded-xl bg-[#F5EFE5]/45 ${
        compact
          ? "max-w-[min(100%,calc(min(40dvh,330px)*4/3))]"
          : "max-w-[min(100%,calc(min(48dvh,400px)*4/3))]"
      }`}
    >
      {/* 四隅の控えめな描画範囲ガイド */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 h-3 w-3 border-l border-t border-[#CFC1AE]/80"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-0 top-0 h-3 w-3 border-r border-t border-[#CFC1AE]/80"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 h-3 w-3 border-b border-l border-[#CFC1AE]/80"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-0 h-3 w-3 border-b border-r border-[#CFC1AE]/80"
      />

      {/* 背面: トレース用下絵レイヤー（ローカル表示専用） */}
      <canvas
        ref={traceCanvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 block h-full w-full select-none"
      />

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
        className={`absolute inset-0 block h-full w-full touch-none select-none mix-blend-multiply ${
          canDraw ? "cursor-crosshair" : "cursor-default"
        }`}
      />

      {/* 白紙待機中の薄いプレースホルダー（0本かつ下絵未設定時のみ表示） */}
      {phase === "waiting" &&
        strokes.length === 0 &&
        activeStroke === null &&
        !activeTraceImage && (
          <div className="pointer-events-none absolute inset-0 flex select-none flex-col items-center justify-center gap-1 p-4 text-center">
            <p className="text-base font-bold tracking-wide text-[#9A8C7D]/60 sm:text-lg">
              いま何してる？
            </p>
            <p className="text-[11px] font-medium text-[#A89A8B]/75 sm:text-xs">
              今の気分を描こう・描き始めると20秒スタート
            </p>
          </div>
        )}

      {/* 終了後の控えめなロック表示 */}
      {phase === "finished" && !isPlaybackActive && (
        <div className="pointer-events-none absolute right-2.5 top-2.5 flex items-center justify-end">
          <span className="rounded-full bg-[#FAECE6]/90 px-2.5 py-0.5 text-[11px] font-bold text-[#B85B3C]">
            描画ロック中
          </span>
        </div>
      )}

      {/* 1本も描かれずに終了した場合の案内 */}
      {phase === "finished" && strokes.length === 0 && !isPlaybackActive && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6 text-center">
          <p className="rounded-xl bg-[#EFE7DA]/85 px-3.5 py-2 text-xs font-medium text-[#7A6D60] sm:text-sm">
            線はまだ描かれませんでした。「もう1回描く」からやり直せます。
          </p>
        </div>
      )}

      {/* 再生中・一時停止中のプログレスバー */}
      {phase === "finished" && isPlaybackActive && (
        <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-center gap-2 rounded-full bg-[#EDF3F8]/95 px-3 py-1 sm:inset-x-4">
          <span className="text-[11px] font-bold text-[#4C6D8A]">
            {playbackStatus === "paused" ? "一時停止" : "再生中"}
          </span>
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#D8E5F0]">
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
