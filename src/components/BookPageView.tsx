"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { DrawingCanvas } from "@/components/DrawingCanvas";
import { MemberTileCanvas } from "@/components/MemberTileCanvas";
import { ResultPanel } from "@/components/ResultPanel";
import { Toolbar } from "@/components/Toolbar";
import { useStrokePlayback } from "@/hooks/useStrokePlayback";
import type {
  PlaybackSpeed,
  PlaybackStatus,
  SessionPhase,
  Stroke,
  StrokePoint,
} from "@/types/drawing";
import type { BookPage } from "@/types/member";

const SPEED_OPTIONS: PlaybackSpeed[] = [1, 2, 3];
const SWIPE_THRESHOLD_PX = 48;

function getVisiblePageIndices(
  total: number,
  current: number,
): Array<number | "ellipsis"> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i);
  }

  const items: Array<number | "ellipsis"> = [0];
  const windowStart = Math.max(1, Math.min(current - 1, total - 4));
  const windowEnd = Math.min(total - 2, Math.max(current + 1, 3));

  if (windowStart > 1) {
    items.push("ellipsis");
  }
  for (let i = windowStart; i <= windowEnd; i += 1) {
    items.push(i);
  }
  if (windowEnd < total - 2) {
    items.push("ellipsis");
  }
  items.push(total - 1);
  return items;
}

export interface BlankPageControls {
  phase: SessionPhase;
  remainingMs: number;
  strokes: Stroke[];
  activeStroke: Stroke | null;
  selectedColor: string;
  selectedSizeRatio: number;
  promptText: string;
  playbackStatus: PlaybackStatus;
  playbackSpeed: PlaybackSpeed;
  playbackTimeMs: number | null;
  playbackProgress: number;
  authorName: string;
  isSubmitting: boolean;
  submitError: { message: string; hint?: string } | null;
  getElapsedMs: () => number;
  onStartSession: () => void;
  onBeginStroke: (color: string, sizeRatio: number, point: StrokePoint) => void;
  onAppendPoint: (point: StrokePoint) => void;
  onEndStroke: () => void;
  onUndo: () => void;
  onFinishEarly: () => void;
  onReset: () => void;
  onRerollPrompt: () => void;
  onSelectColor: (hex: string) => void;
  onSelectSize: (sizeRatio: number) => void;
  onTogglePlayback: () => void;
  onReplay: () => void;
  onSelectSpeed: (speed: PlaybackSpeed) => void;
  onChangeAuthorName: (name: string) => void;
  onSubmitPage: () => void;
}

interface BookPageContentProps {
  page: BookPage;
}

/**
 * 絵本の1ページ分の描画内容とページ内軌跡再生。
 * page.id ごとにマウントし直すことでページめくり時に再生状態を初期化する。
 */
