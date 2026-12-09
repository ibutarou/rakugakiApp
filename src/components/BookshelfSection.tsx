"use client";

import { useEffect, useRef, useState } from "react";
import {
  RoomCard,
  type RoomContextMenuTrigger,
} from "@/components/RoomCard";
import { Icon } from "@/components/ui/Icon";
import type { RoomsErrorState } from "@/hooks/useRooms";
import {
  hasUnreadRoomPages,
  type RoomReadRecord,
} from "@/lib/roomReadNavigation";
import type { RoomSummary } from "@/types/room";

interface BookshelfSectionProps {
  rooms: RoomSummary[];
  readStateMap?: Readonly<Record<string, RoomReadRecord>>;
  isLoading: boolean;
  error: RoomsErrorState | null;
  onReload: () => void;
  onOpenCreate: () => void;
  onOpenJoin: () => void;
  onRequestEditRoom?: (room: RoomSummary) => void;
  onRequestLeaveRoom?: (room: RoomSummary) => void;
}

interface ActiveContextMenu {
  roomId: string;
  left: number;
  top: number;
}

const CONTEXT_MENU_WIDTH = 176;
const CONTEXT_MENU_HEIGHT = 124;
const CONTEXT_MENU_MARGIN = 12;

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
  readStateMap,
  isLoading,
  error,
  onReload,
  onOpenCreate,
  onOpenJoin,
  onRequestEditRoom,
  onRequestLeaveRoom,
}: BookshelfSectionProps) {
  const [contextMenu, setContextMenu] = useState<ActiveContextMenu | null>(
    null,
  );
  const menuRef = useRef<HTMLDivElement | null>(null);

  const activeMenuRoom = contextMenu
    ? (rooms.find((room) => room.id === contextMenu.roomId) ?? null)
    : null;
  const hasContextActions = Boolean(onRequestEditRoom || onRequestLeaveRoom);

  useEffect(() => {
    if (!activeMenuRoom) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (menuRef.current && target && menuRef.current.contains(target)) {
        return;
      }
      setContextMenu(null);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setContextMenu(null);
      }
    };

    const handleDismiss = () => {
      setContextMenu(null);
    };

    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handleDismiss, {
      passive: true,
      capture: true,
    });
    window.addEventListener("resize", handleDismiss);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleDismiss, true);
      window.removeEventListener("resize", handleDismiss);
    };
  }, [activeMenuRoom]);

  const handleOpenContextMenu = (
    room: RoomSummary,
    trigger: RoomContextMenuTrigger,
  ) => {
    if (!hasContextActions) return;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const rawLeft = trigger.viaTouch
      ? trigger.x - CONTEXT_MENU_WIDTH / 2
      : trigger.x;
    const left = Math.min(
      Math.max(CONTEXT_MENU_MARGIN, rawLeft),
      Math.max(CONTEXT_MENU_MARGIN, vw - CONTEXT_MENU_WIDTH - CONTEXT_MENU_MARGIN),
    );
    const top = trigger.viaTouch
      ? trigger.y - CONTEXT_MENU_HEIGHT - 16 >= CONTEXT_MENU_MARGIN
        ? trigger.y - CONTEXT_MENU_HEIGHT - 16
        : Math.min(
            trigger.y + 16,
            Math.max(
              CONTEXT_MENU_MARGIN,
              vh - CONTEXT_MENU_HEIGHT - CONTEXT_MENU_MARGIN,
            ),
          )
      : trigger.y + CONTEXT_MENU_HEIGHT + CONTEXT_MENU_MARGIN <= vh
        ? trigger.y
        : Math.max(CONTEXT_MENU_MARGIN, trigger.y - CONTEXT_MENU_HEIGHT);

    setContextMenu({
      roomId: room.id,
      left,
      top,
    });
  };

  const totalSlots = rooms.length + 1;
  const mobilePadCount = (2 - (totalSlots % 2)) % 2;
  const desktopPadCount = (3 - (totalSlots % 3)) % 3;

  return (
    <section aria-labelledby="bookshelf-heading" className="mt-5 flex flex-col">
      {/* セクション見出し行 */}
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="flex h-6 w-6 items-center justify-center rounded-lg border border-line bg-paper text-ink-soft"
          >
            <Icon name="book" size="xs" />
          </span>
          <h2
            id="bookshelf-heading"
            className="text-sm font-bold text-ink sm:text-base"
          >
            みんなの本棚
          </h2>
          {!isLoading && !error && (
            <span className="rounded-md bg-paper-deep px-2 py-0.5 text-[11px] font-bold tabular-nums text-ink-soft">
              {rooms.length}冊
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onReload}
          disabled={isLoading}
          className="rounded-lg px-2.5 py-1 text-xs font-bold text-ink-soft transition hover:bg-paper-deep/70 hover:text-ink disabled:opacity-50"
        >
          {isLoading ? "読み込み中..." : "更新"}
        </button>
      </div>

      {/* 本棚本体フレーム */}
      {isLoading ? (
        <div className="overflow-hidden rounded-2xl border border-line bg-shelf/90 shadow-[inset_0_2px_8px_rgba(94,74,52,0.06)]">
          <div className="grid grid-cols-2 sm:grid-cols-3">
            {[0, 1, 2].map((skeletonIndex) => (
              <div
                key={skeletonIndex}
                className="flex flex-col justify-end"
                aria-hidden="true"
              >
                <div className="px-2.5 pt-4 pb-0 sm:px-3.5 sm:pt-5">
                  <div className="aspect-[3/4] w-full animate-pulse rounded-r-[11px] rounded-l-[4px] border border-line bg-paper/85" />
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
            <p className="text-xs font-bold text-ink-soft">
              本棚を読み込み中...
            </p>
            <p className="mt-0.5 text-[11px] text-ink-faint">
              本棚をととのえています… 少しお待ちください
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
              <div className="mt-2 rounded-xl border border-line bg-paper/90 p-3 text-xs text-ink-soft">
                <p className="font-bold text-ink">セットアップ手順:</p>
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
            className="rounded-xl bg-accent px-4 py-2 text-xs font-bold text-white transition hover:bg-accent-strong active:scale-95"
          >
            再試行する
          </button>
        </div>
      ) : rooms.length === 0 ? (
        <div className="overflow-hidden rounded-2xl border border-line bg-shelf/90 shadow-[inset_0_2px_8px_rgba(94,74,52,0.06)]">
          <div className="flex flex-col items-center px-4 pt-6 pb-4 text-center sm:px-6 sm:pt-7">
            {/* 空の本棚に置かれた本のシルエット装飾 */}
            <div
              aria-hidden="true"
              className="mb-3 flex items-end justify-center gap-2"
            >
              <span className="h-14 w-9 rounded-r-md rounded-l-[3px] border border-dashed border-line-strong bg-paper/70" />
              <span className="h-16 w-11 rounded-r-md rounded-l-[3px] border border-line-strong bg-paper shadow-xs" />
              <span className="h-12 w-8 rounded-r-md rounded-l-[3px] border border-dashed border-line-strong bg-paper/70" />
            </div>
            <p className="text-sm font-bold text-ink">
              まだ本棚に本がありません
            </p>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-ink-soft">
              最初の本をつくって友達にコードを共有するか、届いたコードから本棚に追加できます。
            </p>
            <div className="mt-4 flex w-full max-w-xs flex-col gap-2 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={onOpenCreate}
                className="min-h-10 rounded-xl bg-accent px-4 py-2 text-xs font-bold text-white transition hover:bg-accent-strong active:scale-95"
              >
                最初の本をつくる
              </button>
              <button
                type="button"
                onClick={onOpenJoin}
                className="min-h-10 rounded-xl border border-line bg-paper px-4 py-2 text-xs font-bold text-ink-soft transition hover:border-line-strong hover:bg-paper-warm hover:text-ink active:scale-95"
              >
                コードで参加する
              </button>
            </div>
          </div>
          <ShelfPlank />
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-shelf/90 shadow-[inset_0_2px_8px_rgba(94,74,52,0.06)]">
          <ul className="grid grid-cols-2 sm:grid-cols-3">
            {rooms.map((room) => (
              <li key={room.id} className="flex flex-col justify-end">
                <div className="px-2.5 pt-4 pb-0 sm:px-3.5 sm:pt-5">
                  <RoomCard
                    room={room}
                    hasUnread={hasUnreadRoomPages(
                      room,
                      readStateMap?.[room.code],
                    )}
                    isMenuOpen={activeMenuRoom?.id === room.id}
                    onOpenContextMenu={
                      hasContextActions ? handleOpenContextMenu : undefined
                    }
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
                  className="group flex aspect-[3/4] w-full flex-col items-center justify-center gap-2 rounded-r-[11px] rounded-l-[4px] border-2 border-dashed border-line-strong bg-paper/65 p-3 text-center transition hover:-translate-y-1 hover:border-accent/70 hover:bg-paper active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <span
                    aria-hidden="true"
                    className="flex h-10 w-10 items-center justify-center rounded-xl bg-paper-deep text-ink-soft transition group-hover:bg-accent group-hover:text-white"
                  >
                    <Icon name="plus" size="md" />
                  </span>
                  <span className="text-xs font-bold text-ink-soft group-hover:text-ink">
                    あたらしい本
                  </span>
                  <span className="text-[10px] leading-tight text-ink-faint">
                    みんなで描く1冊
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

      {!isLoading && !error && rooms.length > 0 && hasContextActions && (
        <p className="mt-2 text-right text-[11px] text-ink-faint">
          本の長押し・右クリックで表紙の編集や整理ができます
        </p>
      )}

      {contextMenu && activeMenuRoom && (
        <div
          ref={menuRef}
          role="menu"
          aria-label={`${activeMenuRoom.cover?.title?.trim() || activeMenuRoom.name}の操作`}
          style={{ left: contextMenu.left, top: contextMenu.top }}
          className="fixed z-50 w-44 overflow-hidden rounded-2xl border border-line bg-paper/95 p-1.5 shadow-lg backdrop-blur-xs"
        >
          <p className="truncate border-b border-line px-2.5 py-1.5 text-[11px] font-bold text-ink-soft">
            {activeMenuRoom.cover?.title?.trim() || activeMenuRoom.name}
          </p>

          <div className="mt-1 space-y-0.5">
            {onRequestEditRoom && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const target = activeMenuRoom;
                  setContextMenu(null);
                  onRequestEditRoom(target);
                }}
                className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-bold text-ink transition hover:bg-paper-deep/75 active:scale-[0.98]"
              >
                <Icon name="pen" size="xs" className="text-ink-soft" />
                <span>表紙を編集</span>
              </button>
            )}

            {onRequestLeaveRoom && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const target = activeMenuRoom;
                  setContextMenu(null);
                  onRequestLeaveRoom(target);
                }}
                className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-bold text-[#A54428] transition hover:bg-[#F6E5DD]/85 active:scale-[0.98]"
              >
                <Icon name="logout" size="xs" />
                <span>本棚から外す</span>
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
