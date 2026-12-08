"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FIXED_DURATION_SEC } from "@/constants/drawing";
import type { SessionPhase, Stroke, StrokePoint } from "@/types/drawing";

const MIN_POINT_DISTANCE = 0.0015;

function createStrokeId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `stroke-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export interface UseDrawingSessionOptions {
  onComplete?: (strokes: Stroke[]) => void;
}

export interface UseDrawingSessionReturn {
  phase: SessionPhase;
  durationSec: number;
  remainingMs: number;
  strokes: Stroke[];
  activeStroke: Stroke | null;
  startSession: () => void;
  beginStroke: (color: string, sizeRatio: number, point: StrokePoint) => void;
  appendPoint: (point: StrokePoint) => void;
  endStroke: () => void;
  undo: () => void;
  finishEarly: () => void;
  resetSession: () => void;
  getElapsedMs: () => number;
}

/**
 * お絵描きセッションの20秒固定タイマー・状態遷移・ストローク履歴を管理するフック。
 * waiting 状態から描き始めた場合は自動で20秒カウントダウンを開始する。
 */
export function useDrawingSession(
  options?: UseDrawingSessionOptions,
): UseDrawingSessionReturn {
  const [phase, setPhase] = useState<SessionPhase>("waiting");
  const [remainingMs, setRemainingMs] = useState<number>(
    FIXED_DURATION_SEC * 1000,
  );
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [activeStroke, setActiveStroke] = useState<Stroke | null>(null);

  const phaseRef = useRef<SessionPhase>("waiting");
  const strokesRef = useRef<Stroke[]>([]);
  const startedAtRef = useRef<number | null>(null);
  const activeStrokeRef = useRef<Stroke | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const onCompleteRef = useRef(options?.onComplete);

  useEffect(() => {
    onCompleteRef.current = options?.onComplete;
  }, [options?.onComplete]);

  const stopTimer = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  }, []);

  const commitActiveStroke = useCallback((): Stroke[] => {
    const current = activeStrokeRef.current;
    if (current && current.points.length > 0) {
      const next = [...strokesRef.current, current];
      strokesRef.current = next;
      setStrokes(next);
    }
    activeStrokeRef.current = null;
    setActiveStroke(null);
    return strokesRef.current;
  }, []);

  useEffect(() => {
    return () => {
      stopTimer();
    };
  }, [stopTimer]);

  const getElapsedMs = useCallback((): number => {
    if (startedAtRef.current === null) return 0;
    const maxMs = FIXED_DURATION_SEC * 1000;
    const elapsed = performance.now() - startedAtRef.current;
    return Math.min(maxMs, Math.max(0, elapsed));
  }, []);

  const startSession = useCallback(() => {
    stopTimer();
    const totalMs = FIXED_DURATION_SEC * 1000;

    activeStrokeRef.current = null;
    strokesRef.current = [];
    setActiveStroke(null);
    setStrokes([]);

    startedAtRef.current = performance.now();
    phaseRef.current = "drawing";
    setPhase("drawing");
    setRemainingMs(totalMs);

    const tick = () => {
      if (phaseRef.current !== "drawing" || startedAtRef.current === null) {
        rafIdRef.current = null;
        return;
      }

      const elapsed = performance.now() - startedAtRef.current;
      const nextRemaining = Math.max(0, totalMs - elapsed);
      setRemainingMs(nextRemaining);

      if (nextRemaining <= 0) {
        const finalStrokes = commitActiveStroke();
        phaseRef.current = "finished";
        setPhase("finished");
        rafIdRef.current = null;
        onCompleteRef.current?.(finalStrokes);
        return;
      }

      rafIdRef.current = requestAnimationFrame(tick);
    };

    rafIdRef.current = requestAnimationFrame(tick);
  }, [commitActiveStroke, stopTimer]);

  const beginStroke = useCallback(
    (color: string, sizeRatio: number, point: StrokePoint) => {
      if (phaseRef.current === "waiting") {
        startSession();
      }
      if (phaseRef.current !== "drawing") return;

      const nextStroke: Stroke = {
        id: createStrokeId(),
        color,
        sizeRatio,
        points: [point],
      };

      activeStrokeRef.current = nextStroke;
      setActiveStroke(nextStroke);
    },
    [startSession],
  );

  const appendPoint = useCallback((point: StrokePoint) => {
    if (phaseRef.current !== "drawing") return;
    const current = activeStrokeRef.current;
    if (!current) return;

    const last = current.points[current.points.length - 1];
    if (last) {
      const dist = Math.hypot(point.x - last.x, point.y - last.y);
      if (dist < MIN_POINT_DISTANCE) return;
    }

    const updated: Stroke = {
      ...current,
      points: [...current.points, point],
    };
    activeStrokeRef.current = updated;
    setActiveStroke(updated);
  }, []);

  const endStroke = useCallback(() => {
    commitActiveStroke();
  }, [commitActiveStroke]);

  const undo = useCallback(() => {
    if (phaseRef.current !== "drawing") return;
    const next = strokesRef.current.slice(0, -1);
    strokesRef.current = next;
    setStrokes(next);
  }, []);

  const finishEarly = useCallback(() => {
    if (phaseRef.current !== "drawing") return;
    stopTimer();
    const finalStrokes = commitActiveStroke();
    phaseRef.current = "finished";
    setPhase("finished");
    onCompleteRef.current?.(finalStrokes);
  }, [commitActiveStroke, stopTimer]);

  const resetSession = useCallback(() => {
    stopTimer();
    startedAtRef.current = null;
    activeStrokeRef.current = null;
    strokesRef.current = [];
    phaseRef.current = "waiting";

    setActiveStroke(null);
    setStrokes([]);
    setPhase("waiting");
    setRemainingMs(FIXED_DURATION_SEC * 1000);
  }, [stopTimer]);

  return {
    phase,
    durationSec: FIXED_DURATION_SEC,
    remainingMs,
    strokes,
    activeStroke,
    startSession,
    beginStroke,
    appendPoint,
    endStroke,
    undo,
    finishEarly,
    resetSession,
    getElapsedMs,
  };
}