function BookPageContent({ page }: BookPageContentProps) {
  const playback = useStrokePlayback(page.strokes);
  const isPlaybackActive =
    playback.status === "playing" || playback.status === "paused";

  const handleTogglePlayback = () => {
    if (playback.status === "playing") {
      playback.pause();
    } else if (playback.status === "completed") {
      playback.replay();
    } else {
      playback.play();
    }
  };

  let playLabel = "このページの軌跡を再生";
  if (playback.status === "playing") {
    playLabel = "一時停止";
  } else if (playback.status === "paused") {
    playLabel = "再開";
  } else if (playback.status === "completed") {
    playLabel = "もう一度再生";
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* お題と投稿メタ情報 */}
      <div className="shrink-0 space-y-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 rounded-full bg-[#EFE7DA] px-2 py-0.5 text-[10px] font-bold text-[#6E6256]">
            お題
          </span>
          <p
            className="min-w-0 flex-1 truncate text-xs font-bold text-[#3D352E] sm:text-sm"
            title={page.promptText || "お題なし"}
          >
            {page.promptText || "お題なし"}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span
              className={`max-w-[11rem] truncate rounded-full px-2.5 py-0.5 text-[11px] font-bold ${page.accentClass}`}
            >
              {page.name}
              {page.isSelf ? "（あなた）" : ""}
            </span>
            {page.metaLabel && (
              <span className="shrink-0 text-[11px] font-medium text-[#8A7B6D]">
                {page.metaLabel}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {page.remainingLabel && (
              <span className="rounded-full bg-[#F2E9DB] px-2 py-0.5 text-[10px] font-bold text-[#806238]">
                {page.remainingLabel}
              </span>
            )}
            <span className="text-[11px] font-bold tabular-nums text-[#7A6D60]">
              {page.strokes.length}画
            </span>
          </div>
        </div>
      </div>

      {/* メインの枠なしイラスト */}
      <div className="flex min-h-0 flex-1 items-center justify-center py-2 sm:py-3">
        <MemberTileCanvas
          memberName={page.name}
          strokes={page.strokes}
          displayTimeMs={playback.currentTimeMs ?? undefined}
          emptyMessage="線はまだ描かれませんでした"
        />
      </div>

      {/* ページごとの軌跡再生コントロール */}
      <div className="shrink-0 space-y-1.5 pt-1">
        {isPlaybackActive && (
          <div className="flex items-center gap-2 rounded-full bg-[#EDF3F8]/90 px-3 py-1">
            <span className="text-[11px] font-bold text-[#4C6D8A]">
              {playback.status === "paused" ? "一時停止" : "再生中"}
            </span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#D8E5F0]">
              <div
                className="h-full rounded-full bg-[#6A8EAE] transition-[width] duration-75"
                style={{ width: `${Math.round(playback.progress * 100)}%` }}
              />
            </div>
            <span className="w-8 text-right text-[11px] font-bold tabular-nums text-[#4C6D8A]">
              {Math.round(playback.progress * 100)}%
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={handleTogglePlayback}
            disabled={page.strokes.length === 0}
            className={`inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 ${
              playback.status === "playing"
                ? "bg-[#DCE8F2] text-[#35546E] hover:bg-[#CFE0EE]"
                : "bg-[#E6EEF4]/90 text-[#3F5F7B] hover:bg-[#D8E6F1]"
            }`}
          >
            {playback.status === "playing" ? (
              <svg
                viewBox="0 0 24 24"
                className="h-3.5 w-3.5 fill-current"
                aria-hidden="true"
              >
                <rect x="6" y="5" width="4" height="14" rx="1" />
                <rect x="14" y="5" width="4" height="14" rx="1" />
              </svg>
            ) : playback.status === "completed" ? (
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
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                <path d="M3 3v5h5" />
              </svg>
            ) : (
              <svg
                viewBox="0 0 24 24"
                className="h-3.5 w-3.5 fill-current"
                aria-hidden="true"
              >
                <path d="M8 5v14l11-7z" />
              </svg>
            )}
            <span>{playLabel}</span>
          </button>

          {page.strokes.length > 0 && (
            <div
              role="group"
              aria-label="再生速度"
              className="flex items-center gap-0.5 rounded-full bg-[#EDF3F8]/90 p-0.5"
            >
              {SPEED_OPTIONS.map((spd) => {
                const isSelected = playback.speed === spd;
                return (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => playback.setSpeed(spd)}
                    aria-pressed={isSelected}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                      isSelected
                        ? "bg-[#6A8EAE] text-white"
                        : "text-[#4C6D8A] hover:bg-[#DCE7F1]"
                    }`}
                  >
                    {spd}x
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface BlankDrawingPageContentProps {
  blankPage: BlankPageControls;
}

/**
 * 本の末尾に並ぶ「空いている白紙ページ」の描画・ツール操作エリア。
 */
function BlankDrawingPageContent({ blankPage }: BlankDrawingPageContentProps) {
  const remainingSec = Math.ceil(blankPage.remainingMs / 1000);
  const isUrgent =
    blankPage.phase === "drawing" && blankPage.remainingMs <= 5000;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* お題と20秒カウントダウン（1行） */}
      <div className="flex shrink-0 items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <span className="shrink-0 rounded-full bg-[#EFE7DA] px-2 py-0.5 text-[10px] font-bold text-[#6E6256]">
            お題
          </span>
          <p
            className="min-w-0 flex-1 truncate text-xs font-bold text-[#3D352E] sm:text-sm"
            title={blankPage.promptText}
          >
            {blankPage.promptText}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {blankPage.phase === "waiting" && (
            <button
              type="button"
              onClick={blankPage.onRerollPrompt}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#EFE7DA]/85 px-2.5 py-1 text-[11px] font-bold text-[#5E5348] transition hover:bg-[#E7DAC7] active:scale-95"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-3 w-3"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M2 18h1.4c1.3 0 2.5-.6 3.3-1.7l6.1-8.6c.7-1.1 2-1.7 3.3-1.7H22" />
                <path d="m18 2 4 4-4 4" />
                <path d="M2 6h1.9c1.5 0 2.9.9 3.6 2.2" />
                <path d="M22 18h-5.9c-1.3 0-2.6-.7-3.3-1.8l-.5-.8" />
                <path d="m18 14 4 4-4 4" />
              </svg>
              別のお題
            </button>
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
            className={`flex min-w-[3.5rem] items-baseline justify-center gap-0.5 rounded-full px-2.5 py-1 font-bold tabular-nums transition-colors ${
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

      {/* 中央の枠なし紙面キャンバス */}
      <div className="flex min-h-0 flex-1 items-center justify-center py-1.5 sm:py-2">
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
        />
      </div>

      {/* 下部: 描き始め導線・カラーパレット・ツール（終了後は投稿パネル） */}
      {blankPage.phase === "finished" ? (
        <ResultPanel
          hideFooterNav
          promptText={blankPage.promptText}
          strokeCount={blankPage.strokes.length}
          hasAnyStrokes={blankPage.strokes.length > 0}
          playbackStatus={blankPage.playbackStatus}
          playbackSpeed={blankPage.playbackSpeed}
          playbackProgress={blankPage.playbackProgress}
          onTogglePlayback={blankPage.onTogglePlayback}
          onReplay={blankPage.onReplay}
          onSelectSpeed={blankPage.onSelectSpeed}
          onReset={blankPage.onReset}
          isSharedRoom
          authorName={blankPage.authorName}
          onChangeAuthorName={blankPage.onChangeAuthorName}
          isSubmitting={blankPage.isSubmitting}
          submitError={blankPage.submitError}
          onSubmitPage={blankPage.onSubmitPage}
        />
      ) : (
        <div className="shrink-0 pt-1">
          {blankPage.phase === "waiting" && (
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5 text-xs text-[#7A6D60]">
                <span className="shrink-0 rounded-full bg-[#E9F0E6] px-2 py-0.5 text-[10px] font-bold text-[#4E6E52]">
                  20秒（固定）
                </span>
                <span className="truncate font-medium">描くかボタンで開始</span>
              </div>
              <button
                type="button"
                onClick={blankPage.onStartSession}
                className="shrink-0 rounded-full bg-[#D97757] px-3.5 py-1 text-xs font-bold text-white transition hover:bg-[#C96747] active:scale-95"
              >
                描き始める
              </button>
            </div>
          )}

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
  ttlHours?: number;
  pages: BookPage[];
  activeSlotIndex: number;
  hasMyArtwork: boolean;
  isRefreshing?: boolean;
  noticeMessage?: string | null;
  onDismissNotice?: () => void;
  onRefresh?: () => void;
  onSelectSlot: (nextIndex: number) => void;
  blankPage: BlankPageControls;
}

/**
 * ルーム内の1ページ閲覧・末尾白紙ページ描画の統合画面（「本の片側1ページ」調の3段構成）。
 * 既存投稿 p.1〜p.N と、末尾の空き白紙ページ p.(N+1) を1つのページ列としてシームレスに行き来できる。
 */
export function BookPageView({
  roomName,
  roomCode,
  ttlHours,
  pages,
  activeSlotIndex,
  hasMyArtwork,
  isRefreshing = false,
  noticeMessage,
  onDismissNotice,
  onRefresh,
  onSelectSlot,
  blankPage,
}: BookPageViewProps) {
  const totalSlots = pages.length + 1;
  const blankSlotIndex = pages.length;
  const safeSlotIndex = Math.min(Math.max(0, activeSlotIndex), blankSlotIndex);
  const isBlankPage = safeSlotIndex === blankSlotIndex;
  const currentArtworkPage = isBlankPage ? null : pages[safeSlotIndex];

  const isNavigationLocked = isBlankPage && blankPage.isSubmitting;
  const isDrawingNow = isBlankPage && blankPage.phase === "drawing";
  const canPrev = !isNavigationLocked && safeSlotIndex > 0;
  const canNext = !isNavigationLocked && safeSlotIndex < blankSlotIndex;

  const [copiedTarget, setCopiedTarget] = useState<"code" | "url" | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const mouseStartRef = useRef<{ x: number; y: number } | null>(null);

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

      if (event.key === "ArrowLeft" && safeSlotIndex > 0) {
        onSelectSlot(safeSlotIndex - 1);
      } else if (event.key === "ArrowRight" && safeSlotIndex < blankSlotIndex) {
        onSelectSlot(safeSlotIndex + 1);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [
    blankSlotIndex,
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
    if (isDrawingNow || isNavigationLocked) return;
    if (
      Math.abs(dx) >= SWIPE_THRESHOLD_PX &&
      Math.abs(dx) > Math.abs(dy) * 1.2
    ) {
      if (dx < 0 && canNext) {
        onSelectSlot(safeSlotIndex + 1);
      } else if (dx > 0 && canPrev) {
        onSelectSlot(safeSlotIndex - 1);
      }
    }
  };

  const handleTouchStart = (event: React.TouchEvent<HTMLElement>) => {
    if (isDrawingNow || isNavigationLocked || event.touches.length !== 1) {
      touchStartRef.current = null;
      return;
    }
    const target = event.target as HTMLElement | null;
    if (target?.closest("canvas, button, a, input, textarea, select")) {
      touchStartRef.current = null;
      return;
    }
    const touch = event.touches[0];
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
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
    if (target?.closest("canvas, button, a, input, textarea, select")) {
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

  const visiblePageIndices = getVisiblePageIndices(totalSlots, safeSlotIndex);

  let blankStatusLabel = "白紙ページ";
  let blankStatusClass = "bg-[#EFE7DA]/85 text-[#6E6256]";
  if (blankPage.phase === "drawing") {
    blankStatusLabel = "お絵描き中";
    blankStatusClass = "bg-[#E9F0E6] text-[#4E6E52]";
  } else if (blankPage.phase === "finished") {
    blankStatusLabel = "描き終わり";
    blankStatusClass = "bg-[#FAE8E0] text-[#B85B3C]";
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col overflow-x-clip px-4 py-2.5 sm:border-l sm:border-[#E6DDD0]/80 sm:px-7 sm:py-3">
      {/* 上部（章ヘッダー） */}
      <header className="shrink-0 border-b border-[#E6DDD0] pb-2">
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/"
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#EFE7DA]/85 px-2.5 py-1 text-xs font-bold text-[#5E5348] transition hover:bg-[#E7DAC7] active:scale-95"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-3.5 w-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m15 18-6-6 6-6" />
            </svg>
            <span>もくじへ</span>
          </Link>

          <div className="flex shrink-0 items-center gap-1.5">
            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={isRefreshing || isNavigationLocked}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-[#EFE7DA]/80 px-2.5 text-[11px] font-bold text-[#5E5348] transition hover:bg-[#E7DAC7] active:scale-95 disabled:opacity-50"
              >
                <svg
                  viewBox="0 0 24 24"
                  className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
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
                <span>{isRefreshing ? "更新中..." : "更新"}</span>
              </button>
            )}

            {isBlankPage ? (
              <span
                className={`inline-flex h-8 shrink-0 items-center rounded-full px-3 text-[11px] font-bold ${blankStatusClass}`}
              >
                {blankStatusLabel}
              </span>
            ) : (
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
                <span>{hasMyArtwork ? "もう1枚描く" : "白紙に描く"}</span>
              </button>
            )}
          </div>
        </div>

        <div className="mt-1.5 flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
          <div className="min-w-0 flex-1">
            <h1
              className="truncate text-base font-bold tracking-tight text-[#3D352E] sm:text-lg"
              title={roomName}
            >
              {roomName}
            </h1>
            {ttlHours && (
              <p className="text-[11px] text-[#8A7B6D]">
                投稿から{ttlHours}時間たつと自動で消えます
              </p>
            )}
          </div>

          {roomCode && (
            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleCopy("code")}
                className="inline-flex items-center gap-1 rounded-full bg-[#F2E9DB] px-2.5 py-1 text-[11px] font-bold tracking-wider text-[#806238] transition hover:bg-[#E9DCC6] active:scale-95"
              >
                <span>
                  {copiedTarget === "code"
                    ? "コピーしました"
                    : `コード: ${roomCode}`}
                </span>
              </button>

              <button
                type="button"
                onClick={() => void handleCopy("url")}
                className="inline-flex items-center gap-1 rounded-full bg-[#EFE7DA]/85 px-2.5 py-1 text-[11px] font-bold text-[#5E5348] transition hover:bg-[#E7DAC7] active:scale-95"
              >
                <span>
                  {copiedTarget === "url" ? "URLコピー済み" : "共有URL"}
                </span>
              </button>
            </div>
          )}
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

      {/* 中央（閲覧ページ または 末尾の空き白紙ページ） */}
      <article
        aria-label={
          isBlankPage
            ? `p.${safeSlotIndex + 1} 白紙ページ`
            : `p.${currentArtworkPage!.pageNumber} ${currentArtworkPage!.name}のページ`
        }
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          mouseStartRef.current = null;
        }}
        className="flex min-h-0 flex-1 touch-pan-y select-none flex-col py-2"
      >
        {isBlankPage ? (
          <BlankDrawingPageContent blankPage={blankPage} />
        ) : (
          currentArtworkPage && (
            <BookPageContent
              key={currentArtworkPage.id}
              page={currentArtworkPage}
            />
          )
        )}
      </article>

      {/* 下部（ページ数・ノンブル） */}
      <nav
        aria-label="ページめくり"
        className="mt-auto shrink-0 border-t border-[#E6DDD0] pt-2 pb-0.5"
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => canPrev && onSelectSlot(safeSlotIndex - 1)}
            disabled={!canPrev}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#EFE7DA]/85 px-3 py-1.5 text-xs font-bold text-[#5E5348] transition hover:bg-[#E7DAC7] active:scale-95 disabled:cursor-not-allowed disabled:opacity-35"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-3.5 w-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m15 18-6-6 6-6" />
            </svg>
            <span>前のページ</span>
          </button>

          <div className="flex min-w-0 flex-col items-center gap-1">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold tabular-nums tracking-wide text-[#5E5348]">
                p.{safeSlotIndex + 1} / {totalSlots}
              </span>
              {isBlankPage && (
                <span className="rounded-full bg-[#EFE7DA] px-1.5 py-0.5 text-[10px] font-bold text-[#806238]">
                  白紙
                </span>
              )}
            </div>

            {totalSlots > 1 && (
              <div
                role="group"
                aria-label="ページ番号"
                className="flex items-center justify-center gap-1"
              >
                {visiblePageIndices.map((item, idx) => {
                  if (item === "ellipsis") {
                    return (
                      <span
                        key={`ellipsis-${idx}`}
                        aria-hidden="true"
                        className="px-0.5 text-[11px] text-[#9A8C7D]"
                      >
                        …
                      </span>
                    );
                  }

                  const isBlankItem = item === blankSlotIndex;
                  const isCurrent = item === safeSlotIndex;

                  if (isBlankItem) {
                    return (
                      <button
                        key="blank-slot"
                        type="button"
                        onClick={() =>
                          !isNavigationLocked && onSelectSlot(item)
                        }
                        disabled={isNavigationLocked}
                        aria-label={`p.${blankSlotIndex + 1} 白紙ページ`}
                        aria-current={isCurrent ? "page" : undefined}
                        className={`flex h-6 min-w-[1.5rem] items-center justify-center rounded-full px-1.5 text-[11px] font-bold transition ${
                          isCurrent
                            ? "bg-[#D97757] text-white"
                            : "bg-[#F4E4DA] text-[#B85B3C] hover:bg-[#ECD4C5]"
                        }`}
                      >
                        +
                      </button>
                    );
                  }

                  const page = pages[item];
                  return (
                    <button
                      key={page.id}
                      type="button"
                      onClick={() =>
                        !isNavigationLocked && onSelectSlot(item)
                      }
                      disabled={isNavigationLocked}
                      aria-label={`p.${page.pageNumber} ${page.name}`}
                      aria-current={isCurrent ? "page" : undefined}
                      className={`flex h-6 min-w-[1.5rem] items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular-nums transition ${
                        isCurrent
                          ? "bg-[#D97757] text-white"
                          : "bg-[#EFE7DA]/80 text-[#6E6256] hover:bg-[#E7DAC7]"
                      }`}
                    >
                      {page.pageNumber}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => canNext && onSelectSlot(safeSlotIndex + 1)}
            disabled={!canNext}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#EFE7DA]/85 px-3 py-1.5 text-xs font-bold text-[#5E5348] transition hover:bg-[#E7DAC7] active:scale-95 disabled:cursor-not-allowed disabled:opacity-35"
          >
            <span>次のページ</span>
            <svg
              viewBox="0 0 24 24"
              className="h-3.5 w-3.5"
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

        {totalSlots > 1 && !isDrawingNow && (
          <p className="mt-1 text-center text-[10px] font-medium text-[#9A8C7D]">
            左右スワイプ・矢印キーでページをめくれます
          </p>
        )}
      </nav>
    </main>
  );
}
