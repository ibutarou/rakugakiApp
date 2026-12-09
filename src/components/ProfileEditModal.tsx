"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Icon } from "@/components/ui/Icon";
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
        className="w-full max-w-sm rounded-2xl border border-line bg-paper p-5 text-ink shadow-xl"
      >
        <div className="flex items-center justify-between gap-2 pb-3">
          <h2 id="profile-modal-title" className="text-base font-bold">
            プロフィール設定
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-line bg-paper-warm/70 text-ink-soft transition hover:border-line-strong hover:bg-paper-deep hover:text-ink"
          >
            <Icon name="close" size="sm" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="profile-nickname-input"
                className="text-xs font-bold text-ink-soft"
              >
                ニックネーム（任意）
              </label>
              <span className="text-[11px] font-medium tabular-nums text-ink-faint">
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
              className="w-full rounded-xl border border-line bg-paper-warm/60 px-3.5 py-2.5 text-sm font-medium text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
            />
            <p className="text-[11px] leading-relaxed text-ink-soft">
              描いたページの作者名として表示されます（この端末に保存されます）。
            </p>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <div>
              {draft.length > 0 && (
                <button
                  type="button"
                  onClick={() => setDraft("")}
                  className="rounded-lg px-2.5 py-1.5 text-xs font-bold text-ink-faint transition hover:bg-paper-warm hover:text-ink"
                >
                  クリア
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-line bg-paper px-4 py-2 text-xs font-bold text-ink-soft transition hover:border-line-strong hover:bg-paper-warm hover:text-ink"
              >
                キャンセル
              </button>
              <button
                type="submit"
                className="rounded-xl bg-accent px-5 py-2 text-xs font-bold text-white transition hover:bg-accent-strong active:scale-95"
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
