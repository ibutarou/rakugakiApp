"use client";

import Link from "next/link";
import { DEFAULT_AUTHOR_NAME } from "@/constants/rooms";
import type { PlaybackSpeed, PlaybackStatus } from "@/types/drawing";

const PLAYBACK_SPEEDS: PlaybackSpeed[] = [1, 2, 3];

interface ResultPanelProps {
  promptText: string;
  strokeCount: number;
  hasAnyStrokes: boolean;
  playbackStatus: PlaybackStatus;
  playbackSpeed: PlaybackSpeed;
  playbackProgress: number;
  onTogglePlayback: () => void;
  onReplay: () => void;
  onSelectSpeed: (speed: PlaybackSpeed) => void;
  onReset: () => void;
  isSharedRoom?: boolean;
  authorName?: string;
  onChangeAuthorName?: (name: string) => void;
  isSubmitting?: boolean;
  submitError?: { message: string; hint?: string } | null;
  onSubmitPage?: () => void;
  onBackToPages?: () => void;
  hideFooterNav?: boolean;
}

/**
 * 終了フェーズ（finished）専用の紙面下部パネル。
 * ランダムお題のふりかえり、軌跡再生コントロール、共有ルームへの投稿／もくじ戻りを提供する。
 */
export function ResultPanel({
  promptText,
  strokeCount,
  hasAnyStrokes,
  playbackStatus,
  playbackSpeed,
  playbackProgress,
  onTogglePlayback,
  onReplay,
  onSelectSpeed,
  onReset,
  isSharedRoom = false,
  authorName = "",
  onChangeAuthorName,
  isSubmitting = false,
  submitError = null,
  onSubmitPage,
  onBackToPages,
  hideFooterNav = false,
}: ResultPanelProps) {
  const isPlaybackActive =
    playbackStatus === "playing" || playbackStatus === "paused";
  let playbackLabel = "軌跡を再生";
  if (playbackStatus === "playing") {
    playbackLabel = "一時停止";
  } else if (playbackStatus === "paused") {
    playbackLabel = "再開";
  } else if (playbackStatus === "completed") {
    playbackLabel = "もう一度再生";
  }

  return (
    <section
      aria-label="お絵描きリザルト"
      className="mt-auto flex shrink-0 flex-col gap-2 border-t border-[#E6DDD0] pt-2.5"
    >
      {/* 上段: お題のふりかえり＋再生速度 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <span className="shrink-0 rounded-full bg-[#EFE7DA] px-2 py-0.5 text-[10px] font-bold text-[#6E6256]">
            お題
          </span>
          <p
            className="min-w-0 truncate text-xs font-bold text-[#3D352E] sm:text-sm"
            title={promptText}
          >
            {promptText}
          </p>
          <span className="shrink-0 rounded-full bg-[#EFE7DA]/75 px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#7A6D60]">
            あなた {strokeCount}画
          </span>
        </div>

        {hasAnyStrokes && (
          <div
            role="group"
            aria-label="再生速度"
            className="flex items-center gap-0.5 rounded-full bg-[#EDF3F8]/90 p-0.5"
          >
            {PLAYBACK_SPEEDS.map((spd) => {
              const isSelected = playbackSpeed === spd;
              return (
                <button
                  key={spd}
                  type="button"
                  onClick={() => onSelectSpeed(spd)}
                  aria-pressed={isSelected}
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold transition ${
                    isSelected
                      ? "bg-[#6A8EAE] text-white"
                      : "text-[#4C6D8A] hover:bg-[#DCE7F1]"
                  }`}
                >
                  {spd}x
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 再生中・一時停止中の同期プログレスバー */}
      {isPlaybackActive && (
        <div className="flex items-center gap-2 rounded-full bg-[#EDF3F8]/90 px-3 py-1">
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

      {/* 共有ルーム投稿パネル（アカウント不要・ニックネーム任意） */}
      {isSharedRoom && onSubmitPage && (
        <div className="space-y-2 rounded-2xl bg-[#EFE7DA]/65 p-2.5">
          <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center">
            <label
              htmlFor="result-author-name"
              className="shrink-0 text-xs font-bold text-[#6E6256]"
            >
              ニックネーム
            </label>
            <input
              id="result-author-name"
              type="text"
              maxLength={24}
              value={authorName}
              onChange={(e) => onChangeAuthorName?.(e.target.value)}
              disabled={isSubmitting}
              placeholder={`${DEFAULT_AUTHOR_NAME}（未入力でもOK）`}
              className="min-w-0 flex-1 rounded-xl bg-[#FFFDF9]/90 px-3 py-1.5 text-xs font-medium text-[#3D352E] placeholder:text-[#A89A8B] focus:outline-none focus:ring-2 focus:ring-[#D97757]/50 disabled:opacity-60 sm:text-sm"
            />
            <button
              type="button"
              onClick={onSubmitPage}
              disabled={!hasAnyStrokes || isSubmitting}
              className="inline-flex shrink-0 items-center justify-center rounded-full bg-[#D97757] px-4 py-1.5 text-xs font-bold text-white transition hover:bg-[#C96747] active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
            >
              {isSubmitting
                ? "保存中...（初回は数秒かかることがあります）"
                : submitError
                  ? "もう一度投稿する"
                  : "ルームに投稿する"}
            </button>
          </div>

          {!hasAnyStrokes && (
            <p className="text-[11px] font-medium text-[#8A7B6D]">
              ※ 1本以上線を描くとルームへ投稿できます
            </p>
          )}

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

      {/* 中段: 軌跡再生コントロール＆もう1回描く */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onTogglePlayback}
          disabled={!hasAnyStrokes}
          className={`flex min-w-[8rem] flex-1 items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm ${
            playbackStatus === "playing"
              ? "bg-[#DCE8F2] text-[#35546E] hover:bg-[#CFE0EE]"
              : "bg-[#E6EEF4]/90 text-[#3F5F7B] hover:bg-[#D8E6F1]"
          }`}
        >
          {playbackStatus === "playing" ? (
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4 fill-current"
              aria-hidden="true"
            >
              <rect x="6" y="5" width="4" height="14" rx="1" />
              <rect x="14" y="5" width="4" height="14" rx="1" />
            </svg>
          ) : playbackStatus === "completed" ? (
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4"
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
              className="h-4 w-4 fill-current"
              aria-hidden="true"
            >
              <path d="M8 5v14l11-7z" />
            </svg>
          )}
          {playbackLabel}
        </button>

        {playbackStatus === "paused" && (
          <button
            type="button"
            onClick={onReplay}
            className="rounded-full bg-[#EFE7DA]/85 px-3.5 py-2 text-xs font-bold text-[#3F5F7B] transition hover:bg-[#E7DAC7] active:scale-95 sm:text-sm"
          >
            最初から
          </button>
        )}

        <button
          type="button"
          onClick={onReset}
          disabled={isSubmitting}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#F5E4DC]/90 px-4 py-2 text-xs font-bold text-[#A55237] transition hover:bg-[#EED5C9] active:scale-95 disabled:opacity-50 sm:text-sm"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-4 w-4"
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
          もう1回描く
        </button>
      </div>

      {/* 下段: ページ一覧へ戻る／もくじ（ホーム）へ戻る導線 */}
      {!hideFooterNav && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EAE0D0] pt-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {onBackToPages && (
              <button
                type="button"
                onClick={onBackToPages}
                className="inline-flex items-center gap-1 rounded-full bg-[#EFE7DA]/85 px-3 py-1 text-xs font-bold text-[#5E5348] transition hover:bg-[#E7DAC7] active:scale-95"
              >
                <span>みんなのページへ</span>
              </button>
            )}
            <Link
              href="/"
              className="inline-flex items-center gap-1 rounded-full bg-[#EFE7DA]/85 px-3 py-1 text-xs font-bold text-[#5E5348] transition hover:bg-[#E7DAC7] active:scale-95"
            >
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
                <path d="m15 18-6-6 6-6" />
              </svg>
              もくじへ戻る
            </Link>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden text-[11px] text-[#8A7B6D] sm:inline">
              動画書き出しは今後のステップで対応予定
            </span>
            <button
              type="button"
              disabled
              className="shrink-0 cursor-not-allowed rounded-full bg-[#EFE7DA]/60 px-3 py-1 text-[11px] font-bold text-[#9C8E7F]"
            >
              動画書き出し（準備中）
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
