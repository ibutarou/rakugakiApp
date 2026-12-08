"use client";

import Link from "next/link";
import { formatPostedAgo, formatShortDate } from "@/lib/timeFormat";
import type { RoomSummary } from "@/types/room";

interface RoomCardProps {
  room: RoomSummary;
  isRecent?: boolean;
  referenceNowMs?: number;
  onRequestLeave?: (room: RoomSummary) => void;
}

interface BookTheme {
  spineClass: string;
  grooveClass: string;
  coverClass: string;
  codeClass: string;
  pageBadgeClass: string;
  emptyBadgeClass: string;
  bookmarkClass: string;
}

const BOOK_THEMES: readonly BookTheme[] = [
  // テラコッタ
  {
    spineClass: "bg-[#C96B4B]",
    grooveClass: "border-[#B05739]/40",
    coverClass:
      "border-[#E2C2B3] bg-gradient-to-br from-[#FFF9F5] via-[#FDF3EC] to-[#F7E7DC]",
    codeClass: "text-[#A75235]",
    pageBadgeClass: "bg-[#D97757]/15 text-[#A74E31]",
    emptyBadgeClass: "bg-[#EFE3DA] text-[#846E60]",
    bookmarkClass: "bg-[#D97757]",
  },
  // セージグリーン
  {
    spineClass: "bg-[#5D8062]",
    grooveClass: "border-[#4A6A4F]/40",
    coverClass:
      "border-[#C6D8C5] bg-gradient-to-br from-[#FAFDF9] via-[#F2F7F1] to-[#E6EFE5]",
    codeClass: "text-[#48684C]",
    pageBadgeClass: "bg-[#5D8062]/15 text-[#3F5F44]",
    emptyBadgeClass: "bg-[#E7EEE6] text-[#667867]",
    bookmarkClass: "bg-[#D97757]",
  },
  // スレートブルー
  {
    spineClass: "bg-[#5B7F9E]",
    grooveClass: "border-[#486884]/40",
    coverClass:
      "border-[#C5D5E3] bg-gradient-to-br from-[#FAFCFE] via-[#F1F6FA] to-[#E4EEF5]",
    codeClass: "text-[#466886]",
    pageBadgeClass: "bg-[#5B7F9E]/15 text-[#3E5E7B]",
    emptyBadgeClass: "bg-[#E6EEF4] text-[#647687]",
    bookmarkClass: "bg-[#D97757]",
  },
  // オーカー（からし）
  {
    spineClass: "bg-[#BD8E4A]",
    grooveClass: "border-[#9F7538]/40",
    coverClass:
      "border-[#E3D2B3] bg-gradient-to-br from-[#FFFDF7] via-[#FBF5E8] to-[#F4E9D2]",
    codeClass: "text-[#8B652D]",
    pageBadgeClass: "bg-[#BD8E4A]/18 text-[#7C5924]",
    emptyBadgeClass: "bg-[#EFE6D4] text-[#7D6C52]",
    bookmarkClass: "bg-[#D97757]",
  },
  // モーヴ
  {
    spineClass: "bg-[#8A6D8D]",
    grooveClass: "border-[#725775]/40",
    coverClass:
      "border-[#D8C8DB] bg-gradient-to-br from-[#FDFBFD] via-[#F6F1F7] to-[#ECE3EE]",
    codeClass: "text-[#6D5270]",
    pageBadgeClass: "bg-[#8A6D8D]/15 text-[#5F4662]",
    emptyBadgeClass: "bg-[#EDE6EF] text-[#78687B]",
    bookmarkClass: "bg-[#D97757]",
  },
  // ココア
  {
    spineClass: "bg-[#8E7058]",
    grooveClass: "border-[#745944]/40",
    coverClass:
      "border-[#DBCBB9] bg-gradient-to-br from-[#FFFDF9] via-[#F8F2EA] to-[#EFE5D7]",
    codeClass: "text-[#735843]",
    pageBadgeClass: "bg-[#8E7058]/15 text-[#644B37]",
    emptyBadgeClass: "bg-[#EDE4D8] text-[#7A6B5C]",
    bookmarkClass: "bg-[#D97757]",
  },
] as const;

function pickBookTheme(code: string): BookTheme {
  let hash = 0;
  for (let i = 0; i < code.length; i += 1) {
    hash = (hash * 31 + code.charCodeAt(i)) >>> 0;
  }
  return BOOK_THEMES[hash % BOOK_THEMES.length];
}

/**
 * 本棚の1冊として表示する共有ルーム（絵本）カード。
 * タップするとそのルームの閲覧・お絵描き画面へ遷移する。
 */
