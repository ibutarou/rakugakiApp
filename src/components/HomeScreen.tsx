"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { BookshelfSection } from "@/components/BookshelfSection";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { CoverSettingsModal } from "@/components/CoverSettingsModal";
import { CreateRoomModal, type RoomModalTab } from "@/components/CreateRoomModal";
import { ProfileEditModal } from "@/components/ProfileEditModal";
import { Icon } from "@/components/ui/Icon";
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
      <header className="flex items-center justify-between gap-2 border-b border-line pb-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-paper text-accent shadow-2xs"
          >
            <Icon name="book-open" size="md" />
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-lg leading-tight font-bold tracking-tight text-ink sm:text-xl">
              らくがき帳
            </h1>
            <p className="truncate text-[11px] leading-tight text-ink-faint">
              みんなで描くスケッチブック
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => void reload()}
            disabled={isLoading}
            aria-label="本棚を更新"
            title="本棚を更新"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-paper text-ink-soft transition hover:border-line-strong hover:bg-paper-warm hover:text-ink active:scale-95 disabled:opacity-50"
          >
            <Icon
              name="refresh"
              size="sm"
              className={isLoading ? "animate-spin" : ""}
            />
          </button>

          <button
            type="button"
            onClick={() => setRoomModalTab("create")}
            aria-label="あたらしい本をつくる・コードで参加"
            title="あたらしい本をつくる・コードで参加"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-white shadow-[0_1.5px_0_rgba(140,62,38,0.28)] transition hover:bg-accent-strong active:translate-y-px active:shadow-none"
          >
            <Icon name="plus" size="sm" />
          </button>

          <button
            type="button"
            onClick={() => setIsProfileOpen(true)}
            aria-label="プロフィールを編集"
            title={`プロフィール設定（${displayNickname}）`}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-paper px-1.5 transition hover:border-line-strong hover:bg-paper-warm active:scale-95 sm:pr-2.5"
          >
            <span
              aria-hidden="true"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-xs font-bold text-accent-strong"
            >
              {avatarInitial}
            </span>
            <span className="hidden max-w-[6.5rem] truncate text-xs font-bold text-ink sm:inline">
              {displayNickname}
            </span>
            <Icon
              name="pen"
              size="xs"
              className="hidden text-ink-faint sm:block"
            />
          </button>
        </div>
      </header>

      {/* 2. フリーキャンバス導線 */}
      <section aria-label="フリーキャンバス" className="mt-3.5">
        <Link
          href={`/room/${FREE_CANVAS_ROOM_ID}`}
          className="group flex items-center justify-between gap-3 rounded-xl border border-line bg-paper-warm/75 px-3.5 py-2.5 transition hover:border-line-strong hover:bg-paper-warm active:scale-[0.995]"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-paper text-ink-soft transition group-hover:border-line-strong group-hover:text-accent"
            >
              <Icon name="pen" size="sm" />
            </span>
            <div className="min-w-0">
              <div className="text-xs font-bold text-ink sm:text-sm">
                フリーキャンバス
              </div>
              <p className="truncate text-[11px] text-ink-soft sm:text-xs">
                保存せずに、白紙のページに20秒ですぐ描けます
              </p>
            </div>
          </div>

          <Icon
            name="chevron-right"
            size="sm"
            className="text-ink-faint transition group-hover:translate-x-0.5 group-hover:text-ink-soft"
          />
        </Link>
      </section>

      {/* 3. 本棚エリア（共有ルーム一覧） */}
      {leaveNotice && (
        <div
          role="status"
          className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#CEDCC9] bg-[#EDF4EA] px-3.5 py-2 text-xs font-bold text-[#3E5D42]"
        >
          <span>{leaveNotice}</span>
          <button
            type="button"
            onClick={() => setLeaveNotice(null)}
            className="shrink-0 rounded-lg px-2 py-0.5 text-[11px] hover:bg-[#DAE7D4]"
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
        title="この本を本棚から外しますか？"
        targetSummary={
          leaveTargetRoom
            ? `${leaveTargetRoom.cover?.title?.trim() || leaveTargetRoom.name}（#${leaveTargetRoom.code}）`
            : undefined
        }
        description="本棚や一括投稿の候補から外れます。本の中身や描いたページは消えず、コードを入力すればいつでも戻せます。"
        confirmLabel="本棚から外す"
        processingLabel="処理中..."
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
              `「${leaveTargetRoom.cover?.title?.trim() || leaveTargetRoom.name}」を本棚から外しました。`,
            );
            setLeaveTargetRoom(null);
          } catch (err) {
            setLeaveError(
              err instanceof Error
                ? err.message
                : "本棚から外す処理に失敗しました。もう一度お試しください。",
            );
          } finally {
            setIsLeavingRoom(false);
          }
        }}
      />
    </main>
  );
}
