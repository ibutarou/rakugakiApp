"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  buildPartPlaybackTimeline,
  getStrokeTimeBounds,
  type StrokeTimeBounds,
} from "@/lib/pageParts";
import type {
  PageDrawingPart,
  PlaybackSpeed,
  PlaybackStatus,
  Stroke,
} from "@/types/drawing";

export { getStrokeTimeBounds, type StrokeTimeBounds };

const MIN_PLAYBACK_DURATION_MS = 300;

export interface UseStrokePlaybackOptions {
  /** マウント時に自動で軌跡アニメーションを再生するか（デフォルト: false） */
  autoPlay?: boolean;
  /** 初期再生倍率（デフォルト: 1） */
  initialSpeed?: PlaybackSpeed;
  /** 再生完了時に呼ばれるコールバック */
  onComplete?: () => void;
}

export interface UseStrokePlaybackReturn {
  status: PlaybackStatus;
  speed: PlaybackSpeed;
  isPlaying: boolean;
  /** 再生中・一時停止中の現在時刻 (ms)。停止中・完了後は null (全ストロークを表示) */
  currentTimeMs: number | null;
  /** 0.0 〜 1.0 の再生進捗 */
  progress: number;
  firstStrokeTimeMs: number;
  totalDurationMs: number;
  play: () => void;
  pause: () => void;
  replay: () => void;
  stop: () => void;
  setSpeed: (speed: PlaybackSpeed) => void;
}

/**
 * 記録されたストロークの経過時間 t に沿って軌跡アニメーションを再生するフック。
 * 描き始めまでの冒頭空白時間をカットし、firstStrokeTimeMs を開始オフセットとして再生する。
 */
