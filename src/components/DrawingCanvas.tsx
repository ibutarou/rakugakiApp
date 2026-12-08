"use client";

import { useCallback, useEffect, useRef } from "react";
import {
  computePinchViewport,
  computeWheelPanViewport,
  computeWheelZoomScaleFactor,
  computeWheelZoomViewport,
  normalizeWheelDelta,
  useCanvasViewport,
  type Point2D,
} from "@/hooks/useCanvasViewport";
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

type GestureMode = "idle" | "draw" | "pinch";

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
  onCancelStroke?: () => void;
  traceImage?: HTMLImageElement | null;
  compact?: boolean;
}

function releasePointerCaptureSafe(
  target: HTMLCanvasElement | null | undefined,
  pointerId: number,
) {
  if (!target || pointerId < 0) return;
  try {
    if (target.hasPointerCapture(pointerId)) {
      target.releasePointerCapture(pointerId);
    }
  } catch {
    // ポインターキャプチャ未対応・既に解除済みの環境は無視する
  }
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
  onCancelStroke,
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
  const activePointersRef = useRef<Map<number, Point2D>>(new Map());
  const gestureModeRef = useRef<GestureMode>("idle");
  const pinchPointerIdsRef = useRef<[number, number] | null>(null);
  const usingPointerEventsRef = useRef(false);
  const lastPointerDownAtRef = useRef(0);
  const prevPhaseRef = useRef<SessionPhase>(phase);

  const {
    viewport,
    viewportRef,
    isZoomed,
    setViewport,
    resetViewport,
    adjustForResize,
  } = useCanvasViewport();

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
      viewport,
    );
  }, [activeTraceImage, viewport]);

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
      viewport,
    );
  }, [activeStroke, playbackTimeMs, strokes, viewport]);

  const drawCanvasRef = useRef(drawCanvas);
  useEffect(() => {
    drawCanvasRef.current = drawCanvas;
  }, [drawCanvas]);

  const adjustForResizeRef = useRef(adjustForResize);
  useEffect(() => {
    adjustForResizeRef.current = adjustForResize;
  }, [adjustForResize]);

  // キャンバスサイズ変更に追従し、devicePixelRatio と割合座標で再描画する
  useEffect(() => {
    const container = containerRef.current;
    const traceCanvas = traceCanvasRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const syncCanvasSize = () => {
      const prevSize = canvasSizeRef.current;
      const rect = container.getBoundingClientRect();
      const width = rect.width > 0 ? rect.width : 1;
      const height = rect.height > 0 ? rect.height : 1;
      const dpr = window.devicePixelRatio || 1;
      const pixelWidth = Math.max(1, Math.round(width * dpr));
      const pixelHeight = Math.max(1, Math.round(height * dpr));
      const scaleX = pixelWidth / width;
      const scaleY = pixelHeight / height;

      canvasSizeRef.current = { width, height };
      adjustForResizeRef.current(prevSize.width, prevSize.height, width, height);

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

  // 下絵画像やビューポート切替時のみ背面レイヤーを再描画する
  useEffect(() => {
    drawTraceLayer();
  }, [drawTraceLayer]);

  // ストロークや再生時刻・ビューポートの変化に応じて再描画
  useEffect(() => {
    drawCanvas();
  }, [drawCanvas]);

  // 描画終了・再生・リセット時は等倍ビューポートへ戻し、ポインター状態をクリアする
  useEffect(() => {
    const prevPhase = prevPhaseRef.current;
    prevPhaseRef.current = phase;

    if (
      phase === "finished" ||
      isPlaybackActive ||
      (prevPhase === "drawing" && phase === "waiting")
    ) {
      resetViewport();
    }
  }, [isPlaybackActive, phase, resetViewport]);

  useEffect(() => {
    if (!canDraw) {
      activePointerIdRef.current = null;
      activePointersRef.current.clear();
      pinchPointerIdsRef.current = null;
      gestureModeRef.current = "idle";
    }
  }, [canDraw]);

  // 2本指操作・トラックパッドピンチによるブラウザ全体のズーム／スクロール暴発を防ぐ
  useEffect(() => {
    const container = containerRef.current;
    if (!container || !canDraw) return;

    const handleNativeTouchStartOrMove = (event: TouchEvent) => {
      if (event.touches.length >= 2) {
        event.preventDefault();
      }
    };

    const handleGesture = (event: Event) => {
      event.preventDefault();
    };

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();

      const { width, height } = canvasSizeRef.current;
      const deltaX = normalizeWheelDelta(event.deltaX, event.deltaMode, width);
      const deltaY = normalizeWheelDelta(event.deltaY, event.deltaMode, height);

      if (event.ctrlKey) {
        const rect = container.getBoundingClientRect();
        const localX = event.clientX - rect.left;
        const localY = event.clientY - rect.top;
        const scaleFactor = computeWheelZoomScaleFactor(deltaY);

        const nextViewport = computeWheelZoomViewport(
          viewportRef.current,
          localX,
          localY,
          scaleFactor,
          width,
          height,
        );
        setViewport(nextViewport);
        return;
      }

      const nextViewport = computeWheelPanViewport(
        viewportRef.current,
        deltaX,
        deltaY,
        width,
        height,
      );
      setViewport(nextViewport);
    };

    container.addEventListener("touchstart", handleNativeTouchStartOrMove, {
      passive: false,
    });
    container.addEventListener("touchmove", handleNativeTouchStartOrMove, {
      passive: false,
    });
    container.addEventListener("gesturestart", handleGesture, {
      passive: false,
    });
    container.addEventListener("gesturechange", handleGesture, {
      passive: false,
    });
    container.addEventListener("wheel", handleWheel, { passive: false });

    return () => {
      container.removeEventListener("touchstart", handleNativeTouchStartOrMove);
      container.removeEventListener("touchmove", handleNativeTouchStartOrMove);
      container.removeEventListener("gesturestart", handleGesture);
      container.removeEventListener("gesturechange", handleGesture);
      container.removeEventListener("wheel", handleWheel);
    };
  }, [canDraw, setViewport, viewportRef]);

  const endActiveStroke = useCallback(
    (target?: HTMLCanvasElement, pointerId?: number) => {
      if (activePointerIdRef.current === null) return;
      const prevId = activePointerIdRef.current;
      activePointerIdRef.current = null;

      releasePointerCaptureSafe(target, pointerId ?? prevId);
      onEndStroke();
    },
    [onEndStroke],
  );

  // キャンバス外でポインターを離した場合もジェスチャー状態とストロークを整合させる
  useEffect(() => {
    if (!canDraw) return;

    const handleWindowPointerUp = (event: PointerEvent) => {
      const hasPointer = activePointersRef.current.has(event.pointerId);
      const isActiveDraw = activePointerIdRef.current === event.pointerId;
      if (!hasPointer && !isActiveDraw) return;

      activePointersRef.current.delete(event.pointerId);

      if (gestureModeRef.current === "pinch") {
        if (activePointersRef.current.size >= 2) {
          const ids = Array.from(activePointersRef.current.keys());
          pinchPointerIdsRef.current = [ids[0], ids[1]];
        } else {
          pinchPointerIdsRef.current = null;
          if (activePointersRef.current.size === 0) {
            gestureModeRef.current = "idle";
          }
        }
        return;
      }

      if (gestureModeRef.current === "draw" && isActiveDraw) {
        endActiveStroke(canvasRef.current ?? undefined, event.pointerId);
      }
      if (activePointersRef.current.size === 0) {
        gestureModeRef.current = "idle";
      }
    };

    const handleWindowPointerCancel = (event: PointerEvent) => {
      const hasPointer = activePointersRef.current.has(event.pointerId);
      const isActiveDraw = activePointerIdRef.current === event.pointerId;
      if (!hasPointer && !isActiveDraw) return;

      activePointersRef.current.delete(event.pointerId);

      if (gestureModeRef.current === "draw" && isActiveDraw) {
        activePointerIdRef.current = null;
        onCancelStroke?.();
      }

      if (gestureModeRef.current === "pinch" && activePointersRef.current.size >= 2) {
        const ids = Array.from(activePointersRef.current.keys());
        pinchPointerIdsRef.current = [ids[0], ids[1]];
      } else if (activePointersRef.current.size === 0) {
        pinchPointerIdsRef.current = null;
        gestureModeRef.current = "idle";
      }
    };

    const handleWindowMouseUp = () => {
      if (activePointerIdRef.current !== -1) return;
      endActiveStroke();
      gestureModeRef.current = "idle";
    };

    window.addEventListener("pointerup", handleWindowPointerUp);
    window.addEventListener("pointercancel", handleWindowPointerCancel);
    window.addEventListener("mouseup", handleWindowMouseUp);
    return () => {
      window.removeEventListener("pointerup", handleWindowPointerUp);
      window.removeEventListener("pointercancel", handleWindowPointerCancel);
      window.removeEventListener("mouseup", handleWindowMouseUp);
    };
  }, [canDraw, endActiveStroke, onCancelStroke]);

  const getLocalPoint = (clientX: number, clientY: number): Point2D => {
    const baseElement = containerRef.current ?? canvasRef.current;
    const rect = baseElement
      ? baseElement.getBoundingClientRect()
      : new DOMRect(0, 0, 1, 1);
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  };

  const getPointInCanvas = (clientX: number, clientY: number): StrokePoint => {
    const baseElement = containerRef.current ?? canvasRef.current;
    const rect = baseElement
      ? baseElement.getBoundingClientRect()
      : new DOMRect(0, 0, 1, 1);
    return getNormalizedPoint(
      clientX,
      clientY,
      rect,
      getElapsedMs(),
      viewportRef.current,
    );
  };

  const beginStrokeAt = (clientX: number, clientY: number) => {
    const point = getPointInCanvas(clientX, clientY);
    onBeginStroke(selectedColor, selectedSizeRatio, point);
  };

  const appendPointAt = (clientX: number, clientY: number) => {
    const point = getPointInCanvas(clientX, clientY);
    onAppendPoint(point);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canDraw) return;
    if (e.pointerType === "mouse" && e.button !== 0 && e.buttons !== 1) return;

    e.preventDefault();
    usingPointerEventsRef.current = true;
    lastPointerDownAtRef.current = performance.now();

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // マウス／環境によって pointer capture が失敗しても操作は継続する
    }

    activePointersRef.current.set(
      e.pointerId,
      getLocalPoint(e.clientX, e.clientY),
    );

    if (activePointersRef.current.size >= 2) {
      // 1本指の描画中に2本目が触れた場合は進行中ストロークを破棄し、ピンチ・パンへ切り替える
      if (
        gestureModeRef.current === "draw" &&
        activePointerIdRef.current !== null
      ) {
        activePointerIdRef.current = null;
        onCancelStroke?.();
      }
      gestureModeRef.current = "pinch";
      const ids = Array.from(activePointersRef.current.keys());
      pinchPointerIdsRef.current = [ids[0], ids[1]];
      return;
    }

    if (gestureModeRef.current === "idle") {
      gestureModeRef.current = "draw";
      activePointerIdRef.current = e.pointerId;
      beginStrokeAt(e.clientX, e.clientY);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canDraw) return;
    if (!activePointersRef.current.has(e.pointerId)) return;

    const currPoint: Point2D = getLocalPoint(e.clientX, e.clientY);

    if (gestureModeRef.current === "pinch") {
      e.preventDefault();
      const pinchIds = pinchPointerIdsRef.current;
      if (
        pinchIds &&
        (e.pointerId === pinchIds[0] || e.pointerId === pinchIds[1])
      ) {
        const [id1, id2] = pinchIds;
        const prevP1 = activePointersRef.current.get(id1);
        const prevP2 = activePointersRef.current.get(id2);
        activePointersRef.current.set(e.pointerId, currPoint);
        const currP1 = activePointersRef.current.get(id1);
        const currP2 = activePointersRef.current.get(id2);

        if (prevP1 && prevP2 && currP1 && currP2) {
          const { width, height } = canvasSizeRef.current;
          const nextViewport = computePinchViewport(
            viewportRef.current,
            prevP1,
            prevP2,
            currP1,
            currP2,
            width,
            height,
          );
          setViewport(nextViewport);
        }
      } else {
        activePointersRef.current.set(e.pointerId, currPoint);
      }
      return;
    }

    activePointersRef.current.set(e.pointerId, currPoint);
    if (
      gestureModeRef.current !== "draw" ||
      activePointerIdRef.current !== e.pointerId
    ) {
      return;
    }

    if (e.pointerType === "mouse" && e.buttons === 0) {
      activePointersRef.current.delete(e.pointerId);
      endActiveStroke(e.currentTarget, e.pointerId);
      if (activePointersRef.current.size === 0) {
        gestureModeRef.current = "idle";
      }
      return;
    }

    e.preventDefault();
    appendPointAt(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);
    releasePointerCaptureSafe(e.currentTarget, e.pointerId);

    if (gestureModeRef.current === "pinch") {
      if (activePointersRef.current.size >= 2) {
        const ids = Array.from(activePointersRef.current.keys());
        pinchPointerIdsRef.current = [ids[0], ids[1]];
      } else {
        pinchPointerIdsRef.current = null;
        if (activePointersRef.current.size === 0) {
          gestureModeRef.current = "idle";
        }
      }
      return;
    }

    if (
      gestureModeRef.current === "draw" &&
      activePointerIdRef.current === e.pointerId
    ) {
      endActiveStroke(e.currentTarget, e.pointerId);
    }
    if (activePointersRef.current.size === 0) {
      gestureModeRef.current = "idle";
    }
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);
    releasePointerCaptureSafe(e.currentTarget, e.pointerId);

    if (
      gestureModeRef.current === "draw" &&
      activePointerIdRef.current === e.pointerId
    ) {
      activePointerIdRef.current = null;
      onCancelStroke?.();
    }

    if (
      gestureModeRef.current === "pinch" &&
      activePointersRef.current.size >= 2
    ) {
      const ids = Array.from(activePointersRef.current.keys());
      pinchPointerIdsRef.current = [ids[0], ids[1]];
    } else if (activePointersRef.current.size === 0) {
      pinchPointerIdsRef.current = null;
      gestureModeRef.current = "idle";
    } else {
      pinchPointerIdsRef.current = null;
    }
  };

  const handleLostPointerCapture = (
    e: React.PointerEvent<HTMLCanvasElement>,
  ) => {
    activePointersRef.current.delete(e.pointerId);

    if (
      gestureModeRef.current === "draw" &&
      activePointerIdRef.current === e.pointerId
    ) {
      endActiveStroke(e.currentTarget, e.pointerId);
    }

    if (activePointersRef.current.size === 0) {
      pinchPointerIdsRef.current = null;
      gestureModeRef.current = "idle";
    }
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
    gestureModeRef.current = "draw";
    activePointerIdRef.current = -1;
    beginStrokeAt(e.clientX, e.clientY);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!canDraw) return;
    if (activePointerIdRef.current !== -1) return;
    if ((e.buttons & 1) === 0) {
      endActiveStroke(e.currentTarget);
      gestureModeRef.current = "idle";
      return;
    }

    e.preventDefault();
    appendPointAt(e.clientX, e.clientY);
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== -1) return;
    endActiveStroke(e.currentTarget);
    gestureModeRef.current = "idle";
  };

  return (
    <div
      ref={containerRef}
      data-canvas-viewport="true"
      className={`relative mx-auto aspect-[4/3] w-full touch-none overscroll-none overflow-hidden rounded-xl bg-[#F5EFE5]/45 ${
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
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onLostPointerCapture={handleLostPointerCapture}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        aria-label="お絵描きキャンバス"
        className={`absolute inset-0 block h-full w-full touch-none select-none mix-blend-multiply ${
          canDraw ? "cursor-crosshair" : "cursor-default"
        }`}
      />

      {/* 拡大中の倍率表示とワンタップ等倍リセットボタン */}
      {canDraw && isZoomed && (
        <div
          className="absolute right-2.5 top-2.5 z-10 flex items-center gap-1"
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
        >
          <span
            aria-live="polite"
            className="pointer-events-none rounded-full bg-[#3D352E]/80 px-2 py-1 text-[11px] font-bold tabular-nums text-[#FAF6F0]"
          >
            {viewport.scale.toFixed(1)}x
          </span>
          <button
            type="button"
            onClick={resetViewport}
            aria-label="拡大率を等倍（1.0x）に戻す"
            className="inline-flex items-center gap-1 rounded-full bg-[#FAF6F0]/95 px-2.5 py-1 text-[11px] font-bold text-[#3D352E] shadow-sm ring-1 ring-[#D5C9B8] transition hover:bg-[#EFE7DA] active:scale-95"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-3 w-3 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
              <path d="M3 3v5h5" />
            </svg>
            <span>等倍</span>
          </button>
        </div>
      )}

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
