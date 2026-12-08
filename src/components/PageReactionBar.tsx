"use client";

import { useEffect, useRef, useState } from "react";
import {
  ReactionDrawModal,
  type ReactionDrawModalMode,
} from "@/components/ReactionDrawModal";
import { ReactionStrokeThumbnail } from "@/components/ReactionStrokeThumbnail";
import {
  ReactionSymbolIcon,
  ReactionTriggerIcon,
} from "@/components/ReactionSymbolIcon";
import {
  FREE_REACTION_META,
  REACTION_PRESETS,
  getReactionKindLabel,
} from "@/constants/reactions";
import type { Stroke } from "@/types/drawing";
import type {
  PageReactionRecord,
  ReactionKind,
  ReactionPresetId,
  ReactionPresetMap,
} from "@/types/reaction";

interface PageReactionBarProps {
  pageId: string;
  reactions: PageReactionRecord[];
  presets: ReactionPresetMap;
  myReactionId: string | null;
  isSubmitting: boolean;
  submittingKey: string | null;
  errorMessage: string | null;
  onClearError: () => void;
  onSavePreset: (presetId: ReactionPresetId, strokes: Stroke[]) => void;
  onSendReaction: (
    pageId: string,
    kind: ReactionKind,
    strokes: Stroke[],
  ) => Promise<boolean>;
  onSaveAndSendPreset: (
    pageId: string,
    presetId: ReactionPresetId,
    strokes: Stroke[],
  ) => Promise<boolean>;
  onDeleteReaction: (pageId: string, reactionId: string) => Promise<boolean>;
}

/**
 * 閲覧ページのイラスト下部に表示するリアクションバー。
 * 普段は付与済みスタンプ＋トリガーボタンのみ表示し、押下で記号のみの候補ポップオーバーを開く。
 */
