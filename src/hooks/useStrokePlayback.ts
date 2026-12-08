"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PlaybackSpeed, PlaybackStatus, Stroke } from "@/types/drawing";

export interface UseStrokePlaybackReturn {
  status: PlaybackStatus;
  speed: PlaybackSpeed;
  isPlaying: boolean;
  /** 再生中・一時停止中の現在時刻 (ms)。停止中・完了後は null (全ストロークを表示) */
  currentTimeMs: number | null;
  /** 0.0 〜 1.0 の再生進捗 */
  progress: number;
  totalDurationMs: number;
  play: () => void;
  pause: () => void;
  replay: () => void;
  stop: () => void;
  setSpeed: (speed: PlaybackSpeed) => void;
}

/**
 * 記録されたストロークの経過時間 t に沿って軌跡アニメーションを再生するフック。
 * 一時停止・再開・リプレイ・再生倍率 (1x/2x/3x) を管理する。
 */
export function useStrokePlayback(strokes: Stroke[]): UseStrokePlaybackReturn {
  const [status, setStatus] = useState<PlaybackStatus>("idle");
  const [speed, setSpeedState] = useState<PlaybackSpeed>(2);
  const [currentTimeMs, setCurrentTimeMs] = useState<number | null>(null);
  const [progress, setProgress] = useState(0);

  const rafIdRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number | null>(null);
  const elapsedPlaybackMsRef = useRef<number>(0);
  const speedRef = useRef<PlaybackSpeed>(2);
  const statusRef = useRef<PlaybackStatus>("idle");

  const totalDurationMs = useMemo(() => {
    let maxT = 0;
    for (const stroke of strokes) {
      for (const pt of stroke.points) {
        if (pt.t > maxT) maxT = pt.t;
      }
    }
    return maxT;
  }, [strokes]);

  const cancelPlaybackFrame = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  }, []);

  const stop = useCallback(() => {
    cancelPlaybackFrame();
    lastFrameTimeRef.current = null;
    elapsedPlaybackMsRef.current = 0;
    statusRef.current = "idle";
    setStatus("idle");
    setCurrentTimeMs(null);
    setProgress(0);
  }, [cancelPlaybackFrame]);

  useEffect(() => {
    return () => {
      cancelPlaybackFrame();
    };
  }, [cancelPlaybackFrame]);

  const startLoop = useCallback(
    (fromMs: number) => {
      if (strokes.length === 0) return;

      cancelPlaybackFrame();
      const effectiveDuration = Math.max(300, totalDurationMs);
      const clampedStart = Math.min(effectiveDuration, Math.max(0, fromMs));

      elapsedPlaybackMsRef.current = clampedStart;
      lastFrameTimeRef.current = performance.now();
      statusRef.current = "playing";

      setStatus("playing");
      setCurrentTimeMs(Math.min(totalDurationMs, clampedStart));
      setProgress(Math.min(1, clampedStart / effectiveDuration));

      const tick = (now: number) => {
        if (statusRef.current !== "playing") {
          rafIdRef.current = null;
          return;
        }

        const prevNow = lastFrameTimeRef.current ?? now;
        const deltaMs = Math.max(0, now - prevNow);
        lastFrameTimeRef.current = now;

        const nextElapsed =
          elapsedPlaybackMsRef.current + deltaMs * speedRef.current;
        elapsedPlaybackMsRef.current = nextElapsed;

        if (nextElapsed >= effectiveDuration) {
          rafIdRef.current = null;
          lastFrameTimeRef.current = null;
          elapsedPlaybackMsRef.current = effectiveDuration;
          statusRef.current = "completed";
          setStatus("completed");
          setCurrentTimeMs(null);
          setProgress(1);
          return;
        }

        setCurrentTimeMs(Math.min(totalDurationMs, nextElapsed));
        setProgress(Math.min(1, nextElapsed / effectiveDuration));
        rafIdRef.current = requestAnimationFrame(tick);
      };

      rafIdRef.current = requestAnimationFrame(tick);
    },
    [cancelPlaybackFrame, strokes.length, totalDurationMs],
  );

  const play = useCallback(() => {
    if (strokes.length === 0) return;
    if (statusRef.current === "playing") return;

    if (statusRef.current === "paused") {
      startLoop(elapsedPlaybackMsRef.current);
      return;
    }

    startLoop(0);
  }, [startLoop, strokes.length]);

  const pause = useCallback(() => {
    if (statusRef.current !== "playing") return;
    cancelPlaybackFrame();
    lastFrameTimeRef.current = null;
    statusRef.current = "paused";
    setStatus("paused");
  }, [cancelPlaybackFrame]);

  const replay = useCallback(() => {
    if (strokes.length === 0) return;
    startLoop(0);
  }, [startLoop, strokes.length]);

  const setSpeed = useCallback((nextSpeed: PlaybackSpeed) => {
    speedRef.current = nextSpeed;
    setSpeedState(nextSpeed);
  }, []);

  const hasStrokes = strokes.length > 0;
  const effectiveStatus: PlaybackStatus = hasStrokes ? status : "idle";

  return {
    status: effectiveStatus,
    speed,
    isPlaying: effectiveStatus === "playing",
    currentTimeMs: hasStrokes ? currentTimeMs : null,
    progress: hasStrokes ? progress : 0,
    totalDurationMs,
    play,
    pause,
    replay,
    stop,
    setSpeed,
  };
}
