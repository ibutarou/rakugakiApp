"use client";

import Link from "next/link";
import type { PlaybackStatus, SessionPhase } from "@/types/drawing";

interface SessionHeaderProps {
  phase: SessionPhase;
  remainingMs: number;
  playbackStatus: PlaybackStatus;
  promptText: string;
  onFinishEarly: () => void;
  onRerollPrompt?: () => void;
  onBackToPages?: () => void;
  roomName?: string;
  isFreeCanvas?: boolean;
  showHomeLink?: boolean;
}

export function SessionHeader({
  phase,
  remainingMs,
  playbackStatus,
  promptText,
  onFinishEarly,
  onRerollPrompt,
  onBackToPages,
  roomName = "らくがきタイマー",
  isFreeCanvas = false,
  showHomeLink = true,
}: SessionHeaderProps) {
  const remainingSec = Math.ceil(remainingMs / 1000);
  const isUrgent = phase === "drawing" && remainingMs <= 5000;

  let badgeLabel = "描き始め待ち";
  let badgeClass = "bg-[#EFE7DA] text-[#6E6256] border-[#E0D5C3]";

  if (phase === "drawing") {
    badgeLabel = "お絵描き中";
    badgeClass = "bg-[#E9F0E6] text-[#4E6E52] border-[#C9DBC4]";
  } else if (phase === "finished") {
    if (playbackStatus === "playing") {
      badgeLabel = "軌跡を再生中";
      badgeClass = "bg-[#E6EEF4] text-[#4C6D8A] border-[#C4D6E5]";
    } else if (playbackStatus === "paused") {
      badgeLabel = "再生一時停止";
      badgeClass = "bg-[#EFE7DA] text-[#6E6256] border-[#E0D5C3]";
    } else {
      badgeLabel = "描き終わり";
      badgeClass = "bg-[#FAE8E0] text-[#B85B3C] border-[#F0C8B8]";
    }
  }

  return (
    <header className="flex flex-col gap-2.5 rounded-3xl border-2 border-[#E6DDD0] bg-[#FFFDF9] px-4 py-3 shadow-[0_6px_20px_-6px_rgba(92,75,56,0.12)] sm:px-5">
      {showHomeLink && (
        <div className="flex items-center justify-between gap-2 border-b border-[#EFE7DA] pb-2">
          {onBackToPages ? (
            <button
              type="button"
              onClick={onBackToPages}
              className="inline-flex items-center gap-1 rounded-full border border-[#E0D5C3] bg-[#FAF6F0] px-3 py-1 text-xs font-bold text-[#6E6256] transition hover:bg-[#F1E9DC] active:scale-95"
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
              className="inline-flex items-center gap-1 rounded-full border border-[#E0D5C3] bg-[#FAF6F0] px-3 py-1 text-xs font-bold text-[#6E6256] transition hover:bg-[#F1E9DC] active:scale-95"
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
          )}

          <span className="inline-flex items-center gap-1 rounded-full border border-[#E6DDD0] bg-[#FAF6F0] px-2.5 py-0.5 text-[11px] font-bold text-[#6E6256]">
            {isFreeCanvas ? "フリーキャンバス" : "自分の白紙ページ"}
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#F5E8D7] text-[#B86948]"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4Z" />
            </svg>
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold tracking-tight text-[#3D352E] sm:text-lg">
              {roomName}
            </h1>
            <span
              className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium ${badgeClass}`}
            >
              {badgeLabel}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {phase === "drawing" && (
            <button
              type="button"
              onClick={onFinishEarly}
              className="rounded-full border border-[#E0D5C3] bg-[#FAF6F0] px-3 py-1.5 text-xs font-medium text-[#6E6256] transition hover:bg-[#F1E9DC] active:scale-95"
            >
              描き終える
            </button>
          )}

          <div
            aria-live="polite"
            className={`flex min-w-[5rem] items-center justify-center gap-1 rounded-2xl border-2 px-3 py-1.5 font-bold tabular-nums transition-colors ${
              isUrgent
                ? "animate-pulse border-[#E38D6D] bg-[#FCEAE3] text-[#C45230]"
                : "border-[#E6DDD0] bg-[#FAF6F0] text-[#3D352E]"
            }`}
          >
            <span className="text-xl leading-none sm:text-2xl">
              {remainingSec}
            </span>
            <span className="text-xs font-medium text-[#7A6D60]">秒</span>
          </div>
        </div>
      </div>

      {/* お題バー（ランダム選出・描画開始前のみ再抽選可能） */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EFE7DA] pt-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="shrink-0 rounded-full border border-[#E0D5C3] bg-[#FAF6F0] px-2.5 py-0.5 text-[11px] font-bold text-[#6E6256]">
            お題
          </span>
          <p className="min-w-0 truncate text-xs font-bold text-[#3D352E] sm:text-sm">
            {promptText}
          </p>
        </div>

        {phase === "waiting" && onRerollPrompt && (
          <button
            type="button"
            onClick={onRerollPrompt}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#E0D5C3] bg-[#FAF6F0] px-2.5 py-1 text-[11px] font-bold text-[#6E6256] transition hover:bg-[#F1E9DC] active:scale-95"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-3 w-3"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M2 18h1.4c1.3 0 2.5-.6 3.3-1.7l6.1-8.6c.7-1.1 2-1.7 3.3-1.7H22" />
              <path d="m18 2 4 4-4 4" />
              <path d="M2 6h1.9c1.5 0 2.9.9 3.6 2.2" />
              <path d="M22 18h-5.9c-1.3 0-2.6-.7-3.3-1.8l-.5-.8" />
              <path d="m18 14 4 4-4 4" />
            </svg>
            別のお題
          </button>
        )}
      </div>
    </header>
  );
}