export function useStrokePlayback(
  strokes: Stroke[],
  options?: UseStrokePlaybackOptions,
): UseStrokePlaybackReturn {
  const autoPlay = options?.autoPlay ?? false;
  const initialSpeed = options?.initialSpeed ?? 1;
  const onComplete = options?.onComplete;

  const bounds = useMemo(() => getStrokeTimeBounds(strokes), [strokes]);
  const effectiveDurationMs = Math.max(
    MIN_PLAYBACK_DURATION_MS,
    bounds.activeDurationMs,
  );
  const shouldStartAutoPlay = autoPlay && bounds.hasPoints;

  const [status, setStatus] = useState<PlaybackStatus>(() =>
    shouldStartAutoPlay ? "playing" : "idle",
  );
  const [speed, setSpeedState] = useState<PlaybackSpeed>(initialSpeed);
  const [currentTimeMs, setCurrentTimeMs] = useState<number | null>(() =>
    shouldStartAutoPlay ? bounds.firstStrokeTimeMs : null,
  );
  const [progress, setProgress] = useState(0);

  const rafIdRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number | null>(null);
  const elapsedPlaybackMsRef = useRef<number>(0);
  const speedRef = useRef<PlaybackSpeed>(initialSpeed);
  const statusRef = useRef<PlaybackStatus>(
    shouldStartAutoPlay ? "playing" : "idle",
  );
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const cancelPlaybackFrame = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (status !== "playing" || !bounds.hasPoints) return;

    let cancelled = false;
    statusRef.current = "playing";
    lastFrameTimeRef.current = performance.now();

    const tick = (now: number) => {
      if (cancelled || statusRef.current !== "playing") {
        rafIdRef.current = null;
        return;
      }

      const prevNow = lastFrameTimeRef.current ?? now;
      const deltaMs = Math.max(0, now - prevNow);
      lastFrameTimeRef.current = now;

      const nextElapsed =
        elapsedPlaybackMsRef.current + deltaMs * speedRef.current;
      elapsedPlaybackMsRef.current = nextElapsed;

      if (nextElapsed >= effectiveDurationMs) {
        rafIdRef.current = null;
        lastFrameTimeRef.current = null;
        elapsedPlaybackMsRef.current = effectiveDurationMs;
        statusRef.current = "completed";
        setStatus("completed");
        setCurrentTimeMs(null);
        setProgress(1);
        onCompleteRef.current?.();
        return;
      }

      const nextTimeMs = Math.min(
        bounds.lastStrokeTimeMs,
        bounds.firstStrokeTimeMs + nextElapsed,
      );
      setCurrentTimeMs(nextTimeMs);
      setProgress(Math.min(1, Math.max(0, nextElapsed / effectiveDurationMs)));
      rafIdRef.current = requestAnimationFrame(tick);
    };

    rafIdRef.current = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      cancelPlaybackFrame();
      lastFrameTimeRef.current = null;
    };
  }, [
    bounds.firstStrokeTimeMs,
    bounds.hasPoints,
    bounds.lastStrokeTimeMs,
    cancelPlaybackFrame,
    effectiveDurationMs,
    status,
  ]);

  const stop = useCallback(() => {
    cancelPlaybackFrame();
    lastFrameTimeRef.current = null;
    elapsedPlaybackMsRef.current = 0;
    statusRef.current = "idle";
    setStatus("idle");
    setCurrentTimeMs(null);
    setProgress(0);
  }, [cancelPlaybackFrame]);

  const play = useCallback(() => {
    if (!bounds.hasPoints || statusRef.current === "playing") return;

    if (statusRef.current === "paused") {
      const clampedElapsed = Math.min(
        effectiveDurationMs,
        Math.max(0, elapsedPlaybackMsRef.current),
      );
      elapsedPlaybackMsRef.current = clampedElapsed;
      statusRef.current = "playing";
      setStatus("playing");
      setCurrentTimeMs(
        Math.min(
          bounds.lastStrokeTimeMs,
          bounds.firstStrokeTimeMs + clampedElapsed,
        ),
      );
      setProgress(
        Math.min(1, Math.max(0, clampedElapsed / effectiveDurationMs)),
      );
      return;
    }

    elapsedPlaybackMsRef.current = 0;
    statusRef.current = "playing";
    setStatus("playing");
    setCurrentTimeMs(bounds.firstStrokeTimeMs);
    setProgress(0);
  }, [
    bounds.firstStrokeTimeMs,
    bounds.hasPoints,
    bounds.lastStrokeTimeMs,
    effectiveDurationMs,
  ]);

  const pause = useCallback(() => {
    if (statusRef.current !== "playing") return;
    cancelPlaybackFrame();
    lastFrameTimeRef.current = null;
    statusRef.current = "paused";
    setStatus("paused");
  }, [cancelPlaybackFrame]);

  const replay = useCallback(() => {
    if (!bounds.hasPoints) return;
    elapsedPlaybackMsRef.current = 0;
    lastFrameTimeRef.current = performance.now();
    statusRef.current = "playing";
    setStatus("playing");
    setCurrentTimeMs(bounds.firstStrokeTimeMs);
    setProgress(0);
  }, [bounds.firstStrokeTimeMs, bounds.hasPoints]);

  const setSpeed = useCallback((nextSpeed: PlaybackSpeed) => {
    speedRef.current = nextSpeed;
    setSpeedState(nextSpeed);
  }, []);

  const effectiveStatus: PlaybackStatus = bounds.hasPoints ? status : "idle";

  return {
    status: effectiveStatus,
    speed,
    isPlaying: effectiveStatus === "playing",
    currentTimeMs: bounds.hasPoints ? currentTimeMs : null,
    progress: bounds.hasPoints ? progress : 0,
    firstStrokeTimeMs: bounds.firstStrokeTimeMs,
    totalDurationMs: bounds.activeDurationMs,
    play,
    pause,
    replay,
    stop,
    setSpeed,
  };
}

/**
 * 全パーツを同時に軌跡再生するフック。
 * currentTimeMs は 0 〜 totalDurationMs の統合タイムライン時刻（停止・完了時は null）を返す。
 */
