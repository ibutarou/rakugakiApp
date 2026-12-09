"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { BookshelfSection } from "@/components/BookshelfSection";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { CoverSettingsModal } from "@/components/CoverSettingsModal";
import { CreateRoomModal, type RoomModalTab } from "@/components/CreateRoomModal";
import { ProfileEditModal } from "@/components/ProfileEditModal";
import {
  DEFAULT_AUTHOR_NAME,
  FREE_CANVAS_ROOM_ID,
} from "@/constants/rooms";
import { useRooms } from "@/hooks/useRooms";
import {
  getLastPostRoomCodes,
  leaveRoomLocally,
  rememberLastPostRoomCodes,
  setStoredNickname,
  unleaveRoomLocally,
  useLeftRoomCodes,
  useRoomReadStateMap,
  useStoredNickname,
} from "@/lib/clientStorage";
import type { RoomSummary } from "@/types/room";

/**
 * アプリのホーム画面（ルームを1冊の本として並べる本棚画面）。
 * アカウント登録なしで、プロフィール設定・フリーキャンバス・新規作成／コード参加・本棚を提供する。
 */
export function HomeScreen() {
  const router = useRouter();
  const {
    rooms,
    isLoading,
    error,
    reload,
    createNewRoom,
    updateRoomSummary,
  } = useRooms();
  const storedNickname = useStoredNickname();
  const leftRoomCodes = useLeftRoomCodes();
  const readStateMap = useRoomReadStateMap();

  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [roomModalTab, setRoomModalTab] = useState<RoomModalTab | null>(null);
  const [editTargetRoom, setEditTargetRoom] = useState<RoomSummary | null>(
    null,
  );
  const [leaveTargetRoom, setLeaveTargetRoom] = useState<RoomSummary | null>(
    null,
  );
  const [isLeavingRoom, setIsLeavingRoom] = useState(false);
  const [leaveError, setLeaveError] = useState<string | null>(null);
  const [leaveNotice, setLeaveNotice] = useState<string | null>(null);

  const displayNickname = storedNickname.trim() || DEFAULT_AUTHOR_NAME;
  const avatarInitial = Array.from(displayNickname)[0] ?? "な";

  const leftRoomCodeSet = useMemo(
    () => new Set(leftRoomCodes),
    [leftRoomCodes],
  );
  const visibleRooms = useMemo(
    () => rooms.filter((room) => !leftRoomCodeSet.has(room.code)),
    [leftRoomCodeSet, rooms],
  );

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col overflow-x-clip px-4 py-3 pb-8 sm:px-6 sm:py-5">
      {/* 1. 上部コンパクトヘッダー */}
      <header className="flex items-center justify-between gap-2 border-b border-[#E6DDD0] pb-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#F2E5D5] text-[#B86948]"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
              <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
            </svg>
          </span>
          <h1 className="truncate text-lg font-bold tracking-tight text-[#3D352E] sm:text-xl">
            らくがきタイマー
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => void reload()}
            disabled={isLoading}
            aria-label="本棚を更新"
            title="本棚を更新"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#EFE7DA]/85 text-[#5E5348] transition hover:bg-[#E7DAC7] active:scale-95 disabled:opacity-50"
          >
            <svg
              viewBox="0 0 24 24"
              className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M21 12a9 9 0 1 1-2.64-6.36" />
              <path d="M21 3v6h-6" />
            </svg>
          </button>

          <button
            type="button"
            onClick={() => setIsProfileOpen(true)}
            aria-label="プロフィールを編集"
            title={`プロフィール設定（${displayNickname}）`}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#EFE7DA]/85 pl-1 pr-1 transition hover:bg-[#E7DAC7] active:scale-95 sm:pr-3"
          >
            <span
              aria-hidden="true"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#D97757] text-xs font-bold text-white"
            >
              {avatarInitial}
            </span>
            <span className="hidden max-w-[6.5rem] truncate text-xs font-bold text-[#3D352E] sm:inline">
              {displayNickname}
            </span>
            <svg
              viewBox="0 0 24 24"
              className="hidden h-3 w-3 shrink-0 text-[#7A6D60] sm:block"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4Z" />
            </svg>
          </button>
        </div>
      </header>

      {/* 2. 主要アクション領域（フリーキャンバス + 本をつくる／コードで参加） */}
      <section aria-label="メインアクション" className="mt-3 flex flex-col gap-2">
        <Link
          href={`/room/${FREE_CANVAS_ROOM_ID}`}
          className="group flex items-center justify-between gap-3 rounded-2xl bg-[#F3E5D6]/85 px-4 py-3 transition hover:bg-[#EDD9C5] active:scale-[0.99]"
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-[#3D352E] sm:text-base">
                フリーキャンバスへ
              </span>
              <span className="shrink-0 rounded-full bg-[#D97757]/15 px-2 py-0.5 text-[10px] font-bold text-[#B85B3C]">
                すぐ描く
              </span>
            </div>
            <p className="mt-0.5 truncate text-xs text-[#736558]">
              白紙ページで今の気分を20秒で自由に描けます（DB不要）
            </p>
          </div>

          <span
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D97757] text-white transition group-hover:scale-105"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4Z" />
            </svg>
          </span>
        </Link>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setRoomModalTab("create")}
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#D97757] px-3 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#C96747] active:scale-[0.98] sm:text-sm"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4 shrink-0"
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
            <span className="truncate">あたらしい本をつくる</span>
          </button>

          <button
            type="button"
            onClick={() => setRoomModalTab("join")}
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[#C8D6E4] bg-[#F5F9FC] px-3 py-2.5 text-xs font-bold text-[#476885] transition hover:bg-[#EAF1F7] active:scale-[0.98] sm:text-sm"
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
              <path d="M4 9h16" />
              <path d="M4 15h16" />
              <path d="M10 3 8 21" />
              <path d="M16 3 14 21" />
            </svg>
            <span className="truncate">コードで参加</span>
          </button>
        </div>
      </section>

      {/* 3. 本棚エリア（共有ルーム一覧） */}
      {leaveNotice && (
        <div
          role="status"
          className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-[#E9F0E6]/90 px-3.5 py-2 text-xs font-bold text-[#3E5D42]"
        >
          <span>{leaveNotice}</span>
          <button
            type="button"
            onClick={() => setLeaveNotice(null)}
            className="shrink-0 rounded-full px-2 py-0.5 text-[11px] hover:bg-[#DAE7D4]"
          >
            とじる
          </button>
        </div>
      )}

      <BookshelfSection
        rooms={visibleRooms}
        readStateMap={readStateMap}
        isLoading={isLoading}
        error={error}
        onReload={() => void reload()}
        onOpenCreate={() => setRoomModalTab("create")}
        onOpenJoin={() => setRoomModalTab("join")}
        onRequestEditRoom={(room) => {
          setEditTargetRoom(room);
        }}
        onRequestLeaveRoom={(room) => {
          setLeaveError(null);
          setLeaveTargetRoom(room);
        }}
      />

      <ProfileEditModal
        isOpen={isProfileOpen}
        currentNickname={storedNickname}
        onClose={() => setIsProfileOpen(false)}
        onSave={(nextNickname) => setStoredNickname(nextNickname)}
      />

      <CreateRoomModal
        isOpen={roomModalTab !== null}
        initialTab={roomModalTab ?? "join"}
        onClose={() => setRoomModalTab(null)}
        onCreateRoom={createNewRoom}
        onCreated={(created) => {
          unleaveRoomLocally(created.code);
          rememberLastPostRoomCodes([created.code]);
          setRoomModalTab(null);
          router.push(`/room/${encodeURIComponent(created.code)}`);
        }}
        onJoined={(joined) => {
          if (joined.isFreeCanvas) {
            setRoomModalTab(null);
            router.push(`/room/${FREE_CANVAS_ROOM_ID}`);
            return;
          }
          unleaveRoomLocally(joined.code);
          if (!getLastPostRoomCodes().includes(joined.code)) {
            rememberLastPostRoomCodes([joined.code]);
          }
          setRoomModalTab(null);
          router.push(`/room/${encodeURIComponent(joined.code)}`);
        }}
      />

      <CoverSettingsModal
        key={editTargetRoom?.code ?? "none"}
        isOpen={editTargetRoom !== null}
        roomName={editTargetRoom?.name ?? ""}
        roomCode={editTargetRoom?.code ?? ""}
        pageCount={editTargetRoom?.activePageCount ?? 0}
        currentCover={editTargetRoom?.cover}
        onClose={() => setEditTargetRoom(null)}
        onSaved={(updatedRoom) => {
          updateRoomSummary(updatedRoom);
          setEditTargetRoom(null);
          const title =
            updatedRoom.cover?.title?.trim() || updatedRoom.name;
          setLeaveNotice(`「${title}」の表紙を更新しました。`);
        }}
      />

      <ConfirmDialog
        isOpen={leaveTargetRoom !== null}
        title="このルームから退出しますか？"
        targetSummary={
          leaveTargetRoom
            ? `${leaveTargetRoom.name}（#${leaveTargetRoom.code}）`
            : undefined
        }
        description="本棚・一括投稿の候補から外れます。ルーム本体や投稿済みの絵は消えず、コードを入力すれば再参加できます。"
        confirmLabel="退出する"
        processingLabel="退出中..."
        tone="danger"
        isProcessing={isLeavingRoom}
        errorMessage={leaveError}
        onCancel={() => {
          if (isLeavingRoom) return;
          setLeaveTargetRoom(null);
          setLeaveError(null);
        }}
        onConfirm={() => {
          if (!leaveTargetRoom || isLeavingRoom) return;
          setIsLeavingRoom(true);
          setLeaveError(null);
          try {
            leaveRoomLocally(leaveTargetRoom.code);
            setLeaveNotice(
              `「${leaveTargetRoom.name}」から退出しました。`,
            );
            setLeaveTargetRoom(null);
          } catch (err) {
            setLeaveError(
              err instanceof Error
                ? err.message
                : "ルームからの退出処理に失敗しました。もう一度お試しください。",
            );
          } finally {
            setIsLeavingRoom(false);
          }
        }}
      />
    </main>
  );
}
