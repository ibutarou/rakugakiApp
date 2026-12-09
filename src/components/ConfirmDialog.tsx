"use client";

import { useEffect, useId } from "react";

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  description: string;
  targetSummary?: string;
  confirmLabel: string;
  processingLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "primary";
  isProcessing?: boolean;
  errorMessage?: string | null;
  errorHint?: string;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * 誤操作防止用の共通確認モーダル。
 * スマホ幅でもタップしやすいボタンサイズ・縦積みレイアウトと処理中ロックを提供する。
 */
export function ConfirmDialog({
  isOpen,
  title,
  description,
  targetSummary,
  confirmLabel,
  processingLabel = "処理中...",
  cancelLabel = "キャンセル",
  tone = "danger",
  isProcessing = false,
  errorMessage,
  errorHint,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isProcessing) {
        onCancel();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, isProcessing, onCancel]);

  if (!isOpen) return null;

  const confirmButtonClass =
    tone === "danger"
      ? "bg-[#C45230] text-white hover:bg-[#AA4324]"
      : "bg-accent text-white hover:bg-accent-strong";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#3D352E]/40 p-3 backdrop-blur-[1px] sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isProcessing) {
          onCancel();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="w-full max-w-sm rounded-2xl border border-line bg-paper p-5 text-ink shadow-xl"
      >
        <div className="space-y-2">
          <h2 id={titleId} className="text-base font-bold leading-snug">
            {title}
          </h2>

          {targetSummary && (
            <div className="rounded-xl border border-line bg-paper-warm/70 px-3 py-2 text-xs font-bold text-ink-soft">
              {targetSummary}
            </div>
          )}

          <p
            id={descriptionId}
            className="text-xs leading-relaxed text-ink-soft sm:text-[13px]"
          >
            {description}
          </p>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mt-3 rounded-xl bg-[#F6E5DD] px-3.5 py-2.5 text-xs text-[#A54428]"
          >
            <p className="font-bold break-words">{errorMessage}</p>
            {errorHint && (
              <p className="mt-0.5 text-[11px] text-[#8E4934] break-words">
                {errorHint}
              </p>
            )}
          </div>
        )}

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            disabled={isProcessing}
            className="min-h-11 w-full rounded-xl border border-line bg-paper px-4 py-2.5 text-xs font-bold text-ink-soft transition hover:border-line-strong hover:bg-paper-warm hover:text-ink active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto sm:text-sm"
          >
            {cancelLabel}
          </button>

          <button
            type="button"
            onClick={onConfirm}
            disabled={isProcessing}
            className={`min-h-11 w-full rounded-xl px-5 py-2.5 text-xs font-bold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto sm:text-sm ${confirmButtonClass}`}
          >
            {isProcessing ? processingLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
