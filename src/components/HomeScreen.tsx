"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CreateRoomModal, type RoomModalTab } from "@/components/CreateRoomModal";
import { ProfileEditModal } from "@/components/ProfileEditModal";
import { RoomCard } from "@/components/RoomCard";
import {
  DEFAULT_AUTHOR_NAME,
  FREE_CANVAS_ROOM_ID,
} from "@/constants/rooms";
import { useRooms } from "@/hooks/useRooms";
import {
  rememberRecentRoom,
  setStoredNickname,
  useRecentRooms,
  useStoredNickname,
} from "@/lib/clientStorage";

/**
 * アプリのホーム画面（「本の片側1ページ」調のコンパクトなもくじ画面）。
 * アカウント登録なしで、プロフィール設定・ルームコード参加・新規ルーム作成・最近の共有ルーム・もくじ・フリーキャンバスを提供する。
 */
export function HomeScreen() {
  const router = useRouter();
  const { rooms, isLoading, error, reload, createNewRoom } = useRooms();
  const storedNickname = useStoredNickname();
  const recentRooms = useRecentRooms();

  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [roomModalTab, setRoomModalTab] = useState<RoomModalTab | null>(null);
  const [showAllRecent, setShowAllRecent] = useState(false);

  const displayNickname = storedNickname.trim() || DEFAULT_AUTHOR_NAME;
  const avatarInitial = Array.from(displayNickname)[0] ?? "な";
  const visibleRecentRooms = showAllRecent
    ? recentRooms
    : recentRooms.slice(0, 4);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col overflow-x-clip px-4 py-3 pb-6 sm:border-l sm:border-[#E6DDD0]/80 sm:px-7 sm:py-4">
      {/* 1. 上部コンパクトヘッダー（1行） */}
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
            aria-label="もくじを更新"
            title="もくじを更新"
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
            onClick={() => setRoomModalTab("join")}
            aria-label="ルームコードで参加またはルーム作成"
            title="コードで参加・ルーム作成"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#EFE7DA]/85 text-[#5E5348] transition hover:bg-[#E7DAC7] active:scale-95"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4"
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

      {/* 2. 上部の主要アクション領域（2段ブロック） */}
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
      </section>

      {/* 3. 下部のコンパクトなリスト領域（最近ひらいたルーム + もくじ） */}
      {recentRooms.length > 0 && (
        <section
          aria-label="最近ひらいたルーム"
          className="mt-3 border-t border-[#EAE0D0] pt-2.5"
        >
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold text-[#6E6256]">
              最近ひらいたルーム
            </h2>
            {recentRooms.length > 4 && (
              <button
                type="button"
                onClick={() => setShowAllRecent((prev) => !prev)}
                className="text-[11px] font-bold text-[#8C7148] transition hover:text-[#3D352E]"
              >
                {showAllRecent
                  ? "折りたたむ"
                  : `他${recentRooms.length - 4}件を表示`}
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {visibleRecentRooms.map((item) => (
              <Link
                key={item.code}
                href={`/room/${encodeURIComponent(item.code)}`}
                className="inline-flex max-w-[11.5rem] items-center gap-1 rounded-full bg-[#EFE7DA]/85 px-2.5 py-1 text-xs text-[#3D352E] transition hover:bg-[#E7DAC7] sm:max-w-[13.5rem]"
              >
                <span className="truncate font-bold">{item.name}</span>
                <span className="shrink-0 text-[10px] tracking-wider text-[#8C7148]">
                  #{item.code}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section
        aria-labelledby="book-toc-heading"
        className="mt-3 flex min-h-0 flex-1 flex-col border-t border-[#EAE0D0] pt-2.5"
      >
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <h2
              id="book-toc-heading"
              className="text-sm font-bold text-[#3D352E]"
            >
              もくじ
            </h2>
            {!isLoading && !error && (
              <span className="text-xs font-medium tabular-nums text-[#8A7B6D]">
                {rooms.length}つの絵本
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => void reload()}
            disabled={isLoading}
            className="text-xs font-bold text-[#7A6D60] transition hover:text-[#3D352E] disabled:opacity-50"
          >
            {isLoading ? "読み込み中..." : "更新"}
          </button>
        </div>

        {isLoading ? (
          <div className="py-6 text-center">
            <p className="text-sm font-bold text-[#6E6256]">
              もくじを読み込み中...
            </p>
            <p className="mt-1 text-xs text-[#8A7B6D]">
              データベース起動中は数秒かかることがあります
            </p>
          </div>
        ) : error ? (
          <div className="space-y-3 rounded-xl bg-[#F6E5DD]/80 p-3.5">
            <div className="space-y-1">
              <p className="text-sm font-bold text-[#A54428]">
                {error.message}
              </p>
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
                      <code>.env.example</code> を参考に{" "}
                      <code>.env.local</code> を作成し、Neon の{" "}
                      <code>DATABASE_URL</code> を設定します。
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
              onClick={() => void reload()}
              className="rounded-full bg-[#D97757] px-4 py-1.5 text-xs font-bold text-white transition hover:bg-[#C96747] active:scale-95"
            >
              再試行する
            </button>
          </div>
        ) : rooms.length === 0 ? (
          <div className="py-6 text-center">
            <p className="text-sm font-bold text-[#6E6256]">
              まだ共有ルームがありません
            </p>
            <p className="mt-1 text-xs text-[#8A7B6D]">
              右上の「+」ボタンから最初の絵本をつくってみましょう。
            </p>
            <button
              type="button"
              onClick={() => setRoomModalTab("create")}
              className="mt-3 rounded-full bg-[#EFE7DA] px-4 py-1.5 text-xs font-bold text-[#3D352E] transition hover:bg-[#E7DAC7]"
            >
              最初のルームをつくる
            </button>
          </div>
        ) : (
          <ol className="max-h-[min(22rem,46dvh)] divide-y divide-[#EAE0D0]/80 overflow-y-auto overscroll-contain pr-0.5">
            {rooms.map((room, index) => (
              <li key={room.id}>
                <RoomCard room={room} index={index} />
              </li>
            ))}
          </ol>
        )}
      </section>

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
          rememberRecentRoom({ code: created.code, name: created.name });
          setRoomModalTab(null);
          router.push(`/room/${encodeURIComponent(created.code)}`);
        }}
        onJoined={(joined) => {
          if (joined.isFreeCanvas) {
            setRoomModalTab(null);
            router.push(`/room/${FREE_CANVAS_ROOM_ID}`);
            return;
          }
          if (joined.name) {
            rememberRecentRoom({ code: joined.code, name: joined.name });
          }
          setRoomModalTab(null);
          router.push(`/room/${encodeURIComponent(joined.code)}`);
        }}
      />
    </main>
  );
}
