"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import {
  CoverSettingsModal,
  type CoverSettingsTab,
} from "@/components/CoverSettingsModal";
import { DrawingCanvas } from "@/components/DrawingCanvas";
import { MemberTileCanvas } from "@/components/MemberTileCanvas";
import { PageComposeStage } from "@/components/PageComposeStage";
import { resolveRoomCoverColor } from "@/constants/bookCover";
import { PageReactionBar } from "@/components/PageReactionBar";
import { ResultPanel } from "@/components/ResultPanel";
import { ShareModal, type ShareTarget } from "@/components/ShareModal";
import { Toolbar } from "@/components/Toolbar";
import { TraceImageControls } from "@/components/TraceImageControls";
import { usePagePlayback } from "@/hooks/useStrokePlayback";
import { hasViewedPage, markPageAsViewed } from "@/lib/clientStorage";
import { bakePagePartsToCoverStrokes } from "@/lib/bookCoverStrokes";
import { normalizePageParts } from "@/lib/pageParts";
import type {
  PageDrawingPart,
  PagePartTransform,
  PlaybackSpeed,
  PlaybackStatus,
  SessionPhase,
  Stroke,
  StrokePoint,
} from "@/types/drawing";
import type { BookPage } from "@/types/member";
import type {
  ReactionKind,
  ReactionPresetId,
  ReactionPresetMap,
} from "@/types/reaction";
import type { RoomCover, RoomSummary } from "@/types/room";

const SWIPE_THRESHOLD_PX = 48;

export interface BlankPageControls {
  editorMode: "draw" | "compose";
  parts: PageDrawingPart[];
  selectedPartId: string | null;
  maxParts: number;
  phase: SessionPhase;
  remainingMs: number;
  strokes: Stroke[];
  activeStroke: Stroke | null;
  selectedColor: string;
  selectedSizeRatio: number;
  playbackStatus: PlaybackStatus;
  playbackSpeed: PlaybackSpeed;
  playbackTimeMs: number | null;
  playbackProgress: number;
  authorName: string;
  isSubmitting: boolean;
  submitError: { message: string; hint?: string } | null;
  traceImage: HTMLImageElement | null;
  isTraceImageLoading: boolean;
  traceImageError: string | null;
  getElapsedMs: () => number;
  onBeginStroke: (color: string, sizeRatio: number, point: StrokePoint) => void;
  onAppendPoint: (point: StrokePoint) => void;
  onEndStroke: () => void;
  onCancelStroke: () => void;
  onUndo: () => void;
  onFinishEarly: () => void;
  onReset: () => void;
  onSelectColor: (hex: string) => void;
  onSelectSize: (sizeRatio: number) => void;
  onTogglePlayback: () => void;
  onReplay: () => void;
  onSubmitPage: () => void;
  onSelectTraceFile: (file: File | null) => void;
  onClearTraceImage: () => void;
  onSelectPart: (partId: string | null, bringToFront?: boolean) => void;
  onUpdatePartTransform: (
    partId: string,
    nextTransform: PagePartTransform,
  ) => void;
  onDeletePart: (partId: string) => void;
  onStartAddPart: () => void;
  onCancelAddPart: () => void;
}

