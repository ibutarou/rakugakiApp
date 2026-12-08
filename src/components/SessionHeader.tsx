"use client";

import Link from "next/link";
import { TraceImageControls } from "@/components/TraceImageControls";
import type { SessionPhase } from "@/types/drawing";

interface SessionHeaderProps {
  phase: SessionPhase;
  remainingMs: number;
  onFinishEarly: () => void;
  onBackToPages?: () => void;
  roomName?: string;
  isFreeCanvas?: boolean;
  showHomeLink?: boolean;
  hideTimer?: boolean;
  canReturnToStage?: boolean;
  onReturnToStage?: () => void;
  partProgressLabel?: string;
  hasTraceImage?: boolean;
  isTraceImageLoading?: boolean;
  traceImageError?: string | null;
  onSelectTraceFile?: (file: File | null) => void;
  onClearTraceImage?: () => void;
}

export function SessionHeader({
  phase,
  remainingMs,
  onFinishEarly,
  onBackToPages,
  roomName = "らくがきタイマー",
  isFreeCanvas = false,
  showHomeLink = true,
  hideTimer = false,
  canReturnToStage = false,
  onReturnToStage,
  partProgressLabel,
  hasTraceImage = false,
  isTraceImageLoading = false,
  traceImageError = null,
  onSelectTraceFile,
  onClearTraceImage,
}: SessionHeaderProps) {
  const remainingSec = Math.ceil(remainingMs / 1000);
  const isUrgent = phase === "drawing" && remainingMs <= 5000;
  const showDrawingControls = !hideTimer && phase !== "finished";

  return (
    <header
      aria-label={
        isFreeCanvas ? "フリーキャンバスヘッダー" : "白紙ページヘッダー"
      }
      className="shrink-0 border-b border-[#E6DDD0]/80 pb-2.5"
    >
      {/* 1行目: 戻る・タイトル・完了/秒数 */}
      <div className="flex min-h-8 items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {showHomeLink &&
            (onBackToPages ? (
              <button
                type="button"
                onClick={onBackToPages}
                aria-label="ページへ戻る"
                title="ページへ戻る"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EFE7DA]/80 text-[#5E5348] transition hover:bg-[#E7DAC7] active:scale-95"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="m15 18-6-6 6-6" />
                </svg>
              </button>
            ) : (
              <Link
                href="/"
                aria-label="本棚へ戻る"
                title="本棚へ戻る"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EFE7DA]/80 text-[#5E5348] transition hover:bg-[#E7DAC7] active:scale-95"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="m15 18-6-6 6-6" />
                </svg>
              </Link>
            ))}

          <h1
            className="min-w-0 truncate text-base font-bold tracking-tight text-[#3D352E] sm:text-lg"
            title={roomName}
          >
            {roomName}
          </h1>
        </div>

        {showDrawingControls && (
          <div className="flex shrink-0 items-center gap-1.5">
            {canReturnToStage && onReturnToStage && phase === "waiting" && (
              <button
                type="button"
                onClick={onReturnToStage}
                className="rounded-full bg-[#EFE7DA]/85 px-2.5 py-1 text-xs font-bold text-[#5E5348] transition hover:bg-[#E7DAC7] active:scale-95"
              >
                ← 台紙へ
              </button>
            )}

            {partProgressLabel && (
              <span className="rounded-full bg-[#EFE7DA]/70 px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#7A6D60]">
                {partProgressLabel}
              </span>
            )}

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
              className={`flex min-w-[3.25rem] items-baseline justify-center gap-0.5 rounded-full px-2.5 py-1 font-bold tabular-nums transition-colors ${
                isUrgent
                  ? "animate-pulse bg-[#FCEAE3] text-[#C45230]"
                  : "bg-[#EFE7DA]/90 text-[#3D352E]"
              }`}
            >
              <span className="text-sm leading-none sm:text-base">
                {remainingSec}
              </span>
              <span className="text-[10px] font-medium text-[#7A6D60]">秒</span>
            </div>
          </div>
        )}
      </div>

      {/* 2行目: 下絵コントロール（描画待機中・描画中のみ） */}
      {showDrawingControls && onSelectTraceFile && onClearTraceImage && (
        <div className="mt-1.5 flex min-h-7 items-center">
          <TraceImageControls
            hasTraceImage={hasTraceImage}
            isLoading={isTraceImageLoading}
            canSelect={phase === "waiting"}
            canClear
            onSelectFile={onSelectTraceFile}
            onClear={onClearTraceImage}
          />
        </div>
      )}

      {traceImageError && showDrawingControls && (
        <p role="alert" className="mt-1 text-[11px] font-bold text-[#A54428]">
          {traceImageError}
        </p>
      )}
    </header>
  );
}
