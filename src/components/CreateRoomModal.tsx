"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  BOOK_COVER_COLOR_PRESETS,
  BOOK_COVER_STYLE_OPTIONS,
  type BookCoverStyle,
} from "@/constants/bookCover";
import { ApiClientError, fetchRoomDetail } from "@/lib/apiClient";
import type { CreateRoomInput, RoomSummary } from "@/types/room";

export type RoomModalTab = "join" | "create";

interface CreateRoomModalProps {
  isOpen: boolean;
  initialTab?: RoomModalTab;
  onClose: () => void;
  onCreateRoom: (input: CreateRoomInput) => Promise<RoomSummary>;
  onCreated: (room: RoomSummary) => void;
  onJoined: (room: {
    code: string;
    name?: string;
    isFreeCanvas?: boolean;
  }) => void;
}

interface CreateRoomDialogBodyProps {
  initialTab: RoomModalTab;
  onClose: () => void;
  onCreateRoom: (input: CreateRoomInput) => Promise<RoomSummary>;
  onCreated: (room: RoomSummary) => void;
  onJoined: (room: {
    code: string;
    name?: string;
    isFreeCanvas?: boolean;
  }) => void;
}

function normalizeCodeInput(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 12);
}

function CreateRoomDialogBody({
  initialTab,
  onClose,
  onCreateRoom,
  onCreated,
  onJoined,
}: CreateRoomDialogBodyProps) {
  const [activeTab, setActiveTab] = useState<RoomModalTab>(initialTab);

  const [joinCode, setJoinCode] = useState("");
  const [isJoining, setIsJoining] = useState(false);
  const [joinError, setJoinError] = useState<{
    message: string;
    hint?: string;
  } | null>(null);

  const [roomName, setRoomName] = useState("");
  const [roomDescription, setRoomDescription] = useState("");
  const [coverColor, setCoverColor] = useState<string | null>(null);
  const [coverStyle, setCoverStyle] = useState<BookCoverStyle>("plain");
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<{
    message: string;
    hint?: string;
  } | null>(null);

  const isBusy = isCreating || isJoining;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isBusy) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isBusy, onClose]);

  const handleJoinSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const code = normalizeCodeInput(joinCode);
    if (code.length < 4) {
      setJoinError({
        message: "4〜12桁のルームコードを入力してください。",
      });
      return;
    }

    if (code === "FREE") {
      onJoined({ code: "FREE", isFreeCanvas: true });
      return;
    }

    setIsJoining(true);
    setJoinError(null);

    try {
      const detail = await fetchRoomDetail(code);
      onJoined({ code: detail.room.code, name: detail.room.name });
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

  const handleCreateSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = roomName.trim();
    if (!trimmed) {
      setCreateError({ message: "ルーム名を入力してください。" });
      return;
    }

    setIsCreating(true);
    setCreateError(null);

    try {
      const hasCustomCover = coverColor !== null || coverStyle !== "plain";
      const created = await onCreateRoom({
        name: trimmed,
        description: roomDescription.trim(),
        ...(hasCustomCover
          ? {
              cover: {
                color: coverColor,
                style: coverStyle,
              },
            }
          : {}),
      });
      onCreated(created);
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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#3D352E]/35 p-4 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isBusy) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="room-modal-title"
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-[#FFFDF9] p-5 text-[#3D352E]"
      >
        <div className="flex items-start justify-between gap-2 pb-3">
          <div>
            <h2 id="room-modal-title" className="text-base font-bold">
              {activeTab === "join"
                ? "コードで本に参加する"
                : "あたらしい本（ルーム）をつくる"}
            </h2>
            <p className="mt-0.5 text-xs text-[#7A6D60]">
              {activeTab === "join"
                ? "友達から共有されたコードを入力してください（ログイン不要）"
                : "6桁のルームコードを発行して友達に送れます"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => !isBusy && onClose()}
            disabled={isBusy}
            aria-label="閉じる"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FAF6F0] text-[#6E6256] transition hover:bg-[#EFE7DA] disabled:opacity-50"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>

        {/* タブ切替（参加 / 作成） */}
        <div
          role="tablist"
          aria-label="ルーム操作の切り替え"
          className="mb-4 grid grid-cols-2 gap-1 rounded-full bg-[#FAF6F0] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "join"}
            disabled={isBusy}
            onClick={() => setActiveTab("join")}
            className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
              activeTab === "join"
                ? "bg-[#FFFDF9] text-[#3D352E] ring-1 ring-[#E6DDD0]"
                : "text-[#7A6D60] hover:text-[#3D352E]"
            } disabled:opacity-60`}
          >
            コードで参加
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "create"}
            disabled={isBusy}
            onClick={() => setActiveTab("create")}
            className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
              activeTab === "create"
                ? "bg-[#FFFDF9] text-[#3D352E] ring-1 ring-[#E6DDD0]"
                : "text-[#7A6D60] hover:text-[#3D352E]"
            } disabled:opacity-60`}
          >
            本をつくる
          </button>
        </div>

        {activeTab === "join" ? (
          <form onSubmit={handleJoinSubmit} className="space-y-3.5">
            <div className="space-y-1">
              <label
                htmlFor="join-room-code"
                className="block text-xs font-bold text-[#6E6256]"
              >
                ルームコード（4〜12桁）
              </label>
              <input
                id="join-room-code"
                type="text"
                inputMode="text"
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                maxLength={12}
                autoFocus
                value={joinCode}
                onChange={(e) => {
                  setJoinCode(normalizeCodeInput(e.target.value));
                  if (joinError) setJoinError(null);
                }}
                placeholder="例: AB3K7Q"
                className="w-full rounded-xl bg-[#FAF6F0] px-3.5 py-2.5 text-sm font-bold tracking-widest text-[#3D352E] uppercase placeholder:font-medium placeholder:tracking-normal placeholder:text-[#A89A8B] focus:outline-none focus:ring-2 focus:ring-[#6A8EAE]/60"
              />
            </div>

            {joinError && (
              <div
                role="alert"
                className="rounded-xl bg-[#F6E5DD] px-3.5 py-2.5 text-xs text-[#A54428]"
              >
                <p className="font-bold">{joinError.message}</p>
                {joinError.hint && (
                  <p className="mt-0.5 text-[11px] text-[#8E4934]">
                    {joinError.hint}
                  </p>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                disabled={isJoining}
                className="rounded-full bg-[#FAF6F0] px-4 py-2 text-xs font-bold text-[#6E6256] transition hover:bg-[#EFE7DA] disabled:opacity-50"
              >
                キャンセル
              </button>
              <button
                type="submit"
                disabled={isJoining}
                className="rounded-full bg-[#6A8EAE] px-5 py-2 text-xs font-bold text-white transition hover:bg-[#5B7E9E] active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isJoining ? "ルームを確認中..." : "参加する"}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleCreateSubmit} className="space-y-3.5">
            <div className="space-y-1">
              <label
                htmlFor="new-room-name"
                className="block text-xs font-bold text-[#6E6256]"
              >
                本のタイトル（ルーム名・必須）
              </label>
              <input
                id="new-room-name"
                type="text"
                maxLength={40}
                autoFocus
                value={roomName}
                onChange={(e) => {
                  setRoomName(e.target.value);
                  if (createError) setCreateError(null);
                }}
                placeholder="例: 放課後らくがき絵本"
                className="w-full rounded-xl bg-[#FAF6F0] px-3.5 py-2.5 text-sm font-medium text-[#3D352E] placeholder:text-[#A89A8B] focus:outline-none focus:ring-2 focus:ring-[#D97757]/50"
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
                placeholder="例: 20秒で今の気分を描きあおう"
              className="w-full rounded-xl bg-[#FAF6F0] px-3.5 py-2.5 text-sm font-medium text-[#3D352E] placeholder:text-[#A89A8B] focus:outline-none focus:ring-2 focus:ring-[#D97757]/50"
            />
          </div>

          <div className="space-y-2 rounded-xl bg-[#FAF6F0]/85 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#6E6256]">
                本の表紙（任意）
              </span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#7A6D60]">
                <span
                  aria-hidden="true"
                  style={{ backgroundColor: coverColor ?? "#FFFDF8" }}
                  className="inline-block h-4 w-3 rounded-r-[3px] rounded-l-[1.5px] border border-[#CDBCA5] shadow-2xs"
                />
                {BOOK_COVER_STYLE_OPTIONS.find((s) => s.id === coverStyle)?.label}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {BOOK_COVER_COLOR_PRESETS.map((preset) => {
                const isSelected =
                  preset.hex === null
                    ? coverColor === null
                    : coverColor?.toUpperCase() === preset.hex.toUpperCase();
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={isCreating}
                    onClick={() => setCoverColor(preset.hex)}
                    aria-label={preset.label}
                    aria-pressed={isSelected}
                    title={preset.label}
                    style={{ backgroundColor: preset.swatchHex }}
                    className={`h-7 w-7 rounded-full border transition active:scale-95 disabled:opacity-50 ${
                      isSelected
                        ? "border-[#D97757] ring-2 ring-[#D97757] ring-offset-1 ring-offset-[#FAF6F0]"
                        : "border-[#D8CBB8] hover:scale-105"
                    }`}
                  />
                );
              })}
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {BOOK_COVER_STYLE_OPTIONS.map((option) => {
                const isSelected = coverStyle === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    disabled={isCreating}
                    onClick={() => setCoverStyle(option.id)}
                    aria-pressed={isSelected}
                    className={`rounded-lg border px-2 py-1 text-[11px] font-bold transition active:scale-95 disabled:opacity-50 ${
                      isSelected
                        ? "border-[#D97757] bg-[#FDF2EC] text-[#3D352E]"
                        : "border-[#E6DDD0] bg-[#FFFDF9] text-[#6E6256] hover:bg-[#F3EBE0]"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <p className="rounded-xl bg-[#FAF6F0] px-3 py-2 text-[11px] leading-relaxed text-[#6E6256]">
              描いたページは消えずにずっとこの本にたまっていきます。
            </p>

            {createError && (
              <div
                role="alert"
                className="rounded-xl bg-[#F6E5DD] px-3.5 py-2.5 text-xs text-[#A54428]"
              >
                <p className="font-bold">{createError.message}</p>
                {createError.hint && (
                  <p className="mt-0.5 text-[11px] text-[#8E4934]">
                    {createError.hint}
                  </p>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                disabled={isCreating}
                className="rounded-full bg-[#FAF6F0] px-4 py-2 text-xs font-bold text-[#6E6256] transition hover:bg-[#EFE7DA] disabled:opacity-50"
              >
                キャンセル
              </button>
              <button
                type="submit"
                disabled={isCreating}
                className="rounded-full bg-[#D97757] px-5 py-2 text-xs font-bold text-white transition hover:bg-[#C96747] active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isCreating ? "本を作成中..." : "つくってひらく"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

/**
 * ルームコード参加・新規共有ルーム作成モーダル。
 */
export function CreateRoomModal({
  isOpen,
  initialTab = "join",
  onClose,
  onCreateRoom,
  onCreated,
  onJoined,
}: CreateRoomModalProps) {
  if (!isOpen) return null;

  return (
    <CreateRoomDialogBody
      initialTab={initialTab}
      onClose={onClose}
      onCreateRoom={onCreateRoom}
      onCreated={onCreated}
      onJoined={onJoined}
    />
  );
}
