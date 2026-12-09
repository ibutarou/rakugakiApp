"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { BookCoverPreview } from "@/components/BookCoverPreview";
import { CoverDrawCanvas } from "@/components/CoverDrawCanvas";
import {
  BOOK_COVER_COLOR_PRESETS,
  BOOK_COVER_STYLE_OPTIONS,
  isValidCoverHexColor,
  type BookCoverStyle,
} from "@/constants/bookCover";
import { updateRoomCover, ApiClientError } from "@/lib/apiClient";
import { bakePagePartsToCoverStrokes } from "@/lib/bookCoverStrokes";
import type { Stroke } from "@/types/drawing";
import type { BookPage } from "@/types/member";
import type { RoomCover, RoomSummary } from "@/types/room";

export type CoverSettingsTab = "design" | "draw";

interface CoverSettingsModalProps {
  isOpen: boolean;
  roomName: string;
  roomCode: string;
  pageCount: number;
  currentCover?: RoomCover | null;
  availablePages?: BookPage[];
  initialTab?: CoverSettingsTab;
  initialStrokesOverride?: Stroke[] | null;
  onClose: () => void;
  onSaved: (updatedRoom: RoomSummary) => void;
}

interface CoverSettingsDialogBodyProps {
  roomName: string;
  roomCode: string;
  pageCount: number;
  currentCover?: RoomCover | null;
  availablePages: BookPage[];
  initialTab: CoverSettingsTab;
  initialStrokesOverride?: Stroke[] | null;
  onClose: () => void;
  onSaved: (updatedRoom: RoomSummary) => void;
}