export interface PageReactionControls {
  presets: ReactionPresetMap;
  myPageReactions: Record<string, string>;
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

interface BookPageContentProps {
  page: BookPage;
  reactionControls?: PageReactionControls;
  isDeletingPage?: boolean;
  onOpenShare: () => void;
  onUseAsCover?: (page: BookPage) => void;
  onRequestDelete?: (page: BookPage) => void;
}

/**
 * 絵本の1ページ分の描画内容と初回閲覧時の自動軌跡再生。
 * page.id ごとにマウントし直すことでページめくり時に再生状態を初期化する。
 */
function BookPageContent({
  page,
  reactionControls,
  isDeletingPage = false,
  onOpenShare,
  onUseAsCover,
  onRequestDelete,
}: BookPageContentProps) {
  const [shouldAutoPlay] = useState(() => !hasViewedPage(page.id));
  const handlePlaybackComplete = useCallback(() => {
    markPageAsViewed(page.id);
  }, [page.id]);

  const pageParts = useMemo(
    () => normalizePageParts(page.parts, page.strokes),
    [page.parts, page.strokes],
  );
  const playback = usePagePlayback(pageParts, {
    autoPlay: shouldAutoPlay,
    onComplete: handlePlaybackComplete,
  });

  const timeLabel = page.dateTimeLabel || page.metaLabel;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* 投稿メタ情報 */}
      <div className="shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={`max-w-[11rem] truncate rounded-full px-2.5 py-0.5 text-[11px] font-bold ${page.accentClass}`}
            >
              {page.name}
            </span>
            {timeLabel && (
              <span className="truncate text-[11px] font-medium text-[#8A7B6D]">
                {page.dateTimeLabel ? (
                  <time dateTime={page.createdAt} className="tabular-nums">
                    {page.dateTimeLabel}
                  </time>
                ) : (
                  page.metaLabel
                )}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {onUseAsCover && (
              <button
                type="button"
                onClick={() => onUseAsCover(page)}
                disabled={pageParts.length === 0 || isDeletingPage}
                aria-label="この絵を表紙に登録"
                title="表紙にする"
                className="flex h-8 items-center gap-1 rounded-full bg-[#EFE7DA]/85 px-2.5 text-[11px] font-bold text-[#5E5348] transition hover:bg-[#E7DAC7] active:scale-95 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-3.5 w-3.5 shrink-0"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
                </svg>
                <span>表紙にする</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenShare}
              disabled={pageParts.length === 0 || isDeletingPage}
              aria-label={`${page.name}のページをSNSへシェア`}
              title="シェア"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E9F0E6] text-[#3E5E42] transition hover:bg-[#DCE8D8] active:scale-95 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-3.5 w-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
                <polyline points="16 6 12 2 8 6" />
                <line x1="12" x2="12" y1="2" y2="15" />
              </svg>
            </button>

            {page.isSelf && onRequestDelete && (
              <button
                type="button"
                onClick={() => onRequestDelete(page)}
                disabled={isDeletingPage || Boolean(reactionControls?.isSubmitting)}
                aria-label={`p.${page.pageNumber}の自分のページを削除`}
                title="削除"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F6E5DD] text-[#A54428] transition hover:bg-[#EED5CA] active:scale-95 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-3.5 w-3.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M3 6h18" />
                  <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
                  <path d="M10 11v6" />
                  <path d="M14 11v6" />
                </svg>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* メインの3:4開いた本ページ */}
      <div className="flex min-h-0 flex-1 items-center justify-center px-1.5 py-2 sm:py-3">
        <MemberTileCanvas
          memberName={page.name}
          strokes={page.strokes}
          parts={pageParts}
          displayTimeMs={playback.currentTimeMs ?? undefined}
          emptyMessage="線はまだ描かれませんでした"
        />
      </div>

      {/* イラストを隠さない下部リアクション帯・選択パネル */}
      {reactionControls && (
        <PageReactionBar
          pageId={page.id}
          reactions={page.reactions}
          presets={reactionControls.presets}
          myReactionId={reactionControls.myPageReactions[page.id] ?? null}
          isSubmitting={reactionControls.isSubmitting}
          submittingKey={reactionControls.submittingKey}
          errorMessage={reactionControls.errorMessage}
          onClearError={reactionControls.onClearError}
          onSavePreset={reactionControls.onSavePreset}
          onSendReaction={reactionControls.onSendReaction}
          onSaveAndSendPreset={reactionControls.onSaveAndSendPreset}
          onDeleteReaction={reactionControls.onDeleteReaction}
        />
      )}
    </div>
  );
}

interface BlankDrawingPageContentProps {
  blankPage: BlankPageControls;
  onOpenShare: () => void;
}

/**
 * 本の最後に並ぶ「空いている白紙ページ」の描画・ツール操作エリア。
 */
function BlankDrawingPageContent({
  blankPage,
  onOpenShare,
}: BlankDrawingPageContentProps) {
  const remainingSec = Math.ceil(blankPage.remainingMs / 1000);
  const isUrgent =
    blankPage.phase === "drawing" && blankPage.remainingMs <= 5000;

  if (blankPage.editorMode === "compose") {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        {/* 配置ステージ用の最小限のパーツ選択・枚数インジケータ */}
        <div className="flex min-h-7 shrink-0 items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {blankPage.parts.length >= 2 &&
              blankPage.parts.map((part, idx) => {
                const isSelected = part.id === blankPage.selectedPartId;
                return (
                  <button
                    key={part.id}
                    type="button"
                    disabled={blankPage.isSubmitting}
                    onClick={() => blankPage.onSelectPart(part.id, true)}
                    aria-label={`${idx + 1}枚目の絵を選択して手前に表示`}
                    aria-pressed={isSelected}
                    className={`flex h-6 min-w-6 items-center justify-center rounded-full px-2 text-[11px] font-bold tabular-nums transition active:scale-95 ${
                      isSelected
                        ? "bg-[#6A8EAE] text-white"
                        : "bg-[#EFE7DA]/85 text-[#5E5348] hover:bg-[#E7DAC7]"
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
          </div>

          <span className="rounded-full bg-[#EFE7DA]/80 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-[#7A6D60]">
            {blankPage.parts.length}/{blankPage.maxParts}
          </span>
        </div>

        {/* 中央のページ配置ステージ */}
        <div className="flex min-h-0 flex-1 items-center justify-center px-1.5 py-1.5 sm:py-2">
          <PageComposeStage
            compact
            parts={blankPage.parts}
            selectedPartId={blankPage.selectedPartId}
            playbackStatus={blankPage.playbackStatus}
            playbackTimeMs={blankPage.playbackTimeMs}
            playbackProgress={blankPage.playbackProgress}
            disabled={blankPage.isSubmitting}
            onSelectPart={blankPage.onSelectPart}
            onUpdatePartTransform={blankPage.onUpdatePartTransform}
            onDeletePart={blankPage.onDeletePart}
          />
        </div>

        {/* 下部: 追加・投稿・再生・シェア・描き直す */}
        <ResultPanel
          hasAnyStrokes={blankPage.parts.length > 0}
          partCount={blankPage.parts.length}
          maxParts={blankPage.maxParts}
          onAddPart={blankPage.onStartAddPart}
          playbackStatus={blankPage.playbackStatus}
          onTogglePlayback={blankPage.onTogglePlayback}
          onReplay={blankPage.onReplay}
          onReset={blankPage.onReset}
          isSharedRoom
          isSubmitting={blankPage.isSubmitting}
          submitError={blankPage.submitError}
          onSubmitPage={blankPage.onSubmitPage}
          onOpenShare={onOpenShare}
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* 下絵コントロールとカウントダウン（終了時は非表示） */}
      {blankPage.phase !== "finished" && (
        <div className="flex min-h-7 shrink-0 items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <TraceImageControls
              hasTraceImage={blankPage.traceImage !== null}
              isLoading={blankPage.isTraceImageLoading}
              canSelect={blankPage.phase === "waiting" && !blankPage.isSubmitting}
              canClear={!blankPage.isSubmitting}
              onSelectFile={blankPage.onSelectTraceFile}
              onClear={blankPage.onClearTraceImage}
            />
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {blankPage.parts.length > 0 && blankPage.phase === "waiting" && (
              <button
                type="button"
                onClick={blankPage.onCancelAddPart}
                className="rounded-full bg-[#EFE7DA]/85 px-2.5 py-1 text-[11px] font-bold text-[#5E5348] transition hover:bg-[#E7DAC7] active:scale-95"
              >
                ← 台紙へ
              </button>
            )}

            {blankPage.parts.length > 0 && (
              <span className="rounded-full bg-[#EFE7DA]/70 px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#7A6D60]">
                {blankPage.parts.length + 1}/{blankPage.maxParts}
              </span>
            )}

            {blankPage.phase === "drawing" && (
              <button
                type="button"
                onClick={blankPage.onFinishEarly}
                className="rounded-full bg-[#EFE7DA]/85 px-2.5 py-1 text-[11px] font-bold text-[#5E5348] transition hover:bg-[#E7DAC7] active:scale-95"
              >
                描き終える
              </button>
            )}

            <div
              aria-live="polite"
              className={`flex min-w-[3.25rem] items-baseline justify-center gap-0.5 rounded-full px-2.5 py-1 font-bold tabular-nums transition-colors ${
                isUrgent
                  ? "animate-pulse bg-[#FCEAE3] text-[#C45230]"
                  : "bg-[#EFE7DA]/90 text-[#3D352E]"
              }`}
            >
              <span className="text-sm leading-none sm:text-base">
                {remainingSec}
              </span>
              <span className="text-[10px] font-medium text-[#7A6D60]">秒</span>
            </div>
          </div>
        </div>
      )}

      {blankPage.traceImageError && blankPage.phase !== "finished" && (
        <p role="alert" className="mt-1 shrink-0 text-[11px] font-bold text-[#A54428]">
          {blankPage.traceImageError}
        </p>
      )}

      {/* 中央の3:4本ページキャンバス */}
      <div className="flex min-h-0 flex-1 items-center justify-center px-1.5 py-1.5 sm:py-2">
        <DrawingCanvas
          compact
          phase={blankPage.phase}
          strokes={blankPage.strokes}
          activeStroke={blankPage.activeStroke}
          selectedColor={blankPage.selectedColor}
          selectedSizeRatio={blankPage.selectedSizeRatio}
          playbackStatus={blankPage.playbackStatus}
          playbackTimeMs={blankPage.playbackTimeMs}
          playbackProgress={blankPage.playbackProgress}
          getElapsedMs={blankPage.getElapsedMs}
          onBeginStroke={blankPage.onBeginStroke}
          onAppendPoint={blankPage.onAppendPoint}
          onEndStroke={blankPage.onEndStroke}
          onCancelStroke={blankPage.onCancelStroke}
          traceImage={
            blankPage.phase === "finished" ? null : blankPage.traceImage
          }
        />
      </div>

      {/* 下部: カラーパレット・ツール（終了後は投稿パネル） */}
      {blankPage.phase === "finished" ? (
        <ResultPanel
          hasAnyStrokes={blankPage.strokes.length > 0}
          playbackStatus={blankPage.playbackStatus}
          onTogglePlayback={blankPage.onTogglePlayback}
          onReplay={blankPage.onReplay}
          onReset={blankPage.onReset}
          isSharedRoom
          isSubmitting={blankPage.isSubmitting}
          submitError={blankPage.submitError}
          onSubmitPage={blankPage.onSubmitPage}
          onOpenShare={onOpenShare}
        />
      ) : (
        <div className="shrink-0 pt-1.5">
          <Toolbar
            selectedColor={blankPage.selectedColor}
            selectedSizeRatio={blankPage.selectedSizeRatio}
            canUndo={blankPage.strokes.length > 0}
            onSelectColor={blankPage.onSelectColor}
            onSelectSize={blankPage.onSelectSize}
            onUndo={blankPage.onUndo}
            onReset={blankPage.onReset}
          />
        </div>
      )}
    </div>
  );
}

interface BookPageViewProps {
  roomName: string;
  roomCode?: string;
  roomCover?: RoomCover | null;
  pages: BookPage[];
  totalPageCount?: number;
  hasMoreOlder?: boolean;
  activeSlotIndex: number;
  isRefreshing?: boolean;
  isLoadingOlder?: boolean;
  loadOlderError?: string | null;
  isDeletingPage?: boolean;
  noticeMessage?: string | null;
  onDismissNotice?: () => void;
  onRefresh?: () => void;
  onLoadOlderPages?: (options?: {
    moveToPrevious?: boolean;
  }) => Promise<void>;
  onSelectSlot: (nextIndex: number) => void;
  onDeletePage?: (
    pageId: string,
  ) => Promise<{ ok: true } | { ok: false; message: string; hint?: string }>;
  onLeaveRoom?: () => Promise<void>;
  onCoverUpdated?: (updatedRoom: RoomSummary) => void;
  reactionControls?: PageReactionControls;
  blankPage: BlankPageControls;
}

/**
 * ルーム内の1ページ閲覧・末尾白紙ページ描画の統合画面（「本の片側1ページ」調の3段構成）。
 * 既存投稿 p.1〜p.N と、末尾の空き白紙ページ p.(N+1) を1つのページ列としてシームレスに行き来できる。
 */
export function BookPageView({
  roomName,
  roomCode,
  roomCover,
  pages,
  totalPageCount,
  hasMoreOlder = false,
  activeSlotIndex,
  isRefreshing = false,
  isLoadingOlder = false,
  loadOlderError = null,
  isDeletingPage = false,
  noticeMessage,
  onDismissNotice,
  onRefresh,
  onLoadOlderPages,
  onSelectSlot,
  onDeletePage,
  onLeaveRoom,
  onCoverUpdated,
  reactionControls,
  blankPage,
}: BookPageViewProps) {
  const totalSlots = pages.length + 1;
  const effectiveTotalPageCount = Math.max(
    totalPageCount ?? pages.length,
    pages.length,
  );
  const totalBookSlots = effectiveTotalPageCount + 1;
  const blankSlotIndex = pages.length;
  const maxSlotIndex = totalSlots - 1;
  const safeSlotIndex = Math.min(Math.max(0, activeSlotIndex), maxSlotIndex);
  const isBlankPage = safeSlotIndex === blankSlotIndex;
  const currentArtworkPage = isBlankPage ? null : pages[safeSlotIndex];
  const currentAbsolutePageNumber =
    isBlankPage || !currentArtworkPage
      ? totalBookSlots
      : currentArtworkPage.pageNumber;

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [copiedTarget, setCopiedTarget] = useState<"code" | "url" | null>(null);
  const [shareTarget, setShareTarget] = useState<ShareTarget | null>(null);
  const [deleteTargetPage, setDeleteTargetPage] = useState<BookPage | null>(
    null,
  );
  const [deleteError, setDeleteError] = useState<{
    message: string;
    hint?: string;
  } | null>(null);
  const [isLeaveConfirmOpen, setIsLeaveConfirmOpen] = useState(false);
  const [isLeavingRoom, setIsLeavingRoom] = useState(false);
  const [leaveError, setLeaveError] = useState<string | null>(null);
  const [coverModalSeed, setCoverModalSeed] = useState<{
    tab: CoverSettingsTab;
    strokesOverride: Stroke[] | null;
  } | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  const isCoverSettingsOpen = coverModalSeed !== null;
  const canEditCover = Boolean(roomCode && onCoverUpdated);
  const displayRoomTitle = roomCover?.title?.trim() || roomName;
  const hasMenuActions = Boolean(
    roomCode || onRefresh || onLeaveRoom || canEditCover,
  );

  useEffect(() => {
    if (!isMenuOpen) return;

    const handleOutsidePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (
        menuContainerRef.current &&
        target &&
        !menuContainerRef.current.contains(target)
      ) {
        setIsMenuOpen(false);
      }
    };

    const handleMenuEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsMenuOpen(false);
      }
    };

    document.addEventListener("pointerdown", handleOutsidePointerDown);
    window.addEventListener("keydown", handleMenuEscape);
    return () => {
      document.removeEventListener("pointerdown", handleOutsidePointerDown);
      window.removeEventListener("keydown", handleMenuEscape);
    };
  }, [isMenuOpen]);

  const isNavigationLocked =
    (isBlankPage && blankPage.isSubmitting) ||
    isDeletingPage ||
    isLeavingRoom ||
    isLoadingOlder;
  const isDrawingNow =
    isBlankPage &&
    blankPage.editorMode === "draw" &&
    blankPage.phase === "drawing";
  const hasOpenConfirmDialog =
    deleteTargetPage !== null || isLeaveConfirmOpen || isCoverSettingsOpen;
  const canPrev =
    !isNavigationLocked &&
    !hasOpenConfirmDialog &&
    (safeSlotIndex > 0 ||
      (safeSlotIndex === 0 && hasMoreOlder && Boolean(onLoadOlderPages)));
  const canNext =
    !isNavigationLocked && !hasOpenConfirmDialog && safeSlotIndex < maxSlotIndex;

  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const mouseStartRef = useRef<{ x: number; y: number } | null>(null);

  const handleGoPrev = useCallback(() => {
    if (!canPrev) return;
    if (safeSlotIndex === 0 && hasMoreOlder && onLoadOlderPages) {
      void onLoadOlderPages({ moveToPrevious: true });
      return;
    }
    onSelectSlot(safeSlotIndex - 1);
  }, [canPrev, hasMoreOlder, onLoadOlderPages, onSelectSlot, safeSlotIndex]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (totalSlots <= 1 || isDrawingNow || isNavigationLocked) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]')) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.key === "ArrowLeft" && canPrev) {
        handleGoPrev();
      } else if (event.key === "ArrowRight" && canNext) {
        onSelectSlot(safeSlotIndex + 1);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [
    canNext,
    canPrev,
    handleGoPrev,
    isDrawingNow,
    isNavigationLocked,
    onSelectSlot,
    safeSlotIndex,
    totalSlots,
  ]);

  const handleCopy = async (target: "code" | "url") => {
    if (typeof window === "undefined") return;
    const text =
      target === "code"
        ? (roomCode ?? "")
        : `${window.location.origin}/room/${encodeURIComponent(roomCode ?? "")}`;
    if (!text) return;

    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(target);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedTarget(null);
      }, 2000);
    } catch {
      // クリップボード非対応環境では無視する
    }
  };

  const applySwipe = (dx: number, dy: number) => {
    if (isDrawingNow || isNavigationLocked || hasOpenConfirmDialog) return;
    if (
      Math.abs(dx) >= SWIPE_THRESHOLD_PX &&
      Math.abs(dx) > Math.abs(dy) * 1.2
    ) {
      if (dx < 0 && canNext) {
        onSelectSlot(safeSlotIndex + 1);
      } else if (dx > 0 && canPrev) {
        handleGoPrev();
      }
    }
  };

  const handleTouchStart = (event: React.TouchEvent<HTMLElement>) => {
    if (isDrawingNow || isNavigationLocked || event.touches.length !== 1) {
      touchStartRef.current = null;
      return;
    }
    const target = event.target as HTMLElement | null;
    const ignoredSelector = isBlankPage
      ? "[data-canvas-viewport], [data-room-menu], [role='dialog'], canvas, button, a, input, textarea, select"
      : "[data-reaction-panel], [data-room-menu], [role='dialog'], button, a, input, textarea, select";
    if (target?.closest(ignoredSelector)) {
      touchStartRef.current = null;
      return;
    }
    const touch = event.touches[0];
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchMove = (event: React.TouchEvent<HTMLElement>) => {
    if (event.touches.length > 1) {
      touchStartRef.current = null;
    }
  };

  const handleTouchEnd = (event: React.TouchEvent<HTMLElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || event.changedTouches.length === 0) return;

    const touch = event.changedTouches[0];
    applySwipe(touch.clientX - start.x, touch.clientY - start.y);
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLElement>) => {
    if (
      isDrawingNow ||
      isNavigationLocked ||
      event.pointerType !== "mouse" ||
      event.button !== 0
    ) {
      mouseStartRef.current = null;
      return;
    }
    const target = event.target as HTMLElement | null;
    const ignoredSelector = isBlankPage
      ? "[data-canvas-viewport], [data-room-menu], [role='dialog'], canvas, button, a, input, textarea, select"
      : "[data-reaction-panel], [data-room-menu], [role='dialog'], button, a, input, textarea, select";
    if (target?.closest(ignoredSelector)) {
      mouseStartRef.current = null;
      return;
    }
    mouseStartRef.current = { x: event.clientX, y: event.clientY };
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLElement>) => {
    if (event.pointerType !== "mouse") return;
    const start = mouseStartRef.current;
    mouseStartRef.current = null;
    if (!start) return;

    applySwipe(event.clientX - start.x, event.clientY - start.y);
  };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col overflow-x-clip px-4 py-2.5 sm:px-7 sm:py-3">
      {/* 上部（1行のシンプルなヘッダー） */}
      <header className="shrink-0 border-b border-[#E6DDD0]/80 pb-2.5">
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/"
            aria-label="本棚へ戻る"
            title="本棚へ戻る"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EFE7DA]/80 text-[#5E5348] transition hover:bg-[#E7DAC7] active:scale-95"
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
              <path d="m15 18-6-6 6-6" />
            </svg>
          </Link>

          {canEditCover && (
            <button
              type="button"
              onClick={() =>
                setCoverModalSeed({ tab: "design", strokesOverride: null })
              }
              disabled={isNavigationLocked || isDrawingNow}
              aria-label="本の表紙を設定"
              title="本の表紙を設定"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EFE7DA]/70 transition hover:bg-[#E7DAC7] active:scale-95 disabled:opacity-45"
            >
              <span
                aria-hidden="true"
                style={{
                  backgroundColor: resolveRoomCoverColor(
                    roomCover?.color,
                    roomCode ?? roomName,
                  ),
                }}
                className="relative flex h-5 w-4 overflow-hidden rounded-r-[3px] rounded-l-[1.5px] border border-[#C5B49D] shadow-[1px_1px_0_rgba(122,102,80,0.25)]"
              >
                <span className="h-full w-1 shrink-0 bg-black/15" />
              </span>
            </button>
          )}

          <h1
            className="min-w-0 flex-1 truncate text-base font-bold tracking-tight text-[#3D352E] sm:text-lg"
            title={displayRoomTitle}
          >
            {displayRoomTitle}
          </h1>

          <div className="flex shrink-0 items-center gap-1.5">
            {!isBlankPage && (
              <button
                type="button"
                onClick={() => onSelectSlot(blankSlotIndex)}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[#D97757] px-3 text-xs font-bold text-white transition hover:bg-[#C96747] active:scale-95"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-3.5 w-3.5"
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
                <span>描く</span>
              </button>
            )}

            {hasMenuActions && (
              <div ref={menuContainerRef} data-room-menu className="relative">
                <button
                  type="button"
                  onClick={() => setIsMenuOpen((prev) => !prev)}
                  aria-expanded={isMenuOpen}
                  aria-haspopup="menu"
                  aria-label="ルームメニュー"
                  title="メニュー"
                  className={`flex h-8 w-8 items-center justify-center rounded-full transition active:scale-95 ${
                    isMenuOpen
                      ? "bg-[#3D352E] text-[#FAF6F0]"
                      : "bg-[#EFE7DA]/80 text-[#5E5348] hover:bg-[#E7DAC7]"
                  }`}
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="h-4 w-4"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <circle cx="5" cy="12" r="1.75" />
                    <circle cx="12" cy="12" r="1.75" />
                    <circle cx="19" cy="12" r="1.75" />
                  </svg>
                </button>

                {isMenuOpen && (
                  <div
                    role="menu"
                    aria-label="ルーム操作"
                    className="absolute right-0 top-full z-40 mt-1.5 w-52 overflow-hidden rounded-2xl border border-[#E6DDD0] bg-[#FFFDF9]/95 p-1.5 shadow-lg backdrop-blur-xs"
                  >
                    {roomCode && (
                      <>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => void handleCopy("code")}
                          className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-bold text-[#5E5348] transition hover:bg-[#EFE7DA]/75"
                        >
                          <span>
                            {copiedTarget === "code"
                              ? "コードをコピーしました"
                              : `コード: ${roomCode}`}
                          </span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => void handleCopy("url")}
                          className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-bold text-[#5E5348] transition hover:bg-[#EFE7DA]/75"
                        >
                          <span>
                            {copiedTarget === "url"
                              ? "招待URLをコピー済み"
                              : "招待URLをコピー"}
                          </span>
                        </button>
                      </>
                    )}

                    {canEditCover && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsMenuOpen(false);
                          setCoverModalSeed({
                            tab: "design",
                            strokesOverride: null,
                          });
                        }}
                        disabled={isNavigationLocked || isDrawingNow}
                        className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-bold text-[#5E5348] transition hover:bg-[#EFE7DA]/75 disabled:opacity-45"
                      >
                        <span>本の表紙を設定</span>
                      </button>
                    )}

                    {onRefresh && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsMenuOpen(false);
                          onRefresh();
                        }}
                        disabled={isRefreshing || isNavigationLocked}
                        className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-bold text-[#5E5348] transition hover:bg-[#EFE7DA]/75 disabled:opacity-45"
                      >
                        <span>{isRefreshing ? "更新中..." : "最新に更新"}</span>
                      </button>
                    )}

                    {onLeaveRoom && (
                      <>
                        {(roomCode || onRefresh) && (
                          <div className="my-1 border-t border-[#EAE0D0]" />
                        )}
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsMenuOpen(false);
                            setLeaveError(null);
                            setIsLeaveConfirmOpen(true);
                          }}
                          disabled={isNavigationLocked || isDrawingNow}
                          className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-bold text-[#A54428] transition hover:bg-[#F6E5DD]/80 disabled:opacity-45"
                        >
                          <span>ルームから退出</span>
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* 投稿完了などの通知バナー */}
      {noticeMessage && (
        <div
          role="status"
          className="mt-1.5 flex shrink-0 items-center justify-between gap-2 rounded-xl bg-[#E9F0E6]/90 px-3 py-1.5 text-xs font-bold text-[#3E5D42]"
        >
          <span>{noticeMessage}</span>
          {onDismissNotice && (
            <button
              type="button"
              onClick={onDismissNotice}
              className="shrink-0 rounded-full px-2 py-0.5 text-[11px] hover:bg-[#DAE7D4]"
            >
              とじる
            </button>
          )}
        </div>
      )}

      {/* 中央（末尾の空き白紙ページ または 閲覧ページ） */}
      <article
        aria-label={
          isBlankPage || !currentArtworkPage
            ? `p.${totalBookSlots} 白紙ページ`
            : `p.${currentArtworkPage.pageNumber} ${currentArtworkPage.name}のページ`
        }
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={() => {
          touchStartRef.current = null;
        }}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          mouseStartRef.current = null;
        }}
        className="flex min-h-0 flex-1 touch-pan-y select-none flex-col py-2"
      >
        {isBlankPage ? (
          <BlankDrawingPageContent
            blankPage={blankPage}
            onOpenShare={() => {
              if (
                blankPage.parts.length === 0 &&
                blankPage.strokes.length === 0
              ) {
                return;
              }
              setShareTarget({
                strokes: blankPage.strokes,
                parts: blankPage.parts,
                authorName: blankPage.authorName.trim() || undefined,
                roomName,
                sourceLabel: "白紙ページ",
                initialSpeed: blankPage.playbackSpeed,
              });
            }}
          />
        ) : (
          currentArtworkPage && (
            <BookPageContent
              key={currentArtworkPage.id}
              page={currentArtworkPage}
              reactionControls={reactionControls}
              isDeletingPage={isDeletingPage}
              onUseAsCover={
                canEditCover
                  ? (targetPage) => {
                      const baked = bakePagePartsToCoverStrokes(
                        targetPage.parts,
                        targetPage.strokes,
                      );
                      if (baked.length === 0) return;
                      setCoverModalSeed({
                        tab: "design",
                        strokesOverride: baked,
                      });
                    }
                  : undefined
              }
              onRequestDelete={
                onDeletePage
                  ? (targetPage) => {
                      setDeleteError(null);
                      setDeleteTargetPage(targetPage);
                    }
                  : undefined
              }
              onOpenShare={() => {
                const pageParts = normalizePageParts(
                  currentArtworkPage.parts,
                  currentArtworkPage.strokes,
                );
                if (pageParts.length === 0) return;
                setShareTarget({
                  strokes: currentArtworkPage.strokes,
                  parts: pageParts,
                  authorName: currentArtworkPage.name,
                  roomName: displayRoomTitle,
                  sourceLabel: `p.${currentArtworkPage.pageNumber} ${currentArtworkPage.name}`,
                });
              }}
            />
          )
        )}
      </article>

      {/* 下部（シンプルなページめくりとノンブル） */}
      <nav
        aria-label="ページめくり"
        className="mt-auto shrink-0 border-t border-[#E6DDD0]/80 pt-2.5 pb-0.5"
      >
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleGoPrev}
            disabled={!canPrev}
            aria-label="前のページ"
            title="前のページ"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EFE7DA]/85 text-[#5E5348] transition hover:bg-[#E7DAC7] active:scale-95 disabled:cursor-not-allowed disabled:opacity-35"
          >
            <svg
              viewBox="0 0 24 24"
              className={`h-4 w-4 ${isLoadingOlder ? "animate-pulse" : ""}`}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m15 18-6-6 6-6" />
            </svg>
          </button>

          <span className="text-xs font-bold tabular-nums tracking-wider text-[#6E6256]">
            p.{currentAbsolutePageNumber} / {totalBookSlots}
          </span>

          <button
            type="button"
            onClick={() => canNext && onSelectSlot(safeSlotIndex + 1)}
            disabled={!canNext}
            aria-label="次のページ"
            title="次のページ"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EFE7DA]/85 text-[#5E5348] transition hover:bg-[#E7DAC7] active:scale-95 disabled:cursor-not-allowed disabled:opacity-35"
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
              <path d="m9 18 6-6-6-6" />
            </svg>
          </button>
        </div>

        {loadOlderError && (
          <div
            role="alert"
            className="mt-1.5 flex items-center justify-center gap-2 rounded-lg bg-[#F6E5DD] px-2.5 py-1 text-[11px] font-bold text-[#A54428]"
          >
            <span>{loadOlderError}</span>
            {onLoadOlderPages && (
              <button
                type="button"
                onClick={() =>
                  void onLoadOlderPages({
                    moveToPrevious: safeSlotIndex === 0,
                  })
                }
                disabled={isLoadingOlder}
                className="shrink-0 rounded-full bg-[#FFFDF9] px-2 py-0.5 text-[10px] text-[#A54428] ring-1 ring-[#E3B4A4] hover:bg-[#FAF6F0]"
              >
                再試行
              </button>
            )}
          </div>
        )}
      </nav>

      {shareTarget && (
        <ShareModal
          target={shareTarget}
          onClose={() => setShareTarget(null)}
        />
      )}

      <ConfirmDialog
        isOpen={deleteTargetPage !== null}
        title="このページを削除しますか？"
        targetSummary={
          deleteTargetPage
            ? `p.${deleteTargetPage.pageNumber} ${deleteTargetPage.name}（あなた）`
            : undefined
        }
        description="削除した絵とこのページへのリアクションは元に戻せず、同じルームの全員の本からも消えます。"
        confirmLabel="削除する"
        processingLabel="削除中..."
        tone="danger"
        isProcessing={isDeletingPage}
        errorMessage={deleteError?.message}
        errorHint={deleteError?.hint}
        onCancel={() => {
          if (isDeletingPage) return;
          setDeleteTargetPage(null);
          setDeleteError(null);
        }}
        onConfirm={() => {
          if (!deleteTargetPage || !onDeletePage || isDeletingPage) return;
          setDeleteError(null);
          void onDeletePage(deleteTargetPage.id).then((result) => {
            if (result.ok) {
              setDeleteTargetPage(null);
              setDeleteError(null);
            } else {
              setDeleteError({
                message: result.message,
                hint: result.hint,
              });
            }
          });
        }}
      />

      <ConfirmDialog
        isOpen={isLeaveConfirmOpen}
        title="このルームから退出しますか？"
        targetSummary={roomCode ? `${roomName}（#${roomCode}）` : roomName}
        description="本棚・一括投稿の候補から外れます。ルーム本体や投稿済みの絵は消えず、コードを入力すれば再参加できます。"
        confirmLabel="退出する"
        processingLabel="退出中..."
        tone="danger"
        isProcessing={isLeavingRoom}
        errorMessage={leaveError}
        onCancel={() => {
          if (isLeavingRoom) return;
          setIsLeaveConfirmOpen(false);
          setLeaveError(null);
        }}
        onConfirm={() => {
          if (!onLeaveRoom || isLeavingRoom) return;
          setIsLeavingRoom(true);
          setLeaveError(null);
          void onLeaveRoom().catch((err: unknown) => {
            setLeaveError(
              err instanceof Error
                ? err.message
                : "ルームからの退出処理に失敗しました。もう一度お試しください。",
            );
            setIsLeavingRoom(false);
          });
        }}
      />
      {roomCode && onCoverUpdated && (
        <CoverSettingsModal
          isOpen={isCoverSettingsOpen}
          roomName={roomName}
          roomCode={roomCode}
          pageCount={effectiveTotalPageCount}
          currentCover={roomCover}
          availablePages={pages}
          initialTab={coverModalSeed?.tab}
          initialStrokesOverride={coverModalSeed?.strokesOverride}
          onClose={() => setCoverModalSeed(null)}
          onSaved={(updatedRoom) => {
            onCoverUpdated(updatedRoom);
            setCoverModalSeed(null);
          }}
        />
      )}
    </main>
  );
}
