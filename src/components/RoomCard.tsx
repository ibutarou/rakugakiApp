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
 * ホーム画面（もくじ）に表示する共有ルーム1件分の目次項目。
 * タップするとそのルームコードの1ページ閲覧画面へ遷移する。
 */
export function RoomCard({ room, index }: RoomCardProps) {
  const chapterNumber = String(index + 1).padStart(2, "0");

  return (
    <Link
      href={`/room/${encodeURIComponent(room.code)}`}
      className="group flex items-center gap-3 rounded-2xl px-2 py-3.5 transition hover:bg-[#FAF6F0] active:scale-[0.99] sm:gap-4 sm:px-3"
    >
      {/* 目次番号 */}
      <span className="shrink-0 rounded-xl border border-[#E3D9CA] bg-[#FAF6F0] px-2.5 py-1 text-xs font-bold tabular-nums text-[#6E6256]">
        {chapterNumber}
      </span>

      {/* ルームタイトル・コード・ページ数・説明 */}
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <h3 className="truncate text-sm font-bold text-[#3D352E] sm:text-base">
            {room.name}
          </h3>
          <span className="shrink-0 rounded-full border border-[#E3D3B8] bg-[#F7EFE1] px-2 py-0.5 text-[10px] font-bold tracking-wider text-[#806238]">
            コード: {room.code}
          </span>
          <span className="shrink-0 rounded-full border border-[#C9DBC4] bg-[#E9F0E6] px-2 py-0.5 text-[10px] font-bold text-[#4E6E52]">
            {room.activePageCount}ページ
          </span>
          <span className="shrink-0 rounded-full border border-[#E0D5C3] bg-[#EFE7DA] px-2 py-0.5 text-[10px] font-bold text-[#6E6256]">
            {formatTtlLabel(room.ttlHours)}
          </span>
        </div>

        {room.description && (
          <p className="line-clamp-2 text-xs leading-relaxed text-[#7A6D60]">
            {room.description}
          </p>
        )}
      </div>

      {/* ひらく導線 */}
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#E0D5C3] bg-[#FFFDF9] px-3 py-1.5 text-xs font-bold text-[#5E5348] transition group-hover:border-[#D97757] group-hover:bg-[#D97757] group-hover:text-white">
        <span>ひらく</span>
        <svg
          viewBox="0 0 24 24"
          className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m9 18 6-6-6-6" />
        </svg>
      </span>
    </Link>
  );
}
