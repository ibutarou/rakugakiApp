"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { renderPageParts } from "@/lib/canvasRenderer";
import {
  applyTransformAroundAnchor,
  clampPartTransform,
  getPartLocalBounds,
  getPartOverlayGeometry,
  hitTestParts,
  normalizeRotation,
  snapRotation,
  type PartLocalBounds,
  type StagePoint,
} from "@/lib/pageParts";
import type {
  PageDrawingPart,
  PagePartTransform,
  PlaybackStatus,
} from "@/types/drawing";

type StageGestureState =
  | { mode: "idle" }
  | {
      mode: "drag";
      pointerId: number;
      partId: string;
      startPoint: StagePoint;
      initialTransform: PagePartTransform;
      localBounds: PartLocalBounds;
    }
  | {
      mode: "pinch";
      pointerIds: [number, number];
      partId: string;
      localBounds: PartLocalBounds;
      transform: PagePartTransform;
    }
  | {
      mode: "scale" | "rotate";
      pointerId: number;
      partId: string;
      inkCenter: StagePoint;
      startDistance: number;
      startAngle: number;
      initialTransform: PagePartTransform;
      localBounds: PartLocalBounds;
    };

interface PageComposeStageProps {
  parts: PageDrawingPart[];
  selectedPartId: string | null;
  playbackStatus: PlaybackStatus;
  playbackTimeMs: number | null;
  playbackProgress: number;
  disabled?: boolean;
  compact?: boolean;
  onSelectPart: (partId: string | null, bringToFront?: boolean) => void;
  onUpdatePartTransform: (
    partId: string,
    nextTransform: PagePartTransform,
  ) => void;
  onDeletePart: (partId: string) => void;
}

function releasePointerCaptureSafe(
  target: Element | null | undefined,
  pointerId: number,
) {
  if (!target || pointerId < 0) return;
  try {
    if (target.hasPointerCapture(pointerId)) {
      target.releasePointerCapture(pointerId);
    }
  } catch {
    // 既に解除済み・未対応環境は無視する
  }
}

/**
 * 最大5枚の20秒パーツをページ台紙上で自由に移動・拡大縮小・回転・削除できるステージUI。
 */
