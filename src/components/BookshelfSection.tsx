"use client";

import { RoomCard } from "@/components/RoomCard";
import type { RoomsErrorState } from "@/hooks/useRooms";
import type { RoomSummary } from "@/types/room";

interface BookshelfSectionProps {
  rooms: RoomSummary[];
  recentRoomCodes: ReadonlySet<string>;
  referenceNowMs?: number;
  isLoading: boolean;
  error: RoomsErrorState | null;
  onReload: () => void;
  onOpenCreate: () => void;
  onOpenJoin: () => void;
  onRequestLeaveRoom?: (room: RoomSummary) => void;
}

function ShelfPlank() {
  return (
    <div
      aria-hidden="true"
      className="h-3 w-full border-t border-[#F0E4D2]/85 bg-gradient-to-b from-[#DFCBB0] via-[#D2B998] to-[#C2A47E] shadow-[0_3px_5px_rgba(88,65,40,0.14)]"
    />
  );
}

/**
 * 共有ルームを「本」として並べる本棚セクション。
 * スマホ2列・PC3列の棚段と、0件／少件数／読み込み中／エラー時のガイドをまとめて描画する。
 */
export function BookshelfSection({
  rooms,
  recentRoomCodes,
  referenceNowMs,
  isLoading,
  error,
  onReload,
  onOpenCreate,
  onOpenJoin,
  onRequestLeaveRoom,
}: BookshelfSectionProps) {
  const totalSlots = rooms.length + 1;
  const mobilePadCount = (2 - (totalSlots % 2)) % 2;
  const desktopPadCount = (3 - (totalSlots % 3)) % 3;

  return (
    <section aria-labelledby="bookshelf-heading" className="mt-4 flex flex-col">
      {/* セクション見出し行 */}
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#EFE6D8] text-[#8E7058]"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-3.5 w-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
            </svg>
          </span>
          <h2
            id="bookshelf-heading"
            className="text-sm font-bold text-[#3D352E] sm:text-base"
          >
            みんなの本棚
          </h2>
          {!isLoading && !error && (
            <span className="rounded-full bg-[#EFE7DA] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#6E6256]">
              {rooms.length}冊
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onReload}
          disabled={isLoading}
          className="rounded-full px-2.5 py-1 text-xs font-bold text-[#7A6D60] transition hover:bg-[#EFE7DA]/70 hover:text-[#3D352E] disabled:opacity-50"
        >
          {isLoading ? "読み込み中..." : "更新"}
        </button>
      </div>

      {/* 本棚本体フレーム */}
      {isLoading ? (
        <div className="overflow-hidden rounded-2xl border border-[#DFD2BE] bg-[#F3EBDD]/85 shadow-[inset_0_2px_8px_rgba(94,74,52,0.06)]">
          <div className="grid grid-cols-2 sm:grid-cols-3">
            {[0, 1, 2].map((skeletonIndex) => (
              <div
                key={skeletonIndex}
                className="flex flex-col justify-end"
                aria-hidden="true"
              >
                <div className="px-2.5 pt-4 pb-0 sm:px-3.5 sm:pt-5">
                  <div className="min-h-[11.75rem] w-full animate-pulse rounded-r-xl rounded-l-[5px] border border-[#DFD2BE] bg-[#FAF4EA]/85 sm:min-h-[12.5rem]" />
                </div>
                <ShelfPlank />
              </div>
            ))}
            <div
              aria-hidden="true"
              className="flex flex-col justify-end sm:hidden"
            >
              <div className="px-2.5 pt-4 pb-0" />
              <ShelfPlank />
            </div>
          </div>
          <div className="px-4 py-3 text-center">
            <p className="text-xs font-bold text-[#6E6256]">
              本棚を読み込み中...
            </p>
            <p className="mt-0.5 text-[11px] text-[#8A7B6D]">
              データベース起動中は数秒かかることがあります
            </p>
          </div>
        </div>
      ) : error ? (
        <div className="space-y-3 rounded-2xl border border-[#E5C6B8] bg-[#F6E5DD]/80 p-4">
          <div className="space-y-1">
            <p className="text-sm font-bold text-[#A54428]">{error.message}</p>
            {error.hint && (
              <p className="text-xs leading-relaxed text-[#7A4D3E]">
                {error.hint}
              </p>
            )}
            {error.code === "DB_NOT_CONFIGURED" && (
              <div className="mt-2 rounded-xl bg-[#FFFDF9]/85 p-3 text-xs text-[#5E5348]">
                <p className="font-bold">セットアップ手順:</p>
                <ol className="mt-1 list-inside list-decimal space-y-0.5 text-[11px] leading-relaxed">
                  <li>
                    <code>.env.example</code> を参考に <code>.env.local</code>{" "}
                    を作成し、Neon の <code>DATABASE_URL</code> を設定します。
                  </li>
                  <li>
                    必要に応じて <code>db/schema.sql</code>{" "}
                    を実行します（API初回アクセス時にも自動作成されます）。
                  </li>
                  <li>設定後、開発サーバーを再起動して再試行してください。</li>
                </ol>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onReload}
            className="rounded-full bg-[#D97757] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#C96747] active:scale-95"
          >
            再試行する
          </button>
        </div>
      ) : rooms.length === 0 ? (
        <div className="overflow-hidden rounded-2xl border border-[#DFD2BE] bg-[#F3EBDD]/85 shadow-[inset_0_2px_8px_rgba(94,74,52,0.06)]">
          <div className="flex flex-col items-center px-4 pt-6 pb-4 text-center sm:px-6 sm:pt-7">
            {/* 空の本棚に置かれた本のシルエット装飾 */}
            <div
              aria-hidden="true"
              className="mb-3 flex items-end justify-center gap-2"
            >
              <span className="h-14 w-9 rounded-r-md rounded-l-[3px] border border-dashed border-[#CBBBA4] bg-[#FAF4EA]/70" />
              <span className="h-16 w-11 rounded-r-md rounded-l-[3px] border border-[#D8C7B2] bg-[#FFFDF9] shadow-xs" />
              <span className="h-12 w-8 rounded-r-md rounded-l-[3px] border border-dashed border-[#CBBBA4] bg-[#FAF4EA]/70" />
            </div>
            <p className="text-sm font-bold text-[#3D352E]">
              まだ本棚に本がありません
            </p>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-[#7A6D60]">
              最初の本をつくって友達にコードを共有するか、届いたコードから本棚に追加できます。
            </p>
            <div className="mt-4 flex w-full max-w-xs flex-col gap-2 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={onOpenCreate}
                className="min-h-10 rounded-full bg-[#D97757] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#C96747] active:scale-95"
              >
                最初の本をつくる
              </button>
              <button
                type="button"
                onClick={onOpenJoin}
                className="min-h-10 rounded-full bg-[#FFFDF9] px-4 py-2 text-xs font-bold text-[#4C6D8A] ring-1 ring-[#C7D6E4] transition hover:bg-[#EDF3F8] active:scale-95"
              >
                コードで参加する
              </button>
            </div>
          </div>
          <ShelfPlank />
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#DFD2BE] bg-[#F3EBDD]/85 shadow-[inset_0_2px_8px_rgba(94,74,52,0.06)]">
          <ul className="grid grid-cols-2 sm:grid-cols-3">
            {rooms.map((room) => (
              <li key={room.id} className="flex flex-col justify-end">
                <div className="px-2.5 pt-4 pb-0 sm:px-3.5 sm:pt-5">
                  <RoomCard
                    room={room}
                    isRecent={recentRoomCodes.has(room.code)}
                    referenceNowMs={referenceNowMs}
                    onRequestLeave={onRequestLeaveRoom}
                  />
                </div>
                <ShelfPlank />
              </li>
            ))}

            {/* 少ない件数でも棚を活かし、すぐ新しい本を作れる追加スロット */}
            <li className="flex flex-col justify-end">
              <div className="px-2.5 pt-4 pb-0 sm:px-3.5 sm:pt-5">
                <button
                  type="button"
                  onClick={onOpenCreate}
                  className="group flex min-h-[11.75rem] w-full flex-col items-center justify-center gap-2 rounded-r-xl rounded-l-[5px] border-2 border-dashed border-[#CDBCA5] bg-[#FAF4EA]/65 p-3 text-center transition hover:-translate-y-1 hover:border-[#D97757]/70 hover:bg-[#FFFDF9] active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D97757] sm:min-h-[12.5rem]"
                >
                  <span
                    aria-hidden="true"
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EFE5D6] text-[#B86948] transition group-hover:bg-[#D97757] group-hover:text-white"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="h-5 w-5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M12 5v14" />
                      <path d="M5 12h14" />
                    </svg>
                  </span>
                  <span className="text-xs font-bold text-[#5E5348] group-hover:text-[#3D352E]">
                    あたらしい本
                  </span>
                  <span className="text-[10px] leading-tight text-[#8A7B6D]">
                    6桁コードを発行
                  </span>
                </button>
              </div>
              <ShelfPlank />
            </li>

            {/* スマホ2列表示で棚板が右端まで途切れないためのスペーサー */}
            {Array.from({ length: mobilePadCount }, (_, i) => (
              <li
                key={`pad-mobile-${i}`}
                aria-hidden="true"
                className="flex flex-col justify-end sm:hidden"
              >
                <div className="px-2.5 pt-4 pb-0" />
                <ShelfPlank />
              </li>
            ))}

            {/* PC3列表示で棚板が右端まで途切れないためのスペーサー */}
            {Array.from({ length: desktopPadCount }, (_, i) => (
              <li
                key={`pad-desktop-${i}`}
                aria-hidden="true"
                className="hidden flex-col justify-end sm:flex"
              >
                <div className="px-3.5 pt-5 pb-0" />
                <ShelfPlank />
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
