"use client";

import { MAX_PAGE_PARTS } from "@/constants/drawing";
import type { PlaybackStatus } from "@/types/drawing";

interface ResultPanelProps {
  hasAnyStrokes: boolean;
  playbackStatus: PlaybackStatus;
  onTogglePlayback: () => void;
  onReplay: () => void;
  onReset: () => void;
  partCount?: number;
  maxParts?: number;
  onAddPart?: () => void;
  isSharedRoom?: boolean;
  isSubmitting?: boolean;
  submitError?: { message: string; hint?: string } | null;
  onSubmitPage?: () => void;
  onOpenBatchPost?: () => void;
  batchSuccessCount?: number;
  batchErrorCount?: number;
  onOpenShare?: () => void;
}

/**
 * 終了フェーズ（finished）専用のミニマルな紙面下部パネル。
 * 投稿（共有／一括）・軌跡再生・シェア・描き直しのみをシンプルに配置する。
 */
export function ResultPanel({
  hasAnyStrokes,
  playbackStatus,
  onTogglePlayback,
  onReplay,
  onReset,
  partCount = 1,
  maxParts = MAX_PAGE_PARTS,
  onAddPart,
  isSharedRoom = false,
  isSubmitting = false,
  submitError = null,
  onSubmitPage,
  onOpenBatchPost,
  batchSuccessCount = 0,
  batchErrorCount = 0,
  onOpenShare,
}: ResultPanelProps) {
  const canAddMorePart = Boolean(
    onAddPart && hasAnyStrokes && partCount < maxParts,
  );
  let playbackLabel = "再生";
  if (playbackStatus === "playing") {
    playbackLabel = "一時停止";
  } else if (playbackStatus === "paused") {
    playbackLabel = "再開";
  }

  let batchButtonLabel = "ルームに投稿";
  if (batchErrorCount > 0) {
    batchButtonLabel = "失敗分を再試行";
  } else if (batchSuccessCount > 0) {
    batchButtonLabel = "他のルームにも投稿";
  }

  return (
    <section
      aria-label="お絵描きリザルト"
      className="mt-auto flex shrink-0 flex-col gap-2.5 border-t border-[#E6DDD0]/80 pt-3"
    >
      {/* 主アクション: 追加で描く + ルームへ投稿 */}
      {isSharedRoom && onSubmitPage && (
        <div className="space-y-2">
          <div className={canAddMorePart ? "flex items-center gap-2" : ""}>
            {canAddMorePart && onAddPart && (
              <button
                type="button"
                onClick={onAddPart}
                disabled={isSubmitting}
                className="inline-flex shrink-0 items-center justify-center gap-1 rounded-full bg-[#EFE7DA] px-4 py-2.5 text-xs font-bold text-[#4D433A] transition hover:bg-[#E7DAC7] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45 sm:text-sm"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-3.5 w-3.5 shrink-0"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 5v14" />
                  <path d="M5 12h14" />
                </svg>
                <span>
                  追加 ({partCount}/{maxParts})
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onSubmitPage}
              disabled={!hasAnyStrokes || isSubmitting}
              className={`inline-flex min-w-0 items-center justify-center rounded-full bg-[#D97757] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#C96747] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45 ${
                canAddMorePart ? "flex-1" : "w-full"
              }`}
            >
              {isSubmitting
                ? "投稿中..."
                : submitError
                  ? "もう一度投稿"
                  : "投稿する"}
            </button>
          </div>

          {submitError && (
            <div
              role="alert"
              className="rounded-xl bg-[#F6E5DD] px-3 py-2 text-xs text-[#A54428]"
            >
              <p className="font-bold">{submitError.message}</p>
              {submitError.hint && (
                <p className="mt-0.5 text-[11px] text-[#8E4934]">
                  {submitError.hint}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {!isSharedRoom && onOpenBatchPost && (
        <div className="space-y-1.5">
          <div className={canAddMorePart ? "flex items-center gap-2" : ""}>
            {canAddMorePart && onAddPart && (
              <button
                type="button"
                onClick={onAddPart}
                disabled={isSubmitting}
                className="inline-flex shrink-0 items-center justify-center gap-1 rounded-full bg-[#EFE7DA] px-4 py-2.5 text-xs font-bold text-[#4D433A] transition hover:bg-[#E7DAC7] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45 sm:text-sm"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-3.5 w-3.5 shrink-0"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 5v14" />
                  <path d="M5 12h14" />
                </svg>
                <span>
                  追加 ({partCount}/{maxParts})
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenBatchPost}
              disabled={!hasAnyStrokes}
              className={`inline-flex min-w-0 items-center justify-center rounded-full bg-[#D97757] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#C96747] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45 ${
                canAddMorePart ? "flex-1" : "w-full"
              }`}
            >
              {batchButtonLabel}
            </button>
          </div>

          {(batchSuccessCount > 0 || batchErrorCount > 0) && (
            <p className="text-center text-[11px] font-medium text-[#7A6D60]">
              {batchErrorCount > 0
                ? `${batchSuccessCount}件投稿 · ${batchErrorCount}件失敗`
                : `${batchSuccessCount}件のルームに投稿済み`}
            </p>
          )}
        </div>
      )}

      {/* 副アクション: 再生・シェア・描き直す */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onTogglePlayback}
          disabled={!hasAnyStrokes}
          className={`flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm ${
            playbackStatus === "playing"
              ? "bg-[#DCE8F2] text-[#35546E] hover:bg-[#CFE0EE]"
              : "bg-[#E6EEF4]/90 text-[#3F5F7B] hover:bg-[#D8E6F1]"
          }`}
        >
          {playbackStatus === "playing" ? (
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4 shrink-0 fill-current"
              aria-hidden="true"
            >
              <rect x="6" y="5" width="4" height="14" rx="1" />
              <rect x="14" y="5" width="4" height="14" rx="1" />
            </svg>
          ) : playbackStatus === "completed" ? (
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
              <path d="M3 3v5h5" />
            </svg>
          ) : (
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4 shrink-0 fill-current"
              aria-hidden="true"
            >
              <path d="M8 5v14l11-7z" />
            </svg>
          )}
          <span>{playbackLabel}</span>
        </button>

        {playbackStatus === "paused" && (
          <button
            type="button"
            onClick={onReplay}
            className="shrink-0 rounded-full bg-[#EFE7DA]/85 px-3 py-2 text-xs font-bold text-[#3F5F7B] transition hover:bg-[#E7DAC7] active:scale-95 sm:text-sm"
          >
            最初から
          </button>
        )}

        {onOpenShare && (
          <button
            type="button"
            onClick={onOpenShare}
            disabled={!hasAnyStrokes || isSubmitting}
            className="flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#E9F0E6] px-3 py-2 text-xs font-bold text-[#3E5E42] transition hover:bg-[#DCE8D8] active:scale-95 disabled:cursor-not-allowed disabled:opacity-45 sm:text-sm"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
              <polyline points="16 6 12 2 8 6" />
              <line x1="12" x2="12" y1="2" y2="15" />
            </svg>
            <span>シェア</span>
          </button>
        )}

        <button
          type="button"
          onClick={onReset}
          disabled={isSubmitting}
          className="flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#F5E4DC]/90 px-3 py-2 text-xs font-bold text-[#A55237] transition hover:bg-[#EED5C9] active:scale-95 disabled:opacity-50 sm:text-sm"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-4 w-4 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
            <path d="M3 3v5h5" />
          </svg>
          <span>描き直す</span>
        </button>
      </div>
    </section>
  );
}
