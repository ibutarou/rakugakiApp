"use client";

import Link from "next/link";
import { TraceImageControls } from "@/components/TraceImageControls";
import type { PlaybackStatus, SessionPhase } from "@/types/drawing";

interface SessionHeaderProps {
  phase: SessionPhase;
  remainingMs: number;
  playbackStatus: PlaybackStatus;
  onFinishEarly: () => void;
  onBackToPages?: () => void;
  roomName?: string;
  isFreeCanvas?: boolean;
  showHomeLink?: boolean;
  hasTraceImage?: boolean;
  isTraceImageLoading?: boolean;
  traceImageError?: string | null;
  onSelectTraceFile?: (file: File | null) => void;
  onClearTraceImage?: () => void;
}

export function SessionHeader({
  phase,
  remainingMs,
  playbackStatus,
  onFinishEarly,
  onBackToPages,
  roomName = "らくがきタイマー",
  isFreeCanvas = false,
  showHomeLink = true,
  hasTraceImage = false,
  isTraceImageLoading = false,
  traceImageError = null,
  onSelectTraceFile,
  onClearTraceImage,
}: SessionHeaderProps) {
  const remainingSec = Math.ceil(remainingMs / 1000);
  const isUrgent = phase === "drawing" && remainingMs <= 5000;

  let badgeLabel = "描き始め待ち";
  let badgeClass = "bg-[#EFE7DA] text-[#6E6256]";

  if (phase === "drawing") {
    badgeLabel = "お絵描き中";
    badgeClass = "bg-[#E9F0E6] text-[#4E6E52]";
  } else if (phase === "finished") {
    if (playbackStatus === "playing") {
      badgeLabel = "軌跡を再生中";
      badgeClass = "bg-[#E6EEF4] text-[#4C6D8A]";
    } else if (playbackStatus === "paused") {
      badgeLabel = "再生一時停止";
      badgeClass = "bg-[#EFE7DA] text-[#6E6256]";
    } else {
      badgeLabel = "描き終わり";
      badgeClass = "bg-[#FAE8E0] text-[#B85B3C]";
    }
  }

  return (
    <header
      aria-label={
        isFreeCanvas ? "フリーキャンバスヘッダー" : "白紙ページヘッダー"
      }
      className="shrink-0 border-b border-[#E6DDD0] pb-2"
    >
      {/* 1行目: 戻る導線・章タイトル（ルーム名）・状態・タイマー */}
      <div className="flex min-h-7 items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {showHomeLink &&
            (onBackToPages ? (
              <button
                type="button"
                onClick={onBackToPages}
                className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#EFE7DA]/85 px-2.5 py-1 text-xs font-bold text-[#5E5348] transition hover:bg-[#E7DAC7] active:scale-95"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-3.5 w-3.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="m15 18-6-6 6-6" />
                </svg>
                <span>ページへ戻る</span>
              </button>
            ) : (
              <Link
                href="/"
                className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#EFE7DA]/85 px-2.5 py-1 text-xs font-bold text-[#5E5348] transition hover:bg-[#E7DAC7] active:scale-95"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-3.5 w-3.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="m15 18-6-6 6-6" />
                </svg>
                <span>もくじへ</span>
              </Link>
            ))}

          <h1
            className="min-w-0 truncate text-sm font-bold tracking-tight text-[#3D352E] sm:text-base"
            title={roomName}
          >
            {roomName}
          </h1>

          <span
            className={`hidden shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold sm:inline-block ${badgeClass}`}
          >
            {badgeLabel}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {phase === "drawing" && (
            <button
              type="button"
              onClick={onFinishEarly}
              className="rounded-full bg-[#EFE7DA]/85 px-2.5 py-1 text-xs font-bold text-[#5E5348] transition hover:bg-[#E7DAC7] active:scale-95"
            >
              描き終える
            </button>
          )}

          <div
            aria-live="polite"
            className={`flex min-w-[3.75rem] items-baseline justify-center gap-0.5 rounded-full px-2.5 py-1 font-bold tabular-nums transition-colors ${
              isUrgent
                ? "animate-pulse bg-[#FCEAE3] text-[#C45230]"
                : "bg-[#EFE7DA]/90 text-[#3D352E]"
            }`}
          >
            <span className="text-base leading-none sm:text-lg">
              {remainingSec}
            </span>
            <span className="text-[11px] font-medium text-[#7A6D60]">秒</span>
          </div>
        </div>
      </div>

      {/* 2行目: 下絵コントロール（完了後は状態ラベル） */}
      <div className="mt-1.5 flex min-h-7 items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          {phase !== "finished" && onSelectTraceFile && onClearTraceImage ? (
            <TraceImageControls
              hasTraceImage={hasTraceImage}
              isLoading={isTraceImageLoading}
              canSelect={phase === "waiting"}
              canClear
              onSelectFile={onSelectTraceFile}
              onClear={onClearTraceImage}
            />
          ) : (
            <span className="inline-flex h-7 items-center text-xs font-bold text-[#6E6256]">
              20秒のらくがき
            </span>
          )}
        </div>

        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold sm:hidden ${badgeClass}`}
        >
          {badgeLabel}
        </span>
      </div>

      {traceImageError && phase !== "finished" && (
        <p role="alert" className="mt-1 text-[11px] font-bold text-[#A54428]">
          {traceImageError}
        </p>
      )}
    </header>
  );
}
