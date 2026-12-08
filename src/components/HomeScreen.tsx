"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { RoomCard } from "@/components/RoomCard";
import {
  DEFAULT_AUTHOR_NAME,
  DEFAULT_ROOM_TTL_HOURS,
  FREE_CANVAS_ROOM_ID,
  ROOM_TTL_OPTIONS,
} from "@/constants/rooms";
import { useRooms } from "@/hooks/useRooms";
import { ApiClientError, fetchRoomDetail } from "@/lib/apiClient";
import {
  rememberRecentRoom,
  setStoredNickname,
  useRecentRooms,
  useStoredNickname,
} from "@/lib/clientStorage";

function normalizeCodeInput(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 12);
}

/**
 * アプリのホーム画面（絵本の「もくじ」ページ）。
 * アカウント登録なしで、ニックネーム設定・ルームコード参加・新規ルーム作成・最近の共有ルーム一覧・フリーキャンバスを提供する。
 */
export function HomeScreen() {
  const router = useRouter();
  const { rooms, isLoading, error, reload, createNewRoom } = useRooms();
  const storedNickname = useStoredNickname();
  const recentRooms = useRecentRooms();

  const [joinCode, setJoinCode] = useState("");
  const [isJoining, setIsJoining] = useState(false);
  const [joinError, setJoinError] = useState<{
    message: string;
    hint?: string;
  } | null>(null);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [roomName, setRoomName] = useState("");
  const [roomDescription, setRoomDescription] = useState("");
  const [ttlHours, setTtlHours] = useState<number>(DEFAULT_ROOM_TTL_HOURS);
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<{
    message: string;
    hint?: string;
  } | null>(null);

  const handleJoinRoom = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const code = normalizeCodeInput(joinCode);
    if (code.length < 4) {
      setJoinError({
        message: "4〜12桁のルームコードを入力してください。",
      });
      return;
    }

    if (code === "FREE") {
      router.push(`/room/${FREE_CANVAS_ROOM_ID}`);
      return;
    }

    setIsJoining(true);
    setJoinError(null);

    try {
      const detail = await fetchRoomDetail(code);
      rememberRecentRoom({ code: detail.room.code, name: detail.room.name });
      router.push(`/room/${encodeURIComponent(detail.room.code)}`);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setJoinError({ message: err.message, hint: err.hint });
      } else {
        setJoinError({
          message:
            "ルームの確認に失敗しました。時間をおいてもう一度お試しください。",
        });
      }
      setIsJoining(false);
    }
  };

  const handleToggleCreate = () => {
    setIsCreateOpen((prev) => !prev);
    setCreateError(null);
  };

  const handleCreateRoom = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = roomName.trim();
    if (!trimmed) {
      setCreateError({ message: "ルーム名を入力してください。" });
      return;
    }

    setIsCreating(true);
    setCreateError(null);

    try {
      const created = await createNewRoom({
        name: trimmed,
        description: roomDescription.trim(),
        ttlHours,
      });

      rememberRecentRoom({ code: created.code, name: created.name });
      setRoomName("");
      setRoomDescription("");
      setIsCreateOpen(false);
      router.push(`/room/${encodeURIComponent(created.code)}`);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setCreateError({ message: err.message, hint: err.hint });
      } else {
        setCreateError({
          message:
            "ルームの作成に失敗しました。通信環境をご確認のうえ再試行してください。",
        });
      }
      setIsCreating(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-5 px-3 py-5 pb-10 sm:gap-6 sm:px-5 sm:py-8">
      {/* 1. 絵本の表紙／タイトルエリア */}
      <header className="rounded-3xl border-2 border-[#E6DDD0] border-l-[6px] border-l-[#E5D3B8] bg-[#FFFDF9] px-5 py-5 shadow-[0_6px_20px_-6px_rgba(92,75,56,0.12)] sm:px-6 sm:py-6">
        <div className="flex items-start gap-3.5">
          <span
            aria-hidden="true"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F5E8D7] text-[#B86948]"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-6 w-6"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
              <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
            </svg>
          </span>

          <div className="min-w-0 space-y-1">
            <h1 className="text-xl font-bold tracking-tight text-[#3D352E] sm:text-2xl">
              らくがきタイマー
            </h1>
            <p className="text-xs leading-relaxed text-[#7A6D60] sm:text-sm">
              アカウント登録なしでルームコードをつくり、時間経過で消える20秒落書きを友達と共有できます。
            </p>
          </div>
        </div>

        {/* ニックネーム設定（任意・localStorage保存） */}
        <div className="mt-4 flex flex-col gap-1.5 rounded-2xl border border-[#EAE0D0] bg-[#FAF6F0]/80 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
          <label
            htmlFor="home-nickname"
            className="shrink-0 text-xs font-bold text-[#6E6256]"
          >
            あなたのニックネーム（任意）
          </label>
          <input
            id="home-nickname"
            type="text"
            maxLength={24}
            value={storedNickname}
            onChange={(e) => setStoredNickname(e.target.value)}
            placeholder={`${DEFAULT_AUTHOR_NAME}（未入力でもOK）`}
            className="w-full rounded-xl border border-[#E0D5C3] bg-[#FFFDF9] px-3 py-1.5 text-xs font-medium text-[#3D352E] placeholder:text-[#A89A8B] focus:border-[#D97757] focus:outline-none sm:max-w-[16rem] sm:text-sm"
          />
        </div>
      </header>

      {/* 2. ルームコードで参加 / ルームをつくる */}
      <section
        aria-label="ルームコードで参加または作成"
        className="space-y-4 rounded-3xl border-2 border-[#E6DDD0] bg-[#FFFDF9] p-4 shadow-[0_8px_24px_-10px_rgba(92,75,56,0.14)] sm:p-5"
      >
        <form onSubmit={handleJoinRoom} className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="join-room-code"
              className="text-sm font-bold text-[#3D352E] sm:text-base"
            >
              ルームコードで参加する
            </label>
            <span className="rounded-full border border-[#E0D5C3] bg-[#FAF6F0] px-2.5 py-0.5 text-[11px] font-bold text-[#6E6256]">
              ログイン不要
            </span>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="join-room-code"
              type="text"
              inputMode="text"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              maxLength={12}
              value={joinCode}
              onChange={(e) => {
                setJoinCode(normalizeCodeInput(e.target.value));
                if (joinError) setJoinError(null);
              }}
              placeholder="例: AB3K7Q"
              className="min-w-0 flex-1 rounded-2xl border-2 border-[#E6DDD0] bg-[#FAF6F0]/60 px-4 py-2.5 text-sm font-bold tracking-widest text-[#3D352E] uppercase placeholder:tracking-normal placeholder:font-medium placeholder:text-[#A89A8B] focus:border-[#D97757] focus:bg-[#FFFDF9] focus:outline-none"
            />
            <button
              type="submit"
              disabled={isJoining}
              className="inline-flex shrink-0 items-center justify-center rounded-2xl bg-[#6A8EAE] px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-[#5B7E9E] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isJoining ? "ルームを確認中..." : "コードで参加"}
            </button>
          </div>

          {joinError && (
            <div
              role="alert"
              className="rounded-2xl border border-[#F0C8B8] bg-[#FAECE6] px-3.5 py-2.5 text-xs text-[#A54428]"
            >
              <p className="font-bold">{joinError.message}</p>
              {joinError.hint && (
                <p className="mt-0.5 text-[11px] text-[#8E4934]">
                  {joinError.hint}
                </p>
              )}
            </div>
          )}
        </form>

        <div className="border-t-2 border-dashed border-[#EAE0D0] pt-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-bold text-[#3D352E]">
                あたらしい共有ルームをつくる
              </p>
              <p className="text-xs text-[#7A6D60]">
                6桁のルームコードを発行して友達に送れます
              </p>
            </div>
            <button
              type="button"
              onClick={handleToggleCreate}
              aria-expanded={isCreateOpen}
              className="inline-flex items-center gap-1 rounded-full border border-[#DFB9A8] bg-[#FAECE6] px-4 py-2 text-xs font-bold text-[#B85B3C] transition hover:bg-[#F5DFD5] active:scale-95"
            >
              <span>{isCreateOpen ? "とじる" : "+ ルーム作成"}</span>
            </button>
          </div>

          {isCreateOpen && (
            <form
              onSubmit={handleCreateRoom}
              className="mt-3.5 space-y-3.5 rounded-2xl border-2 border-[#E3D9CA] bg-[#FAF6F0]/80 p-4"
            >
              <div className="space-y-1">
                <label
                  htmlFor="new-room-name"
                  className="block text-xs font-bold text-[#6E6256]"
                >
                  ルーム名（必須）
                </label>
                <input
                  id="new-room-name"
                  type="text"
                  maxLength={40}
                  value={roomName}
                  onChange={(e) => {
                    setRoomName(e.target.value);
                    if (createError) setCreateError(null);
                  }}
                  placeholder="例: 放課後らくがき絵本"
                  className="w-full rounded-2xl border-2 border-[#E6DDD0] bg-[#FFFDF9] px-3.5 py-2.5 text-sm font-medium text-[#3D352E] placeholder:text-[#A89A8B] focus:border-[#D97757] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="new-room-description"
                  className="block text-xs font-bold text-[#6E6256]"
                >
                  ひとことメモ（任意）
                </label>
                <input
                  id="new-room-description"
                  type="text"
                  maxLength={100}
                  value={roomDescription}
                  onChange={(e) => setRoomDescription(e.target.value)}
                  placeholder="例: 20秒でランダムお題を描きあおう"
                  className="w-full rounded-2xl border-2 border-[#E6DDD0] bg-[#FFFDF9] px-3.5 py-2.5 text-sm font-medium text-[#3D352E] placeholder:text-[#A89A8B] focus:border-[#D97757] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-bold text-[#6E6256]">
                  落書きが消えるまでの時間
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {ROOM_TTL_OPTIONS.map((option) => {
                    const selected = ttlHours === option.hours;
                    return (
                      <button
                        key={option.hours}
                        type="button"
                        onClick={() => setTtlHours(option.hours)}
                        aria-pressed={selected}
                        className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                          selected
                            ? "border-[#D97757] bg-[#D97757] text-white"
                            : "border-[#E0D5C3] bg-[#FFFDF9] text-[#5E5348] hover:bg-[#F1E9DC]"
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {createError && (
                <div
                  role="alert"
                  className="rounded-2xl border border-[#F0C8B8] bg-[#FAECE6] px-3.5 py-2.5 text-xs text-[#A54428]"
                >
                  <p className="font-bold">{createError.message}</p>
                  {createError.hint && (
                    <p className="mt-0.5 text-[11px] text-[#8E4934]">
                      {createError.hint}
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleToggleCreate}
                  disabled={isCreating}
                  className="rounded-full border border-[#E0D5C3] bg-[#FFFDF9] px-4 py-2 text-xs font-bold text-[#6E6256] transition hover:bg-[#F1E9DC] disabled:opacity-50"
                >
                  キャンセル
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="rounded-full bg-[#D97757] px-5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#C96747] active:scale-95 disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
                >
                  {isCreating ? "ルーム作成中..." : "つくってひらく"}
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* 3. メインCTA（フリーキャンバスへ） */}
      <section
        aria-label="すぐ落書きを始める"
        className="rounded-3xl border-2 border-[#EAD4C6] bg-[#FFFDF9] p-4 shadow-[0_10px_28px_-10px_rgba(217,119,87,0.2)] sm:p-5"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <span className="inline-block rounded-full border border-[#F0C8B8] bg-[#FAECE6] px-2.5 py-0.5 text-[11px] font-bold text-[#B85B3C]">
              白紙ページですぐ描く
            </span>
            <h2 className="text-base font-bold text-[#3D352E] sm:text-lg">
              気軽にひと描きしてみよう
            </h2>
            <p className="text-xs leading-relaxed text-[#7A6D60] sm:text-sm">
              白紙ページをすぐ開いて、ランダムなお題を20秒で描けます（DB不要）。
            </p>
          </div>

          <Link
            href={`/room/${FREE_CANVAS_ROOM_ID}`}
            className="inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-full bg-[#D97757] px-6 py-3.5 text-sm font-bold text-white shadow-[0_6px_16px_-4px_rgba(217,119,87,0.55)] transition hover:bg-[#C96747] active:scale-[0.98] sm:w-auto sm:text-base"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4 sm:h-5 sm:w-5"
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
            <span>フリーキャンバスへ</span>
          </Link>
        </div>
      </section>

      {/* 最近ひらいたルーム（ローカル履歴ショートカット） */}
      {recentRooms.length > 0 && (
        <section
          aria-label="最近ひらいたルーム"
          className="rounded-3xl border-2 border-[#E6DDD0] bg-[#FFFDF9] p-4 shadow-[0_6px_20px_-8px_rgba(92,75,56,0.1)] sm:px-5"
        >
          <p className="mb-2 text-xs font-bold text-[#6E6256]">
            最近ひらいたルーム
          </p>
          <div className="flex flex-wrap gap-2">
            {recentRooms.map((item) => (
              <Link
                key={item.code}
                href={`/room/${encodeURIComponent(item.code)}`}
                className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#E0D5C3] bg-[#FAF6F0] px-3 py-1.5 text-xs font-bold text-[#3D352E] transition hover:border-[#D97757] hover:bg-[#FAECE6]"
              >
                <span className="truncate">{item.name}</span>
                <span className="shrink-0 text-[10px] tracking-wider text-[#806238]">
                  #{item.code}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 4. 絵本の「もくじ」（Neon上の共有ルーム一覧） */}
      <section
        aria-labelledby="book-toc-heading"
        className="rounded-3xl border-2 border-[#E6DDD0] border-l-[6px] border-l-[#E5D3B8] bg-[#FFFDF9] p-4 shadow-[0_8px_24px_-10px_rgba(92,75,56,0.14)] sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-dashed border-[#EAE0D0] pb-3">
          <div className="flex items-center gap-2">
            <h2
              id="book-toc-heading"
              className="text-base font-bold text-[#3D352E] sm:text-lg"
            >
              もくじ
            </h2>
            {!isLoading && !error && (
              <span className="rounded-full border border-[#E0D5C3] bg-[#FAF6F0] px-2.5 py-0.5 text-xs font-bold tabular-nums text-[#6E6256]">
                {rooms.length}つの絵本
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => void reload()}
            disabled={isLoading}
            className="inline-flex items-center gap-1 rounded-full border border-[#E0D5C3] bg-[#FAF6F0] px-3 py-1.5 text-xs font-bold text-[#5E5348] transition hover:bg-[#F1E9DC] active:scale-95 disabled:opacity-50"
          >
            <span>{isLoading ? "読み込み中..." : "更新"}</span>
          </button>
        </div>

        {isLoading ? (
          <div className="py-8 text-center">
            <p className="text-sm font-bold text-[#6E6256]">
              もくじを読み込み中...
            </p>
            <p className="mt-1 text-xs text-[#8A7B6D]">
              データベース起動中は数秒かかることがあります
            </p>
          </div>
        ) : error ? (
          <div className="mt-3.5 space-y-3 rounded-2xl border-2 border-[#F0C8B8] bg-[#FAECE6]/70 p-4">
            <div className="space-y-1">
              <p className="text-sm font-bold text-[#A54428]">{error.message}</p>
              {error.hint && (
                <p className="text-xs leading-relaxed text-[#7A4D3E]">
                  {error.hint}
                </p>
              )}
              {error.code === "DB_NOT_CONFIGURED" && (
                <div className="mt-2 rounded-xl border border-[#EAD4C6] bg-[#FFFDF9] p-3 text-xs text-[#5E5348]">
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
              className="rounded-full bg-[#D97757] px-4 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#C96747] active:scale-95"
            >
              再試行する
            </button>
          </div>
        ) : rooms.length === 0 ? (
          <div className="py-8 text-center">
            <p className="text-sm font-bold text-[#6E6256]">
              まだ共有ルームがありません
            </p>
            <p className="mt-1 text-xs text-[#8A7B6D]">
              上の「+ ルーム作成」から最初の絵本をつくってみましょう。
            </p>
          </div>
        ) : (
          <ol className="divide-y divide-dashed divide-[#EAE0D0] pt-1">
            {rooms.map((room, index) => (
              <li key={room.id}>
                <RoomCard room={room} index={index} />
              </li>
            ))}
          </ol>
        )}
      </section>
    </main>
  );
}