export function RoomCard({
  room,
  isRecent = false,
  referenceNowMs,
  onRequestLeave,
}: RoomCardProps) {
  const theme = pickBookTheme(room.code);
  const hasPages = room.activePageCount > 0;
  const pageLabel = hasPages ? `${room.activePageCount}p` : "白紙";

  const activityIso = room.latestPageAt ?? room.updatedAt ?? room.createdAt;
  const safeNowMs =
    typeof referenceNowMs === "number" && Number.isFinite(referenceNowMs)
      ? referenceNowMs
      : Date.parse(room.updatedAt ?? room.createdAt);

  const activityLabel = hasPages
    ? formatPostedAgo(activityIso, safeNowMs) || "更新あり"
    : "まだ白紙";
  const dateLabel = hasPages
    ? `最終 ${formatShortDate(activityIso, safeNowMs)}`
    : `作成 ${formatShortDate(room.createdAt, safeNowMs)}`;

  const accessibleLabel = `${room.name}（コード ${room.code}）、${
    hasPages ? `${room.activePageCount}ページ` : "白紙"
  }、${activityLabel}、${dateLabel}${isRecent ? "、最近ひらいた本" : ""}`;

  return (
    <div className="group relative w-full">
      <Link
        href={`/room/${encodeURIComponent(room.code)}`}
        aria-label={accessibleLabel}
        className="block w-full focus-visible:outline-none"
      >
        {/* 本のシルエット本体（右・下端にページ小口の厚み） */}
        <article
          className={`relative flex min-h-[11.75rem] w-full overflow-hidden rounded-r-xl rounded-l-[5px] border transition duration-150 sm:min-h-[12.5rem] ${theme.coverClass} shadow-[2px_3px_0_rgba(122,102,80,0.16),0_6px_12px_-4px_rgba(61,53,46,0.18)] group-hover:-translate-y-1 group-hover:shadow-[3px_5px_0_rgba(122,102,80,0.2),0_10px_16px_-4px_rgba(61,53,46,0.22)] group-active:translate-y-0 group-active:scale-[0.98] group-focus-visible:ring-2 group-focus-visible:ring-[#D97757]`}
        >
        {/* 左端の背表紙帯 */}
        <span
          aria-hidden="true"
          className={`w-3 shrink-0 border-r ${theme.spineClass} ${theme.grooveClass}`}
        />

        {/* 右端のページ束（小口）ライン */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-1.5 right-0 w-[3px] border-l border-[#DFD3C2]/70 bg-[#FAF6EE]/85"
        />

        {/* 最近ひらいた／投稿した本のしおりリボン */}
        {isRecent && (
          <span
            aria-hidden="true"
            title="最近ひらいた本"
            className={`absolute top-0 right-3.5 h-4 w-2.5 rounded-b-[2px] ${theme.bookmarkClass} shadow-xs`}
          />
        )}

        {/* 表紙コンテンツ（3段構成） */}
        <div className="flex min-w-0 flex-1 flex-col p-2.5 pr-3 sm:p-3 sm:pr-3.5">
          {/* 上段: ルーム識別子 & ページ数バッジ */}
          <div
            className={`flex items-center justify-between gap-1.5 ${
              isRecent ? "pr-3" : ""
            }`}
          >
            <span
              className={`truncate font-mono text-[10px] font-bold tracking-wider ${theme.codeClass}`}
            >
              #{room.code}
            </span>
            <span
              className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                hasPages ? theme.pageBadgeClass : theme.emptyBadgeClass
              }`}
            >
              {pageLabel}
            </span>
          </div>

          {/* 中段: 本のタイトル & ひとことメモ */}
          <div className="mt-2 min-w-0">
            <h3 className="line-clamp-2 break-words text-[13px] leading-snug font-bold text-[#3D352E] sm:text-sm">
              {room.name}
            </h3>
            {room.description && (
              <p className="mt-1 line-clamp-1 break-words text-[10px] leading-tight text-[#7A6D60] sm:text-[11px]">
                {room.description}
              </p>
            )}
          </div>

          {/* 下段: 更新状況 & 更新日／作成日 */}
          <div
            className={`mt-auto border-t border-[#E6DAC9]/75 pt-1.5 text-[10px] text-[#7A6D60] ${
              onRequestLeave ? "pr-7" : ""
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span
                className={`truncate font-medium ${
                  hasPages ? "text-[#4E6E52]" : "text-[#8A7B6D]"
                }`}
              >
                {activityLabel}
              </span>
            </div>
            <div className="mt-0.5 flex items-center gap-1 text-[#8A7B6D]">
              <svg
                viewBox="0 0 24 24"
                className="h-2.5 w-2.5 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="3" y="4" width="18" height="18" rx="2" />
                <path d="M16 2v4" />
                <path d="M8 2v4" />
                <path d="M3 10h18" />
              </svg>
              <span className="truncate tabular-nums">{dateLabel}</span>
            </div>
          </div>
        </div>
      </article>
    </Link>

      {onRequestLeave && (
        <button
          type="button"
          onClick={() => onRequestLeave(room)}
          aria-label={`${room.name}から退出`}
          title="このルームから退出"
          className="absolute right-2.5 bottom-2 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-[#FFFDF9]/90 text-[#8A7B6D] ring-1 ring-[#E2D6C5] transition hover:bg-[#F6E5DD] hover:text-[#A54428] active:scale-95"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-3.5 w-3.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" x2="9" y1="12" y2="12" />
          </svg>
        </button>
      )}
    </div>
  );
}