function CoverSettingsDialogBody({
  roomName,
  roomCode,
  pageCount,
  currentCover,
  availablePages,
  initialTab,
  initialStrokesOverride,
  onClose,
  onSaved,
}: CoverSettingsDialogBodyProps) {
  const hasSeededFromPage =
    initialStrokesOverride !== undefined && initialStrokesOverride !== null;

  const [activeTab, setActiveTab] = useState<CoverSettingsTab>(initialTab);
  const [selectedColor, setSelectedColor] = useState<string | null>(
    currentCover?.color ?? null,
  );
  const [selectedStyle, setSelectedStyle] = useState<BookCoverStyle>(
    currentCover?.style ?? "plain",
  );
  const [coverTitle, setCoverTitle] = useState<string>(
    currentCover?.title ?? "",
  );
  const [coverStrokes, setCoverStrokes] = useState<Stroke[]>(() =>
    hasSeededFromPage
      ? initialStrokesOverride
      : (currentCover?.strokes ?? []),
  );
  const [selectedSourcePageId, setSelectedSourcePageId] = useState<
    string | null
  >(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<{
    message: string;
    hint?: string;
  } | null>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isSaving) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isSaving, onClose]);

  const artworkPages = useMemo(() => {
    const candidates = availablePages
      .map((page) => ({
        page,
        bakedStrokes: bakePagePartsToCoverStrokes(page.parts, page.strokes),
      }))
      .filter((entry) => entry.bakedStrokes.length > 0);

    // 自分が描いたページを先頭に、新しいページ順で並べる
    candidates.sort((a, b) => {
      if (a.page.isSelf !== b.page.isSelf) {
        return a.page.isSelf ? -1 : 1;
      }
      return b.page.pageNumber - a.page.pageNumber;
    });

    return candidates;
  }, [availablePages]);

  const trimmedTitle = coverTitle.trim();
  const previewTitle = trimmedTitle || roomName;
  const isCustomColorActive =
    selectedColor !== null &&
    !BOOK_COVER_COLOR_PRESETS.some(
      (preset) =>
        preset.hex !== null &&
        preset.hex.toUpperCase() === selectedColor.toUpperCase(),
    );
  const customPickerValue =
    selectedColor && isValidCoverHexColor(selectedColor)
      ? selectedColor
      : "#D88263";

  const handleResetDefault = () => {
    if (isSaving) return;
    setSelectedColor(null);
    setSelectedStyle("plain");
    setCoverTitle("");
    setCoverStrokes([]);
    setSelectedSourcePageId(null);
    setSaveError(null);
  };

  const handleSelectPageArtwork = (pageId: string, strokes: Stroke[]) => {
    if (isSaving) return;
    setCoverStrokes(strokes);
    setSelectedSourcePageId(pageId);
    if (saveError) setSaveError(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSaving) return;

    setIsSaving(true);
    setSaveError(null);

    const normalizedTitle = trimmedTitle.length > 0 ? trimmedTitle : null;
    const normalizedStyle =
      selectedStyle === "plain" &&
      !selectedColor &&
      !normalizedTitle &&
      coverStrokes.length === 0
        ? null
        : selectedStyle;

    try {
      const { room } = await updateRoomCover(roomCode, {
        color: selectedColor,
        style: normalizedStyle,
        title: normalizedTitle,
        strokes: coverStrokes,
      });
      onSaved(room);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setSaveError({ message: err.message, hint: err.hint });
      } else {
        setSaveError({
          message:
            "表紙の保存に失敗しました。通信環境をご確認のうえ再試行してください。",
        });
      }
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#3D352E]/35 p-4 backdrop-blur-[1px]"
      onTouchStart={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cover-settings-title"
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-[#FFFDF9] p-5 text-[#3D352E] shadow-xl"
      >
        <div className="flex items-start justify-between gap-2 pb-3">
          <div>
            <h2 id="cover-settings-title" className="text-base font-bold">
              本の表紙を設定
            </h2>
            <p className="mt-0.5 text-xs text-[#7A6D60]">
              設定した表紙はこのルームの全員の本棚と画面に反映されます
            </p>
          </div>
          <button
            type="button"
            onClick={() => !isSaving && onClose()}
            disabled={isSaving}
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

        {/* タブ切替（デザイン / 表紙の絵） */}
        <div
          role="tablist"
          aria-label="表紙設定の切り替え"
          className="mb-4 grid grid-cols-2 gap-1 rounded-full bg-[#FAF6F0] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "design"}
            disabled={isSaving}
            onClick={() => setActiveTab("design")}
            className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
              activeTab === "design"
                ? "bg-[#FFFDF9] text-[#3D352E] ring-1 ring-[#E6DDD0]"
                : "text-[#7A6D60] hover:text-[#3D352E]"
            } disabled:opacity-60`}
          >
            デザイン
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "draw"}
            disabled={isSaving}
            onClick={() => setActiveTab("draw")}
            className={`flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition ${
              activeTab === "draw"
                ? "bg-[#FFFDF9] text-[#3D352E] ring-1 ring-[#E6DDD0]"
                : "text-[#7A6D60] hover:text-[#3D352E]"
            } disabled:opacity-60`}
          >
            <span>表紙の絵</span>
            {coverStrokes.length > 0 && (
              <span className="rounded-full bg-[#D97757]/15 px-1.5 py-0.5 text-[10px] leading-none font-bold text-[#B85B3C]">
                あり
              </span>
            )}
          </button>
        </div>

        {hasSeededFromPage && (
          <p className="mb-3 rounded-xl bg-[#E9F0E6]/85 px-3 py-2 text-[11px] font-bold text-[#3E5D42]">
            選んだページの絵を表紙にセットしました。「保存する」で全員に反映されます。
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {activeTab === "design" ? (
            <>
              {/* ライブプレビュー */}
              <div className="rounded-2xl border border-[#EAE0D0] bg-[#F5EDE0]/70 px-3 py-4">
                <div className="mx-auto w-28 sm:w-32">
                  <BookCoverPreview
                    interactive={false}
                    title={previewTitle}
                    coverColor={selectedColor}
                    coverStyle={selectedStyle}
                    coverStrokes={coverStrokes}
                    pageCount={pageCount}
                  />
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
                  {coverStrokes.length > 0 ? (
                    <>
                      <span className="rounded-full bg-[#FFFDF9]/90 px-2.5 py-1 text-[11px] font-bold text-[#5E5348] ring-1 ring-[#E2D6C5]">
                        表紙の絵あり（{coverStrokes.length}画）
                      </span>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => setActiveTab("draw")}
                        className="rounded-full bg-[#EFE7DA] px-2.5 py-1 text-[11px] font-bold text-[#4D433A] transition hover:bg-[#E7DAC7] disabled:opacity-50"
                      >
                        描き直す
                      </button>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => {
                          setCoverStrokes([]);
                          setSelectedSourcePageId(null);
                        }}
                        className="rounded-full bg-[#F6E5DD] px-2.5 py-1 text-[11px] font-bold text-[#A54428] transition hover:bg-[#EED5CA] disabled:opacity-50"
                      >
                        絵を外す
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => setActiveTab("draw")}
                      className="rounded-full bg-[#FFFDF9] px-3 py-1 text-[11px] font-bold text-[#B85B3C] ring-1 ring-[#E2C2B3] transition hover:bg-[#FDF2EC] disabled:opacity-50"
                    >
                      自分で絵を描いて表紙にする →
                    </button>
                  )}
                </div>
              </div>

              {/* 表紙カラー */}
              <div className="space-y-2">
                <span className="block text-xs font-bold text-[#6E6256]">
                  表紙カラー
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {BOOK_COVER_COLOR_PRESETS.map((preset) => {
                    const isSelected =
                      preset.hex === null
                        ? selectedColor === null
                        : selectedColor?.toUpperCase() ===
                          preset.hex.toUpperCase();
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        disabled={isSaving}
                        onClick={() => {
                          setSelectedColor(preset.hex);
                          if (saveError) setSaveError(null);
                        }}
                        aria-label={preset.label}
                        aria-pressed={isSelected}
                        title={preset.label}
                        style={{ backgroundColor: preset.swatchHex }}
                        className={`h-9 w-9 rounded-full border transition active:scale-95 disabled:opacity-50 ${
                          isSelected
                            ? "border-[#D97757] ring-2 ring-[#D97757] ring-offset-2 ring-offset-[#FFFDF9]"
                            : "border-[#D8CBB8] hover:scale-105"
                        }`}
                      />
                    );
                  })}

                  {/* カスタムカラー */}
                  <label
                    title="好きな色を選ぶ"
                    className={`relative flex h-9 w-9 cursor-pointer items-center justify-center overflow-hidden rounded-full border transition hover:scale-105 ${
                      isCustomColorActive
                        ? "border-[#D97757] ring-2 ring-[#D97757] ring-offset-2 ring-offset-[#FFFDF9]"
                        : "border-[#D8CBB8]"
                    }`}
                    style={{
                      background: isCustomColorActive
                        ? customPickerValue
                        : "conic-gradient(from 0deg, #E27D60, #E8A87C, #C38D9E, #6A8EAE, #76977A, #E27D60)",
                    }}
                  >
                    <span className="sr-only">カスタムカラーを選ぶ</span>
                    <input
                      type="color"
                      disabled={isSaving}
                      value={customPickerValue}
                      onChange={(e) => {
                        setSelectedColor(e.target.value.toUpperCase());
                        if (saveError) setSaveError(null);
                      }}
                      className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                    />
                    {!isCustomColorActive && (
                      <span
                        aria-hidden="true"
                        className="flex h-4 w-4 items-center justify-center rounded-full bg-[#FFFDF9]/90 text-[10px] font-bold text-[#5E5348]"
                      >
                        +
                      </span>
                    )}
                  </label>
                </div>
              </div>

              {/* 表紙テーマ（あしらい） */}
              <div className="space-y-2">
                <span className="block text-xs font-bold text-[#6E6256]">
                  表紙のあしらい
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {BOOK_COVER_STYLE_OPTIONS.map((option) => {
                    const isSelected = selectedStyle === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        disabled={isSaving}
                        onClick={() => {
                          setSelectedStyle(option.id);
                          if (saveError) setSaveError(null);
                        }}
                        aria-pressed={isSelected}
                        className={`flex flex-col items-start rounded-xl border px-3 py-2 text-left transition active:scale-[0.98] disabled:opacity-50 ${
                          isSelected
                            ? "border-[#D97757] bg-[#FDF2EC] text-[#3D352E]"
                            : "border-[#E6DDD0] bg-[#FAF6F0]/75 text-[#5E5348] hover:bg-[#F3EBE0]"
                        }`}
                      >
                        <span className="text-xs font-bold">{option.label}</span>
                        <span className="mt-0.5 line-clamp-1 text-[10px] text-[#7A6D60]">
                          {option.description}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 表紙タイトル */}
              <div className="space-y-1">
                <label
                  htmlFor="cover-title-input"
                  className="block text-xs font-bold text-[#6E6256]"
                >
                  表紙に表示するタイトル（任意）
                </label>
                <input
                  id="cover-title-input"
                  type="text"
                  maxLength={40}
                  disabled={isSaving}
                  value={coverTitle}
                  onChange={(e) => {
                    setCoverTitle(e.target.value);
                    if (saveError) setSaveError(null);
                  }}
                  placeholder={roomName}
                  className="w-full rounded-xl bg-[#FAF6F0] px-3.5 py-2.5 text-sm font-medium text-[#3D352E] placeholder:text-[#A89A8B] focus:outline-none focus:ring-2 focus:ring-[#D97757]/50 disabled:opacity-60"
                />
                <p className="text-[11px] text-[#8A7B6D]">
                  空欄にするとルーム名「{roomName}」が表示されます
                </p>
              </div>
            </>
          ) : (
            <>
              <CoverDrawCanvas
                strokes={coverStrokes}
                coverColor={selectedColor}
                coverStyle={selectedStyle}
                disabled={isSaving}
                onChangeStrokes={(nextStrokes) => {
                  setCoverStrokes(nextStrokes);
                  setSelectedSourcePageId(null);
                  if (saveError) setSaveError(null);
                }}
              />

              {artworkPages.length > 0 && (
                <div className="space-y-1.5 border-t border-[#EFE7DA] pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#6E6256]">
                      この本のページから選ぶ
                    </span>
                    <span className="text-[10px] text-[#8A7B6D]">
                      タップで表紙にコピー
                    </span>
                  </div>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {artworkPages.map(({ page, bakedStrokes }) => {
                      const isPicked = selectedSourcePageId === page.id;
                      return (
                        <button
                          key={page.id}
                          type="button"
                          disabled={isSaving}
                          onClick={() =>
                            handleSelectPageArtwork(page.id, bakedStrokes)
                          }
                          aria-pressed={isPicked}
                          className={`group relative w-16 shrink-0 rounded-xl p-1 text-left transition active:scale-95 disabled:opacity-50 ${
                            isPicked
                              ? "bg-[#FDF2EC] ring-2 ring-[#D97757]"
                              : "bg-[#FAF6F0] ring-1 ring-[#E6DDD0] hover:bg-[#F3EBE0]"
                          }`}
                        >
                          <BookCoverPreview
                            interactive={false}
                            hideStatusBadge
                            title=""
                            coverColor={selectedColor}
                            coverStyle={selectedStyle}
                            coverStrokes={bakedStrokes}
                            pageCount={0}
                          />
                          <div className="mt-1 flex items-center justify-between gap-0.5 text-[9px] font-bold text-[#6E6256]">
                            <span className="truncate tabular-nums">
                              p.{page.pageNumber}
                            </span>
                            {page.isSelf && (
                              <span className="shrink-0 rounded-full bg-[#D97757]/15 px-1 text-[8px] text-[#B85B3C]">
                                自分
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}

          {saveError && (
            <div
              role="alert"
              className="rounded-xl bg-[#F6E5DD] px-3.5 py-2.5 text-xs text-[#A54428]"
            >
              <p className="font-bold">{saveError.message}</p>
              {saveError.hint && (
                <p className="mt-0.5 text-[11px] text-[#8E4934]">
                  {saveError.hint}
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EFE7DA] pt-3">
            <button
              type="button"
              onClick={handleResetDefault}
              disabled={isSaving}
              className="rounded-full px-2.5 py-1.5 text-xs font-bold text-[#7A6D60] transition hover:bg-[#FAF6F0] hover:text-[#3D352E] disabled:opacity-50"
            >
              デフォルトに戻す
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSaving}
                className="rounded-full bg-[#FAF6F0] px-4 py-2 text-xs font-bold text-[#6E6256] transition hover:bg-[#EFE7DA] disabled:opacity-50"
              >
                キャンセル
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="rounded-full bg-[#D97757] px-5 py-2 text-xs font-bold text-white transition hover:bg-[#C96747] active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSaving ? "保存中..." : "保存する"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

/**
 * 共有ルーム（1冊の本）の表紙カラー・テーマ・タイトル・手描きイラストを編集して保存するモーダル。
 */
export function CoverSettingsModal({
  isOpen,
  roomName,
  roomCode,
  pageCount,
  currentCover,
  availablePages = [],
  initialTab = "design",
  initialStrokesOverride,
  onClose,
  onSaved,
}: CoverSettingsModalProps) {
  if (!isOpen) return null;

  return (
    <CoverSettingsDialogBody
      roomName={roomName}
      roomCode={roomCode}
      pageCount={pageCount}
      currentCover={currentCover}
      availablePages={availablePages}
      initialTab={initialTab}
      initialStrokesOverride={initialStrokesOverride}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}
