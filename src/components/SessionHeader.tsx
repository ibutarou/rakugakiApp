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
      <div className="flex items-center justify-between gap-2">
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

      {/* 2行目: お題バー（描画開始前のみ再抽選可能） */}
      <div className="mt-1.5 flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <span className="shrink-0 rounded-full bg-[#EFE7DA] px-2 py-0.5 text-[10px] font-bold text-[#6E6256]">
            お題
          </span>
          <p
            className="min-w-0 flex-1 truncate text-xs font-bold text-[#3D352E] sm:text-sm"
            title={promptText}
          >
            {promptText}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {phase === "waiting" && onRerollPrompt ? (
            <button
              type="button"
              onClick={onRerollPrompt}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#EFE7DA]/85 px-2.5 py-1 text-[11px] font-bold text-[#5E5348] transition hover:bg-[#E7DAC7] active:scale-95"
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
          ) : (
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold sm:hidden ${badgeClass}`}
            >
              {badgeLabel}
            </span>
          )}
        </div>
      </div>
    </header>
  );
}