export function usePagePlayback(
  parts: PageDrawingPart[],
  options?: UseStrokePlaybackOptions,
): UseStrokePlaybackReturn {
  const autoPlay = options?.autoPlay ?? false;
  const initialSpeed = options?.initialSpeed ?? 1;
  const onComplete = options?.onComplete;

  const timeline = useMemo(() => buildPartPlaybackTimeline(parts), [parts]);
  const effectiveDurationMs = Math.max(
    MIN_PLAYBACK_DURATION_MS,
    timeline.totalDurationMs,
  );
  const shouldStartAutoPlay = autoPlay && timeline.hasPoints;

  const [status, setStatus] = useState<PlaybackStatus>(() =>
    shouldStartAutoPlay ? "playing" : "idle",
  );
  const [speed, setSpeedState] = useState<PlaybackSpeed>(initialSpeed);
  const [currentTimeMs, setCurrentTimeMs] = useState<number | null>(() =>
    shouldStartAutoPlay ? 0 : null,
  );
  const [progress, setProgress] = useState(0);

  const rafIdRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number | null>(null);
  const elapsedPlaybackMsRef = useRef<number>(0);
  const speedRef = useRef<PlaybackSpeed>(initialSpeed);
  const statusRef = useRef<PlaybackStatus>(
    shouldStartAutoPlay ? "playing" : "idle",
  );
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const cancelPlaybackFrame = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (status !== "playing" || !timeline.hasPoints) return;

    let cancelled = false;
    statusRef.current = "playing";
    lastFrameTimeRef.current = performance.now();

    const tick = (now: number) => {
      if (cancelled || statusRef.current !== "playing") {
        rafIdRef.current = null;
        return;
      }

      const prevNow = lastFrameTimeRef.current ?? now;
      const deltaMs = Math.max(0, now - prevNow);
      lastFrameTimeRef.current = now;

      const nextElapsed =
        elapsedPlaybackMsRef.current + deltaMs * speedRef.current;
      elapsedPlaybackMsRef.current = nextElapsed;

      if (nextElapsed >= effectiveDurationMs) {
        rafIdRef.current = null;
        lastFrameTimeRef.current = null;
        elapsedPlaybackMsRef.current = effectiveDurationMs;
        statusRef.current = "completed";
        setStatus("completed");
        setCurrentTimeMs(null);
        setProgress(1);
        onCompleteRef.current?.();
        return;
      }

      const nextTimeMs = Math.min(timeline.totalDurationMs, nextElapsed);
      setCurrentTimeMs(nextTimeMs);
      setProgress(Math.min(1, Math.max(0, nextElapsed / effectiveDurationMs)));
      rafIdRef.current = requestAnimationFrame(tick);
    };

    rafIdRef.current = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      cancelPlaybackFrame();
      lastFrameTimeRef.current = null;
    };
  }, [
    cancelPlaybackFrame,
    effectiveDurationMs,
    status,
    timeline.hasPoints,
    timeline.totalDurationMs,
  ]);

  const stop = useCallback(() => {
    cancelPlaybackFrame();
    lastFrameTimeRef.current = null;
    elapsedPlaybackMsRef.current = 0;
    statusRef.current = "idle";
    setStatus("idle");
    setCurrentTimeMs(null);
    setProgress(0);
  }, [cancelPlaybackFrame]);

  const play = useCallback(() => {
    if (!timeline.hasPoints || statusRef.current === "playing") return;

    if (statusRef.current === "paused") {
      const clampedElapsed = Math.min(
        effectiveDurationMs,
        Math.max(0, elapsedPlaybackMsRef.current),
      );
      elapsedPlaybackMsRef.current = clampedElapsed;
      statusRef.current = "playing";
      setStatus("playing");
      setCurrentTimeMs(Math.min(timeline.totalDurationMs, clampedElapsed));
      setProgress(
        Math.min(1, Math.max(0, clampedElapsed / effectiveDurationMs)),
      );
      return;
    }

    elapsedPlaybackMsRef.current = 0;
    statusRef.current = "playing";
    setStatus("playing");
    setCurrentTimeMs(0);
    setProgress(0);
  }, [effectiveDurationMs, timeline.hasPoints, timeline.totalDurationMs]);

  const pause = useCallback(() => {
    if (statusRef.current !== "playing") return;
    cancelPlaybackFrame();
    lastFrameTimeRef.current = null;
    statusRef.current = "paused";
    setStatus("paused");
  }, [cancelPlaybackFrame]);

  const replay = useCallback(() => {
    if (!timeline.hasPoints) return;
    elapsedPlaybackMsRef.current = 0;
    lastFrameTimeRef.current = performance.now();
    statusRef.current = "playing";
    setStatus("playing");
    setCurrentTimeMs(0);
    setProgress(0);
  }, [timeline.hasPoints]);

  const setSpeed = useCallback((nextSpeed: PlaybackSpeed) => {
    speedRef.current = nextSpeed;
    setSpeedState(nextSpeed);
  }, []);

  const effectiveStatus: PlaybackStatus = timeline.hasPoints ? status : "idle";

  return {
    status: effectiveStatus,
    speed,
    isPlaying: effectiveStatus === "playing",
    currentTimeMs: timeline.hasPoints ? currentTimeMs : null,
    progress: timeline.hasPoints ? progress : 0,
    firstStrokeTimeMs: 0,
    totalDurationMs: timeline.totalDurationMs,
    play,
    pause,
    replay,
    stop,
    setSpeed,
  };
}
