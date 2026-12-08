"use client";

import { useEffect, useState, type FormEvent } from "react";
import { DEFAULT_AUTHOR_NAME } from "@/constants/rooms";

interface ProfileEditModalProps {
  isOpen: boolean;
  currentNickname: string;
  onClose: () => void;
  onSave: (nickname: string) => void;
}

interface ProfileEditDialogBodyProps {
  initialNickname: string;
  onClose: () => void;
  onSave: (nickname: string) => void;
}

function ProfileEditDialogBody({
  initialNickname,
  onClose,
  onSave,
}: ProfileEditDialogBodyProps) {
  const [draft, setDraft] = useState(initialNickname);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSave(draft.trim().slice(0, 24));
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#3D352E]/35 p-4 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-modal-title"
        className="w-full max-w-sm rounded-2xl bg-[#FFFDF9] p-5 text-[#3D352E]"
      >
        <div className="flex items-center justify-between gap-2 pb-3">
          <h2 id="profile-modal-title" className="text-base font-bold">
            プロフィール設定
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FAF6F0] text-[#6E6256] transition hover:bg-[#EFE7DA]"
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

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="profile-nickname-input"
                className="text-xs font-bold text-[#6E6256]"
              >
                ニックネーム（任意）
              </label>
              <span className="text-[11px] font-medium tabular-nums text-[#8A7B6D]">
                {draft.length}/24
              </span>
            </div>
            <input
              id="profile-nickname-input"
              type="text"
              maxLength={24}
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={`${DEFAULT_AUTHOR_NAME}（未入力でもOK）`}
              className="w-full rounded-xl bg-[#FAF6F0] px-3.5 py-2.5 text-sm font-medium text-[#3D352E] placeholder:text-[#A89A8B] focus:outline-none focus:ring-2 focus:ring-[#D97757]/50"
            />
            <p className="text-[11px] leading-relaxed text-[#7A6D60]">
              ルームへの投稿時に表示されます（このブラウザに保存されます）。
            </p>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <div>
              {draft.length > 0 && (
                <button
                  type="button"
                  onClick={() => setDraft("")}
                  className="rounded-full px-2.5 py-1.5 text-xs font-bold text-[#8A7B6D] transition hover:bg-[#FAF6F0] hover:text-[#3D352E]"
                >
                  クリア
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full bg-[#FAF6F0] px-4 py-2 text-xs font-bold text-[#6E6256] transition hover:bg-[#EFE7DA]"
              >
                キャンセル
              </button>
              <button
                type="submit"
                className="rounded-full bg-[#D97757] px-5 py-2 text-xs font-bold text-white transition hover:bg-[#C96747] active:scale-95"
              >
                保存する
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

/**
 * ヘッダーのプロフィール編集ボタンから開くニックネーム設定モーダル。
 */
export function ProfileEditModal({
  isOpen,
  currentNickname,
  onClose,
  onSave,
}: ProfileEditModalProps) {
  if (!isOpen) return null;

  return (
    <ProfileEditDialogBody
      initialNickname={currentNickname}
      onClose={onClose}
      onSave={onSave}
    />
  );
}
