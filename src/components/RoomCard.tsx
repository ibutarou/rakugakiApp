"use client";

import Link from "next/link";
import type { RoomSummary } from "@/types/room";

interface RoomCardProps {
  room: RoomSummary;
  index: number;
}

function formatTtlLabel(ttlHours: number): string {
  if (ttlHours >= 24 && ttlHours % 24 === 0) {
    return `${ttlHours / 24}日間で消える`;
  }
  return `${ttlHours}時間で消える`;
}

/**
 * ホーム画面（もくじ）に表示する共有ルーム1件分のコンパクトな目次行。
 * タップするとそのルームコードの1ページ閲覧画面へ遷移する。
 */
export function RoomCard({ room, index }: RoomCardProps) {
  const chapterNumber = String(index + 1).padStart(2, "0");

  return (
    <Link
      href={`/room/${encodeURIComponent(room.code)}`}
      className="group flex items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-[#EFE7DA]/75 active:bg-[#E9DEC9]/80"
    >
      {/* 目次番号 */}
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EFE6D8] text-xs font-bold tabular-nums text-[#6E6256]">
        {chapterNumber}
      </span>

      {/* ルームタイトル・コード・ページ数・説明 */}
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <h3 className="min-w-0 truncate text-sm font-bold text-[#3D352E]">
            {room.name}
          </h3>
          <span className="shrink-0 text-[10px] font-bold tracking-wider text-[#8C7148]">
            #{room.code}
          </span>
        </div>

        <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[11px] text-[#7A6D60]">
          <span className="shrink-0 font-medium text-[#4E6E52]">
            {room.activePageCount}ページ
          </span>
          <span aria-hidden="true" className="shrink-0 text-[#C4B7A6]">
            ·
          </span>
          <span className="shrink-0">{formatTtlLabel(room.ttlHours)}</span>
          {room.description && (
            <>
              <span aria-hidden="true" className="shrink-0 text-[#C4B7A6]">
                ·
              </span>
              <span className="min-w-0 truncate text-[#8A7B6D]">
                {room.description}
              </span>
            </>
          )}
        </div>
      </div>

      {/* ひらく矢印 */}
      <svg
        viewBox="0 0 24 24"
        className="h-4 w-4 shrink-0 text-[#A89A8B] transition group-hover:translate-x-0.5 group-hover:text-[#D97757]"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="m9 18 6-6-6-6" />
      </svg>
    </Link>
  );
}
