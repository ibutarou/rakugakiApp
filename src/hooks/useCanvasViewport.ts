"use client";

import { useCallback, useRef, useState } from "react";
import { DEFAULT_VIEWPORT } from "@/lib/canvasRenderer";
import type { CanvasViewport } from "@/types/drawing";

export const MIN_ZOOM_SCALE = 1;
export const MAX_ZOOM_SCALE = 4;
export const ZOOM_EPSILON = 0.005;
const WHEEL_LINE_PX = 16;
const WHEEL_ZOOM_DELTA_CLAMP = 40;
const WHEEL_ZOOM_SENSITIVITY = 0.008;

export interface Point2D {
  x: number;
  y: number;
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function isSameViewport(a: CanvasViewport, b: CanvasViewport): boolean {
  return (
    Math.abs(a.scale - b.scale) < 1e-4 &&
    Math.abs(a.panX - b.panX) < 0.05 &&
    Math.abs(a.panY - b.panY) < 0.05
  );
}

/**
 * 拡大率とパン位置を有効範囲内にクランプする。
 * 等倍付近では余白やズレが出ないようデフォルトビューポートへスナップする。
 */
export function clampViewport(
  viewport: CanvasViewport,
  width: number,
  height: number,
): CanvasViewport {
  const safeScale = Number.isFinite(viewport.scale)
    ? clampNumber(viewport.scale, MIN_ZOOM_SCALE, MAX_ZOOM_SCALE)
    : MIN_ZOOM_SCALE;

  if (
    safeScale <= MIN_ZOOM_SCALE + ZOOM_EPSILON ||
    width <= 0 ||
    height <= 0
  ) {
    return DEFAULT_VIEWPORT;
  }

  const minPanX = width * (1 - safeScale);
  const minPanY = height * (1 - safeScale);

  const safePanX = Number.isFinite(viewport.panX)
    ? clampNumber(viewport.panX, minPanX, 0)
    : 0;
  const safePanY = Number.isFinite(viewport.panY)
    ? clampNumber(viewport.panY, minPanY, 0)
    : 0;

  return {
    scale: safeScale,
    panX: safePanX,
    panY: safePanY,
  };
}

/**
 * 2本指の前フレーム座標と現在座標から、中点を基準としたピンチズーム＋パン後のビューポートを算出する。
 */
export function computePinchViewport(
  current: CanvasViewport,
  prevP1: Point2D,
  prevP2: Point2D,
  currP1: Point2D,
  currP2: Point2D,
  width: number,
  height: number,
): CanvasViewport {
  const prevDist = Math.hypot(prevP2.x - prevP1.x, prevP2.y - prevP1.y);
  const currDist = Math.hypot(currP2.x - currP1.x, currP2.y - currP1.y);

  const prevMidX = (prevP1.x + prevP2.x) / 2;
  const prevMidY = (prevP1.y + prevP2.y) / 2;
  const currMidX = (currP1.x + currP2.x) / 2;
  const currMidY = (currP1.y + currP2.y) / 2;

  const scaleRatio = prevDist >= 4 ? currDist / prevDist : 1;
  const safeCurrentScale =
    current.scale > 0 ? current.scale : MIN_ZOOM_SCALE;
  const nextScale = clampNumber(
    safeCurrentScale * scaleRatio,
    MIN_ZOOM_SCALE,
    MAX_ZOOM_SCALE,
  );

  const anchorX = (prevMidX - current.panX) / safeCurrentScale;
  const anchorY = (prevMidY - current.panY) / safeCurrentScale;

  const nextPanX = currMidX - anchorX * nextScale;
  const nextPanY = currMidY - anchorY * nextScale;

  return clampViewport(
    {
      scale: nextScale,
      panX: nextPanX,
      panY: nextPanY,
    },
    width,
    height,
  );
}

/**
 * wheel イベントの deltaX / deltaY を deltaMode に応じて CSS px 単位へ正規化する。
 */
export function normalizeWheelDelta(
  delta: number,
  deltaMode: number,
  pageSize: number,
): number {
  if (!Number.isFinite(delta)) return 0;
  if (deltaMode === 1) return delta * WHEEL_LINE_PX;
  if (deltaMode === 2) return delta * (pageSize > 0 ? pageSize : 400);
  return delta;
}

/**
 * 正規化済み deltaY からホイールズームの倍率係数を算出する。
 * マウスホイールの大きな1ノッチで急拡大しすぎないようデルタをクランプする。
 */
export function computeWheelZoomScaleFactor(deltaY: number): number {
  const safeDelta = Number.isFinite(deltaY) ? deltaY : 0;
  const clamped = clampNumber(
    safeDelta,
    -WHEEL_ZOOM_DELTA_CLAMP,
    WHEEL_ZOOM_DELTA_CLAMP,
  );
  return Math.exp(-clamped * WHEEL_ZOOM_SENSITIVITY);
}

/**
 * トラックパッドのピンチ操作（Ctrl + wheel）向けに、指定したローカル座標を固定点として拡大・縮小する。
 */
export function computeWheelZoomViewport(
  current: CanvasViewport,
  localX: number,
  localY: number,
  scaleFactor: number,
  width: number,
  height: number,
): CanvasViewport {
  const safeCurrentScale =
    current.scale > 0 ? current.scale : MIN_ZOOM_SCALE;
  const nextScale = clampNumber(
    safeCurrentScale * scaleFactor,
    MIN_ZOOM_SCALE,
    MAX_ZOOM_SCALE,
  );

  const anchorX = (localX - current.panX) / safeCurrentScale;
  const anchorY = (localY - current.panY) / safeCurrentScale;

  const nextPanX = localX - anchorX * nextScale;
  const nextPanY = localY - anchorY * nextScale;

  return clampViewport(
    {
      scale: nextScale,
      panX: nextPanX,
      panY: nextPanY,
    },
    width,
    height,
  );
}

/**
 * トラックパッド2本指スクロールや通常ホイール操作を拡大中のパン移動へ反映する。
 * 等倍時はパンを発生させずデフォルトビューポートを維持する。
 */
export function computeWheelPanViewport(
  current: CanvasViewport,
  deltaX: number,
  deltaY: number,
  width: number,
  height: number,
): CanvasViewport {
  if (current.scale <= MIN_ZOOM_SCALE + ZOOM_EPSILON) {
    return DEFAULT_VIEWPORT;
  }

  const nextPanX = current.panX - (Number.isFinite(deltaX) ? deltaX : 0);
  const nextPanY = current.panY - (Number.isFinite(deltaY) ? deltaY : 0);

  return clampViewport(
    {
      scale: current.scale,
      panX: nextPanX,
      panY: nextPanY,
    },
    width,
    height,
  );
}

/**
 * 描画キャンバスの拡大率・パン状態を管理するフック。
 * ポインター移動中でも最新値を同期参照できるよう ref を併用する。
 */
export function useCanvasViewport() {
  const [viewport, setViewportState] =
    useState<CanvasViewport>(DEFAULT_VIEWPORT);
  const viewportRef = useRef<CanvasViewport>(DEFAULT_VIEWPORT);

  const setViewport = useCallback((next: CanvasViewport) => {
    if (isSameViewport(viewportRef.current, next)) return;
    viewportRef.current = next;
    setViewportState(next);
  }, []);

  const resetViewport = useCallback(() => {
    setViewport(DEFAULT_VIEWPORT);
  }, [setViewport]);

  const adjustForResize = useCallback(
    (prevW: number, prevH: number, nextW: number, nextH: number) => {
      const current = viewportRef.current;
      if (current.scale <= MIN_ZOOM_SCALE + ZOOM_EPSILON) return;
      if (prevW <= 0 || prevH <= 0 || nextW <= 0 || nextH <= 0) return;

      const scaled = clampViewport(
        {
          scale: current.scale,
          panX: current.panX * (nextW / prevW),
          panY: current.panY * (nextH / prevH),
        },
        nextW,
        nextH,
      );
      setViewport(scaled);
    },
    [setViewport],
  );

  const isZoomed = viewport.scale > MIN_ZOOM_SCALE + ZOOM_EPSILON;

  return {
    viewport,
    viewportRef,
    isZoomed,
    setViewport,
    resetViewport,
    adjustForResize,
  };
}