export function PageReactionBar({
  pageId,
  reactions,
  presets,
  myReactionId,
  isSubmitting,
  submittingKey,
  errorMessage,
  onClearError,
  onSavePreset,
  onSendReaction,
  onSaveAndSendPreset,
  onDeleteReaction,
}: PageReactionBarProps) {
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [isRedrawMode, setIsRedrawMode] = useState(false);
  const [modalMode, setModalMode] = useState<ReactionDrawModalMode | null>(
    null,
  );
  const panelRef = useRef<HTMLElement | null>(null);

  const hasAnySavedPreset = REACTION_PRESETS.some((preset) =>
    Boolean(presets[preset.id]),
  );

  useEffect(() => {
    if (!isPickerOpen || modalMode) return;

    const handleOutsidePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (panelRef.current && target && !panelRef.current.contains(target)) {
        setIsPickerOpen(false);
        setIsRedrawMode(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsPickerOpen(false);
        setIsRedrawMode(false);
      }
    };

    document.addEventListener("pointerdown", handleOutsidePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handleOutsidePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isPickerOpen, modalMode]);

  const handleTogglePicker = () => {
    if (isSubmitting) return;
    onClearError();
    setIsPickerOpen((prev) => {
      const next = !prev;
      if (!next) {
        setIsRedrawMode(false);
      }
      return next;
    });
  };

  const handlePresetClick = (presetId: ReactionPresetId) => {
    if (isSubmitting) return;
    onClearError();
    setIsPickerOpen(false);

    const saved = presets[presetId];
    if (!saved) {
      setIsRedrawMode(false);
      setModalMode({ kind: "preset", presetId, isRedraw: false });
      return;
    }

    if (isRedrawMode) {
      setModalMode({
        kind: "preset",
        presetId,
        isRedraw: true,
        existingStrokes: saved.strokes,
      });
      return;
    }

    void onSendReaction(pageId, presetId, saved.strokes);
  };

  const handleOpenFreeDraw = () => {
    if (isSubmitting) return;
    onClearError();
    setIsPickerOpen(false);
    setIsRedrawMode(false);
    setModalMode({ kind: "free" });
  };

  const handleSubmitPreset = async (
    presetId: ReactionPresetId,
    strokes: Stroke[],
  ): Promise<boolean> => {
    const ok = await onSaveAndSendPreset(pageId, presetId, strokes);
    if (ok) {
      setIsRedrawMode(false);
    }
    return ok;
  };

  const handleSavePresetOnly = (
    presetId: ReactionPresetId,
    strokes: Stroke[],
  ) => {
    onSavePreset(presetId, strokes);
    setIsRedrawMode(false);
  };

  const handleSubmitFree = async (strokes: Stroke[]): Promise<boolean> => {
    return onSendReaction(pageId, "free", strokes);
  };

  return (
    <section
      ref={panelRef}
      data-reaction-panel
      aria-label="手書きリアクション"
      className="relative shrink-0 border-t border-[#E6DDD0]/80 pt-2"
    >
      {/* 候補ポップオーバー（リアクションボタン押下で展開・記号のみ） */}
      {isPickerOpen && (
        <div
          role="region"
          aria-label="リアクション候補"
          className="absolute bottom-full right-0 left-0 z-30 mb-2 rounded-2xl border border-[#E6DDD0] bg-[#FFFDF9]/95 p-2.5 shadow-lg backdrop-blur-xs"
        >
          {hasAnySavedPreset && (
            <div className="mb-2 flex justify-end">
              <button
                type="button"
                onClick={() => setIsRedrawMode((prev) => !prev)}
                disabled={isSubmitting}
                aria-pressed={isRedrawMode}
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold transition active:scale-95 disabled:opacity-50 ${
                  isRedrawMode
                    ? "bg-[#D97757] text-white"
                    : "bg-[#EFE7DA]/85 text-[#5E5348] hover:bg-[#E7DAC7]"
                }`}
              >
                {isRedrawMode ? "完了" : "描き直す"}
              </button>
            </div>
          )}

          <div className="grid grid-cols-4 gap-1.5 min-[420px]:grid-cols-7">
            {REACTION_PRESETS.map((preset) => {
              const saved = presets[preset.id];
              const isSendingThis = submittingKey === `${pageId}:${preset.id}`;

              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handlePresetClick(preset.id)}
                  disabled={isSubmitting}
                  title={preset.label}
                  aria-label={
                    saved
                      ? isRedrawMode
                        ? `${preset.label}を描き直す`
                        : `${preset.label}を送る`
                      : `${preset.label}を手書き作成して送る`
                  }
                  className={`relative flex h-11 items-center justify-center rounded-xl transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 ${
                    saved
                      ? isRedrawMode
                        ? "border border-dashed border-[#D97757] bg-[#FDF4EF] hover:bg-[#FAE8E0]"
                        : "border border-[#E6DDD0] bg-[#FAF6F0]/60 hover:border-[#D5C9B8] hover:bg-[#EFE7DA]/65"
                      : "border border-dashed border-[#D9CEBF] bg-[#FAF6F0]/80 hover:border-[#C7B9A7] hover:bg-[#F2E9DB]/60"
                  }`}
                >
                  {saved ? (
                    <ReactionStrokeThumbnail
                      strokes={saved.strokes}
                      label={`${preset.label}の手書きスタンプ`}
                      className={`h-8 w-8 ${isSendingThis ? "animate-pulse" : ""}`}
                    />
                  ) : (
                    <span style={{ color: preset.defaultColor }}>
                      <ReactionSymbolIcon
                        kind={preset.id}
                        className="h-6 w-6"
                      />
                    </span>
                  )}

                  {!saved && (
                    <span
                      aria-hidden="true"
                      className="absolute right-1 top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#EFE7DA] text-[9px] font-bold leading-none text-[#7A6D60]"
                    >
                      +
                    </span>
                  )}

                  {saved && isRedrawMode && (
                    <span
                      aria-hidden="true"
                      className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#D97757] text-white"
                    >
                      <ReactionSymbolIcon kind="free" className="h-2.5 w-2.5" />
                    </span>
                  )}
                </button>
              );
            })}

            <button
              type="button"
              onClick={handleOpenFreeDraw}
              disabled={isSubmitting}
              title={FREE_REACTION_META.label}
              aria-label="自由描きリアクションを描いて送る"
              className="col-span-2 flex h-11 items-center justify-center rounded-xl border border-dashed border-[#C7B9A7] bg-[#F2E9DB]/65 text-[#5E5348] transition hover:border-[#A89A8B] hover:bg-[#EFE7DA] active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 min-[420px]:col-span-1"
            >
              <ReactionSymbolIcon
                kind="free"
                className={`h-5 w-5 ${
                  submittingKey === `${pageId}:free` ? "animate-pulse" : ""
                }`}
              />
            </button>
          </div>
        </div>
      )}

      {errorMessage && (
        <p
          role="alert"
          className="mb-1.5 rounded-lg bg-[#F6E5DD] px-2.5 py-1 text-[11px] font-bold text-[#A54428]"
        >
          {errorMessage}
        </p>
      )}

      {/* 1行のコンパクトバー（付与済みスタンプ + リアクションボタン） */}
      <div className="flex items-center gap-2">
        {reactions.length > 0 ? (
          <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5">
            {reactions.map((reaction) => {
              const kindLabel = getReactionKindLabel(reaction.kind);
              const isMine = reaction.id === myReactionId;
              const isDeletingThis =
                submittingKey === `${pageId}:delete:${reaction.id}`;
              return (
                <div
                  key={reaction.id}
                  title={`${reaction.authorName}`}
                  className={`flex shrink-0 items-center gap-1 rounded-xl border bg-[#FFFDF9]/90 px-1.5 py-1 ${
                    isMine ? "border-[#D97757]/55" : "border-[#E6DDD0]/80"
                  }`}
                >
                  <ReactionStrokeThumbnail
                    strokes={reaction.strokes}
                    label={`${reaction.authorName}の${kindLabel}リアクション`}
                    className={`h-8 w-8 ${isDeletingThis ? "animate-pulse" : ""}`}
                  />
                  <span className="max-w-[4rem] truncate text-[10px] font-medium text-[#6E6256]">
                    {reaction.authorName}
                  </span>
                  {isMine && (
                    <button
                      type="button"
                      onClick={() => {
                        if (isSubmitting) return;
                        onClearError();
                        void onDeleteReaction(pageId, reaction.id);
                      }}
                      disabled={isSubmitting}
                      aria-label="自分のリアクションを削除"
                      title="削除"
                      className="ml-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[#8A7B6D] transition hover:bg-[#F5E4DC] hover:text-[#A54428] active:scale-95 disabled:opacity-40"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        className="h-3 w-3"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M18 6 6 18" />
                        <path d="m6 6 12 12" />
                      </svg>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex-1" />
        )}

        <button
          type="button"
          onClick={handleTogglePicker}
          disabled={isSubmitting}
          aria-expanded={isPickerOpen}
          aria-haspopup="true"
          aria-label="リアクションを選ぶ"
          title="リアクション"
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 ${
            isPickerOpen
              ? "bg-[#D97757] text-white"
              : "bg-[#EFE7DA] text-[#5E5348] hover:bg-[#E7DAC7]"
          }`}
        >
          <ReactionTriggerIcon
            className={`h-5 w-5 ${isSubmitting ? "animate-pulse" : ""}`}
          />
        </button>
      </div>

      <ReactionDrawModal
        mode={modalMode}
        isSubmitting={isSubmitting}
        onClose={() => setModalMode(null)}
        onSavePresetOnly={handleSavePresetOnly}
        onSubmitPreset={handleSubmitPreset}
        onSubmitFree={handleSubmitFree}
      />
    </section>
  );
}