export function PageComposeStage({
  parts,
  selectedPartId,
  playbackStatus,
  playbackTimeMs,
  playbackProgress,
  disabled = false,
  compact = false,
  onSelectPart,
  onUpdatePartTransform,
  onDeletePart,
}: PageComposeStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>(
    { width: 0, height: 0 },
  );
  const stageSizeRef = useRef<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  const activePointersRef = useRef<Map<number, StagePoint>>(new Map());
  const gestureRef = useRef<StageGestureState>({ mode: "idle" });

  const partsRef = useRef(parts);
  const selectedPartIdRef = useRef(selectedPartId);
  const onSelectPartRef = useRef(onSelectPart);
  const onUpdatePartTransformRef = useRef(onUpdatePartTransform);

  useEffect(() => {
    partsRef.current = parts;
  }, [parts]);

  useEffect(() => {
    selectedPartIdRef.current = selectedPartId;
  }, [selectedPartId]);

  useEffect(() => {
    onSelectPartRef.current = onSelectPart;
  }, [onSelectPart]);

  useEffect(() => {
    onUpdatePartTransformRef.current = onUpdatePartTransform;
  }, [onUpdatePartTransform]);

  const isPlaybackActive =
    playbackStatus === "playing" || playbackStatus === "paused";
  const canInteract = !disabled && !isPlaybackActive;

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { width, height } = stageSizeRef.current;
    if (width <= 0 || height <= 0) return;

    renderPageParts(ctx, parts, width, height, playbackTimeMs ?? undefined);
  }, [parts, playbackTimeMs]);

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

      stageSizeRef.current = { width, height };
      setStageSize((prev) =>
        Math.abs(prev.width - width) < 0.5 &&
        Math.abs(prev.height - height) < 0.5
          ? prev
          : { width, height },
      );

      canvas.width = pixelWidth;
      canvas.height = pixelHeight;

      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0);
      }
      drawRef.current();
    };

    syncSize();
    const observer = new ResizeObserver(syncSize);
    observer.observe(container);

    return () => {
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    draw();
  }, [draw]);

  useEffect(() => {
    if (!canInteract) {
      activePointersRef.current.clear();
      gestureRef.current = { mode: "idle" };
    }
  }, [canInteract]);

  const getLocalPoint = useCallback(
    (clientX: number, clientY: number): StagePoint => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: clientX - rect.left,
        y: clientY - rect.top,
      };
    },
    [],
  );

  // 2本指ピンチ／トラックパッドピンチによるブラウザズームを抑制し、選択パーツを拡大縮小する
  useEffect(() => {
    const container = containerRef.current;
    if (!container || !canInteract) return;

    const handleTouchStartOrMove = (event: TouchEvent) => {
      if (event.touches.length >= 2) {
        event.preventDefault();
      }
    };

    const handleGesture = (event: Event) => {
      event.preventDefault();
    };

    const handleWheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return;
      event.preventDefault();

      const currentParts = partsRef.current;
      const targetPart =
        currentParts.find((item) => item.id === selectedPartIdRef.current) ??
        currentParts[currentParts.length - 1];
      if (!targetPart) return;

      const { width, height } = stageSizeRef.current;
      if (width <= 0 || height <= 0) return;

      const deltaY = Math.min(40, Math.max(-40, event.deltaY));
      const scaleFactor = Math.exp(-deltaY * 0.008);
      const localBounds = getPartLocalBounds(targetPart.strokes);
      const overlay = getPartOverlayGeometry(targetPart, width, height);
      const nextTransform = applyTransformAroundAnchor(
        targetPart.transform,
        overlay.inkCenter,
        overlay.inkCenter,
        scaleFactor,
        0,
        width,
        height,
        localBounds,
      );
      onSelectPartRef.current(targetPart.id, false);
      onUpdatePartTransformRef.current(targetPart.id, nextTransform);
    };

    container.addEventListener("touchstart", handleTouchStartOrMove, {
      passive: false,
    });
    container.addEventListener("touchmove", handleTouchStartOrMove, {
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
      container.removeEventListener("touchstart", handleTouchStartOrMove);
      container.removeEventListener("touchmove", handleTouchStartOrMove);
      container.removeEventListener("gesturestart", handleGesture);
      container.removeEventListener("gesturechange", handleGesture);
      container.removeEventListener("wheel", handleWheel);
    };
  }, [canInteract]);

  // ステージ外でポインターが離された場合もジェスチャーを確実に終了する
  useEffect(() => {
    if (!canInteract) return;

    const cleanupPointer = (pointerId: number) => {
      const hadPointer = activePointersRef.current.has(pointerId);
      const gesture = gestureRef.current;
      const matchesGesture =
        gesture.mode !== "idle" &&
        (gesture.mode === "pinch"
          ? gesture.pointerIds.includes(pointerId)
          : gesture.pointerId === pointerId);

      if (!hadPointer && !matchesGesture) return;

      activePointersRef.current.delete(pointerId);

      if (gesture.mode === "pinch") {
        if (gesture.pointerIds.includes(pointerId)) {
          gestureRef.current = { mode: "idle" };
        }
        return;
      }

      if (gesture.mode !== "idle" && gesture.pointerId === pointerId) {
        gestureRef.current = { mode: "idle" };
      }
    };

    const handleWindowPointerUp = (event: PointerEvent) => {
      cleanupPointer(event.pointerId);
    };

    const handleWindowPointerCancel = (event: PointerEvent) => {
      cleanupPointer(event.pointerId);
    };

    window.addEventListener("pointerup", handleWindowPointerUp);
    window.addEventListener("pointercancel", handleWindowPointerCancel);
    return () => {
      window.removeEventListener("pointerup", handleWindowPointerUp);
      window.removeEventListener("pointercancel", handleWindowPointerCancel);
    };
  }, [canInteract]);

  const handleStagePointerDown = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (!canInteract) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;

    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // pointer capture 未対応環境は無視する
    }

    const point = getLocalPoint(event.clientX, event.clientY);
    activePointersRef.current.set(event.pointerId, point);

    const { width, height } = stageSizeRef.current;
    if (width <= 0 || height <= 0) return;

    const currentGesture = gestureRef.current;
    if (
      (currentGesture.mode === "scale" || currentGesture.mode === "rotate") &&
      currentGesture.pointerId !== event.pointerId
    ) {
      return;
    }

    if (activePointersRef.current.size >= 2) {
      const pointerIds = Array.from(activePointersRef.current.keys());
      const id1 = pointerIds[0];
      const id2 = pointerIds[1];
      const p1 = activePointersRef.current.get(id1);
      const p2 = activePointersRef.current.get(id2);
      const midX = p1 && p2 ? (p1.x + p2.x) / 2 : point.x;
      const midY = p1 && p2 ? (p1.y + p2.y) / 2 : point.y;

      const targetPart =
        partsRef.current.find((item) => item.id === selectedPartIdRef.current) ??
        partsRef.current.find(
          (item) =>
            item.id ===
            hitTestParts(partsRef.current, midX, midY, width, height),
        ) ??
        partsRef.current[partsRef.current.length - 1];

      if (!targetPart) {
        gestureRef.current = { mode: "idle" };
        return;
      }

      onSelectPartRef.current(targetPart.id, true);
      gestureRef.current = {
        mode: "pinch",
        pointerIds: [id1, id2],
        partId: targetPart.id,
        localBounds: getPartLocalBounds(targetPart.strokes),
        transform: targetPart.transform,
      };
      return;
    }

    const hitId = hitTestParts(partsRef.current, point.x, point.y, width, height);
    if (!hitId) {
      onSelectPartRef.current(null, false);
      gestureRef.current = { mode: "idle" };
      return;
    }

    const hitPart = partsRef.current.find((item) => item.id === hitId);
    if (!hitPart) return;

    onSelectPartRef.current(hitId, true);
    gestureRef.current = {
      mode: "drag",
      pointerId: event.pointerId,
      partId: hitId,
      startPoint: point,
      initialTransform: hitPart.transform,
      localBounds: getPartLocalBounds(hitPart.strokes),
    };
  };

  const handleStagePointerMove = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (!canInteract) return;
    if (!activePointersRef.current.has(event.pointerId)) return;

    const currPoint = getLocalPoint(event.clientX, event.clientY);
    const gesture = gestureRef.current;
    const { width, height } = stageSizeRef.current;
    if (width <= 0 || height <= 0) {
      activePointersRef.current.set(event.pointerId, currPoint);
      return;
    }

    if (gesture.mode === "pinch") {
      event.preventDefault();
      const [id1, id2] = gesture.pointerIds;
      if (event.pointerId !== id1 && event.pointerId !== id2) {
        activePointersRef.current.set(event.pointerId, currPoint);
        return;
      }

      const prevP1 = activePointersRef.current.get(id1);
      const prevP2 = activePointersRef.current.get(id2);
      activePointersRef.current.set(event.pointerId, currPoint);
      const currP1 = activePointersRef.current.get(id1);
      const currP2 = activePointersRef.current.get(id2);

      if (prevP1 && prevP2 && currP1 && currP2) {
        const prevMid: StagePoint = {
          x: (prevP1.x + prevP2.x) / 2,
          y: (prevP1.y + prevP2.y) / 2,
        };
        const currMid: StagePoint = {
          x: (currP1.x + currP2.x) / 2,
          y: (currP1.y + currP2.y) / 2,
        };
        const prevDist = Math.hypot(prevP2.x - prevP1.x, prevP2.y - prevP1.y);
        const currDist = Math.hypot(currP2.x - currP1.x, currP2.y - currP1.y);
        const scaleFactor = prevDist >= 6 ? currDist / prevDist : 1;

        const prevAngle = Math.atan2(
          prevP2.y - prevP1.y,
          prevP2.x - prevP1.x,
        );
        const currAngle = Math.atan2(
          currP2.y - currP1.y,
          currP2.x - currP1.x,
        );
        const rotationDelta =
          prevDist >= 6 ? normalizeRotation(currAngle - prevAngle) : 0;

        const nextTransform = applyTransformAroundAnchor(
          gesture.transform,
          prevMid,
          currMid,
          scaleFactor,
          rotationDelta,
          width,
          height,
          gesture.localBounds,
        );
        gesture.transform = nextTransform;
        onUpdatePartTransformRef.current(gesture.partId, nextTransform);
      }
      return;
    }

    activePointersRef.current.set(event.pointerId, currPoint);

    if (gesture.mode === "drag" && gesture.pointerId === event.pointerId) {
      event.preventDefault();
      const dxNorm = (currPoint.x - gesture.startPoint.x) / width;
      const dyNorm = (currPoint.y - gesture.startPoint.y) / height;
      const nextTransform = clampPartTransform(
        {
          ...gesture.initialTransform,
          x: gesture.initialTransform.x + dxNorm,
          y: gesture.initialTransform.y + dyNorm,
        },
        gesture.localBounds,
      );
      onUpdatePartTransformRef.current(gesture.partId, nextTransform);
      return;
    }

    if (
      (gesture.mode === "scale" || gesture.mode === "rotate") &&
      gesture.pointerId === event.pointerId
    ) {
      event.preventDefault();
      const dx = currPoint.x - gesture.inkCenter.x;
      const dy = currPoint.y - gesture.inkCenter.y;

      if (gesture.mode === "scale") {
        const currDist = Math.hypot(dx, dy);
        const scaleFactor = currDist / Math.max(12, gesture.startDistance);
        const nextTransform = applyTransformAroundAnchor(
          gesture.initialTransform,
          gesture.inkCenter,
          gesture.inkCenter,
          scaleFactor,
          0,
          width,
          height,
          gesture.localBounds,
        );
        onUpdatePartTransformRef.current(gesture.partId, nextTransform);
      } else {
        const currAngle = Math.atan2(dy, dx);
        const deltaAngle = normalizeRotation(currAngle - gesture.startAngle);
        const snappedRotation = snapRotation(
          gesture.initialTransform.rotation + deltaAngle,
        );
        const effectiveDelta = normalizeRotation(
          snappedRotation - gesture.initialTransform.rotation,
        );
        const nextTransform = applyTransformAroundAnchor(
          gesture.initialTransform,
          gesture.inkCenter,
          gesture.inkCenter,
          1,
          effectiveDelta,
          width,
          height,
          gesture.localBounds,
        );
        onUpdatePartTransformRef.current(gesture.partId, nextTransform);
      }
    }
  };

  const handleStagePointerUpOrCancel = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    activePointersRef.current.delete(event.pointerId);
    releasePointerCaptureSafe(event.currentTarget, event.pointerId);

    const gesture = gestureRef.current;
    if (gesture.mode === "pinch") {
      if (gesture.pointerIds.includes(event.pointerId)) {
        gestureRef.current = { mode: "idle" };
      }
      return;
    }

    if (gesture.mode !== "idle" && gesture.pointerId === event.pointerId) {
      gestureRef.current = { mode: "idle" };
    }
  };

  const selectedPart = useMemo(
    () =>
      canInteract && selectedPartId
        ? (parts.find((item) => item.id === selectedPartId) ?? null)
        : null,
    [canInteract, parts, selectedPartId],
  );

  const overlay = useMemo(() => {
    if (!selectedPart || stageSize.width <= 0 || stageSize.height <= 0) {
      return null;
    }
    return getPartOverlayGeometry(
      selectedPart,
      stageSize.width,
      stageSize.height,
    );
  }, [selectedPart, stageSize.height, stageSize.width]);

  const startHandleGesture = (
    mode: "scale" | "rotate",
    event: React.PointerEvent<HTMLButtonElement>,
  ) => {
    if (!canInteract || !selectedPart || !overlay) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;

    event.stopPropagation();
    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // pointer capture 未対応環境は無視する
    }

    const point = getLocalPoint(event.clientX, event.clientY);
    activePointersRef.current.set(event.pointerId, point);

    const dx = point.x - overlay.inkCenter.x;
    const dy = point.y - overlay.inkCenter.y;
    gestureRef.current = {
      mode,
      pointerId: event.pointerId,
      partId: selectedPart.id,
      inkCenter: overlay.inkCenter,
      startDistance: Math.hypot(dx, dy),
      startAngle: Math.atan2(dy, dx),
      initialTransform: selectedPart.transform,
      localBounds: getPartLocalBounds(selectedPart.strokes),
    };
  };

  const handleHandlePointerUp = (
    event: React.PointerEvent<HTMLButtonElement>,
  ) => {
    event.stopPropagation();
    activePointersRef.current.delete(event.pointerId);
    releasePointerCaptureSafe(event.currentTarget, event.pointerId);
    if (
      gestureRef.current.mode !== "idle" &&
      gestureRef.current.mode !== "pinch" &&
      gestureRef.current.pointerId === event.pointerId
    ) {
      gestureRef.current = { mode: "idle" };
    }
  };

  return (
    <div
      ref={containerRef}
      data-canvas-viewport="true"
      onPointerDown={handleStagePointerDown}
      onPointerMove={handleStagePointerMove}
      onPointerUp={handleStagePointerUpOrCancel}
      onPointerCancel={handleStagePointerUpOrCancel}
      className={`relative mx-auto aspect-[4/3] w-full touch-none overscroll-none select-none rounded-xl bg-[#F5EFE5]/45 ${
        compact
          ? "max-w-[min(100%,calc(min(40dvh,330px)*4/3))]"
          : "max-w-[min(100%,calc(min(48dvh,400px)*4/3))]"
      } ${canInteract ? "cursor-grab active:cursor-grabbing" : "cursor-default"}`}
    >
      {/* 四隅の控えめな紙面ガイド */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 h-3 w-3 rounded-tl-xl border-l border-t border-[#CFC1AE]/80"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-0 top-0 h-3 w-3 rounded-tr-xl border-r border-t border-[#CFC1AE]/80"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 h-3 w-3 rounded-bl-xl border-b border-l border-[#CFC1AE]/80"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-0 h-3 w-3 rounded-br-xl border-b border-r border-[#CFC1AE]/80"
      />

      {/* 配置済みパーツの描画レイヤー */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl">
        <canvas
          ref={canvasRef}
          aria-label="ページ配置ステージ"
          className="block h-full w-full mix-blend-multiply"
        />
      </div>

      {/* 選択中パーツの控えめな点線枠と操作ハンドル */}
      {selectedPart && overlay && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute rounded-lg border-[1.5px] border-dashed border-[#6A8EAE]/80"
            style={{
              left: `${overlay.inkCenter.x}px`,
              top: `${overlay.inkCenter.y}px`,
              width: `${overlay.halfWidth * 2}px`,
              height: `${overlay.halfHeight * 2}px`,
              transform: `translate(-50%, -50%) rotate(${overlay.rotation}rad)`,
            }}
          />

          {/* 右上: このパーツを削除 */}
          <button
            type="button"
            aria-label="選択中の絵を削除"
            title="削除"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onDeletePart(selectedPart.id);
            }}
            style={{
              left: `${overlay.deleteHandle.x}px`,
              top: `${overlay.deleteHandle.y}px`,
              transform: "translate(-50%, -50%)",
            }}
            className="absolute z-20 flex h-10 w-10 items-center justify-center rounded-full focus:outline-none"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FFFDF9] text-[#A54428] shadow-sm ring-1 ring-[#E3B4A4] transition hover:bg-[#FCEAE3] active:scale-95">
              <svg
                viewBox="0 0 24 24"
                className="h-3.5 w-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </span>
          </button>

          {/* 右下: 拡大縮小 */}
          <button
            type="button"
            aria-label="ドラッグして拡大・縮小"
            title="拡大・縮小"
            onPointerDown={(e) => startHandleGesture("scale", e)}
            onPointerUp={handleHandlePointerUp}
            onPointerCancel={handleHandlePointerUp}
            style={{
              left: `${overlay.scaleHandle.x}px`,
              top: `${overlay.scaleHandle.y}px`,
              transform: "translate(-50%, -50%)",
            }}
            className="absolute z-20 flex h-10 w-10 cursor-nwse-resize items-center justify-center rounded-full focus:outline-none"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FFFDF9] text-[#4C6D8A] shadow-sm ring-1 ring-[#BFD0DF] transition hover:bg-[#EDF3F8] active:scale-95">
              <svg
                viewBox="0 0 24 24"
                className="h-3.5 w-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M15 3h6v6" />
                <path d="M9 21H3v-6" />
                <path d="m21 3-7 7" />
                <path d="m3 21 7-7" />
              </svg>
            </span>
          </button>

          {/* 左下: 回転 */}
          <button
            type="button"
            aria-label="ドラッグして回転"
            title="回転"
            onPointerDown={(e) => startHandleGesture("rotate", e)}
            onPointerUp={handleHandlePointerUp}
            onPointerCancel={handleHandlePointerUp}
            style={{
              left: `${overlay.rotateHandle.x}px`,
              top: `${overlay.rotateHandle.y}px`,
              transform: "translate(-50%, -50%)",
            }}
            className="absolute z-20 flex h-10 w-10 cursor-grab items-center justify-center rounded-full focus:outline-none active:cursor-grabbing"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FFFDF9] text-[#4C6D8A] shadow-sm ring-1 ring-[#BFD0DF] transition hover:bg-[#EDF3F8] active:scale-95">
              <svg
                viewBox="0 0 24 24"
                className="h-3.5 w-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
                <path d="M21 3v5h-5" />
              </svg>
            </span>
          </button>
        </>
      )}

      {/* 軌跡再生中の控えめなプログレスバー */}
      {isPlaybackActive && (
        <div className="pointer-events-none absolute inset-x-4 bottom-3 h-1 overflow-hidden rounded-full bg-[#D8E5F0]/80 sm:inset-x-5">
          <div
            className="h-full rounded-full bg-[#6A8EAE] transition-[width] duration-75"
            style={{ width: `${Math.round(playbackProgress * 100)}%` }}
          />
        </div>
      )}
    </div>
  );
}
