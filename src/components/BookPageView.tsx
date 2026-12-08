"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MemberTileCanvas } from "@/components/MemberTileCanvas";
import { useStrokePlayback } from "@/hooks/useStrokePlayback";
import type { PlaybackSpeed } from "@/types/drawing";
import type { BookPage } from "@/types/member";

const SPEED_OPTIONS: PlaybackSpeed[] = [1, 2, 3];
const SWIPE_THRESHOLD_PX = 48;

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
    <div className="flex flex-col gap-3.5">
      {/* ページ見出し: ページ番号・作者・投稿時刻・有効期限・画数 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[#EAE0D0] pb-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
          <span className="shrink-0 rounded-xl border border-[#E3D9CA] bg-[#FAF6F0] px-2.5 py-0.5 text-xs font-bold tabular-nums text-[#6E6256]">
            p.{page.pageNumber}
          </span>
          <span
            className={`max-w-[11rem] truncate rounded-full border px-2.5 py-0.5 text-xs font-bold ${page.accentClass}`}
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
            <span className="rounded-full border border-[#E5D3B8] bg-[#F7EFE1] px-2.5 py-0.5 text-[10px] font-bold text-[#806238]">
              {page.remainingLabel}
            </span>
          )}
          <span className="rounded-full bg-[#FAF6F0] px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-[#7A6D60]">
            {page.strokes.length}画
          </span>
        </div>
      </div>

      {/* お題リボン */}
      <div className="flex min-w-0 items-center gap-2 rounded-2xl border border-[#EAE0D0] bg-[#FAF6F0] px-3.5 py-2">
        <span className="shrink-0 rounded-full border border-[#E0D5C3] bg-[#FFFDF9] px-2.5 py-0.5 text-[11px] font-bold text-[#6E6256]">
          お題
        </span>
        <p className="min-w-0 truncate text-xs font-bold text-[#3D352E] sm:text-sm">
          {page.promptText || "お題なし"}
        </p>
      </div>

      <MemberTileCanvas
        memberName={page.name}
        strokes={page.strokes}
        displayTimeMs={playback.currentTimeMs ?? undefined}
        emptyMessage="線はまだ描かれませんでした"
      />

      {/* 再生中・一時停止中の進捗バー */}
      {isPlaybackActive && (
        <div className="flex items-center gap-2.5 rounded-full border border-[#D8E2EC] bg-[#EDF3F8] px-3.5 py-1.5">
          <span className="text-[11px] font-bold text-[#4C6D8A]">
            {playback.status === "paused" ? "一時停止" : "再生中"}
          </span>
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#D8E5F0]">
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

      {/* ページごとの軌跡再生コントロール */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleTogglePlayback}
          disabled={page.strokes.length === 0}
          className={`flex min-w-[9rem] flex-1 items-center justify-center gap-1.5 rounded-2xl border px-4 py-2.5 text-xs font-bold transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm ${
            playback.status === "playing"
              ? "border-[#B6CEE0] bg-[#DCE8F2] text-[#35546E] hover:bg-[#CFE0EE]"
              : "border-[#C4D6E5] bg-[#E6EEF4] text-[#3F5F7B] hover:bg-[#D8E6F1]"
          }`}
        >
          {playback.status === "playing" ? (
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4 fill-current"
              aria-hidden="true"
            >
              <rect x="6" y="5" width="4" height="14" rx="1" />
              <rect x="14" y="5" width="4" height="14" rx="1" />
            </svg>
          ) : playback.status === "completed" ? (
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
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
              <path d="M3 3v5h5" />
            </svg>
          ) : (
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4 fill-current"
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
            className="flex items-center gap-1 rounded-2xl border border-[#D8E2EC] bg-[#EDF3F8] p-1"
          >
            {SPEED_OPTIONS.map((spd) => {
              const isSelected = playback.speed === spd;
              return (
                <button
                  key={spd}
                  type="button"
                  onClick={() => playback.setSpeed(spd)}
                  aria-pressed={isSelected}
                  className={`rounded-xl px-2.5 py-1 text-[11px] font-bold transition ${
                    isSelected
                      ? "bg-[#6A8EAE] text-white shadow-xs"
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
  );
}

interface BookPageViewProps {
  roomName: string;
  roomCode?: string;
  ttlHours?: number;
  pages: BookPage[];
  currentIndex: number;
  hasMyArtwork: boolean;
  isRefreshing?: boolean;
  noticeMessage?: string | null;
  onDismissNotice?: () => void;
  onRefresh?: () => void;
  onChangeIndex: (nextIndex: number) => void;
  onOpenCanvas: () => void;
}

/**
 * ルーム内の1ページ閲覧・スワイプめくり画面。
 * 1人分の絵を大きく表示し、左右スワイプ・前後ボタン・ページ番号・矢印キーでめくれる。
 */
export function BookPageView({
  roomName,
  roomCode,
  ttlHours,
  pages,
  currentIndex,
  hasMyArtwork,
  isRefreshing = false,
  noticeMessage,
  onDismissNotice,
  onRefresh,
  onChangeIndex,
  onOpenCanvas,
}: BookPageViewProps) {
  const hasPages = pages.length > 0;
  const safeIndex = hasPages
    ? Math.min(Math.max(0, currentIndex), pages.length - 1)
    : 0;
  const currentPage = hasPages ? pages[safeIndex] : null;

  const canPrev = hasPages && safeIndex > 0;
  const canNext = hasPages && safeIndex < pages.length - 1;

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
    if (!hasPages) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft" && safeIndex > 0) {
        onChangeIndex(safeIndex - 1);
      } else if (event.key === "ArrowRight" && safeIndex < pages.length - 1) {
        onChangeIndex(safeIndex + 1);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [hasPages, onChangeIndex, pages.length, safeIndex]);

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
    if (
      Math.abs(dx) >= SWIPE_THRESHOLD_PX &&
      Math.abs(dx) > Math.abs(dy) * 1.2
    ) {
      if (dx < 0 && canNext) {
        onChangeIndex(safeIndex + 1);
      } else if (dx > 0 && canPrev) {
        onChangeIndex(safeIndex - 1);
      }
    }
  };

  const handleTouchStart = (event: React.TouchEvent<HTMLElement>) => {
    if (event.touches.length !== 1) {
      touchStartRef.current = null;
      return;
    }
    const target = event.target as HTMLElement | null;
    if (target?.closest("button, a, input, textarea, select")) {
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
    if (event.pointerType !== "mouse" || event.button !== 0) {
      mouseStartRef.current = null;
      return;
    }
    const target = event.target as HTMLElement | null;
    if (target?.closest("button, a, input, textarea, select")) {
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
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-3 px-3 py-3 pb-8 sm:gap-4 sm:px-5 sm:py-5">
      {/* 上部ナビゲーションバー */}
      <header className="flex flex-col gap-2.5 rounded-3xl border-2 border-[#E6DDD0] bg-[#FFFDF9] px-4 py-3 shadow-[0_6px_20px_-6px_rgba(92,75,56,0.12)] sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/"
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#E0D5C3] bg-[#FAF6F0] px-3 py-1.5 text-xs font-bold text-[#6E6256] transition hover:bg-[#F1E9DC] active:scale-95"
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

          <div className="flex flex-wrap items-center gap-2">
            {hasPages && (
              <span className="rounded-full border border-[#E6DDD0] bg-[#FAF6F0] px-2.5 py-1 text-[11px] font-bold tabular-nums text-[#6E6256]">
                p.{safeIndex + 1} / {pages.length}
              </span>
            )}

            <button
              type="button"
              onClick={onOpenCanvas}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#D97757] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#C96747] active:scale-95"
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
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EFE7DA] pt-2">
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-sm font-bold text-[#3D352E] sm:text-base">
              {roomName}
            </h1>
            {ttlHours && (
              <p className="text-[11px] text-[#8A7B6D]">
                投稿から{ttlHours}時間たつと自動で消えます
              </p>
            )}
          </div>

          {roomCode && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleCopy("code")}
                className="inline-flex items-center gap-1 rounded-full border border-[#E3D3B8] bg-[#F7EFE1] px-2.5 py-1 text-[11px] font-bold tracking-wider text-[#806238] transition hover:bg-[#EFE2CB] active:scale-95"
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
                className="inline-flex items-center gap-1 rounded-full border border-[#E0D5C3] bg-[#FAF6F0] px-2.5 py-1 text-[11px] font-bold text-[#5E5348] transition hover:bg-[#F1E9DC] active:scale-95"
              >
                <span>
                  {copiedTarget === "url" ? "URLコピー済み" : "共有URL"}
                </span>
              </button>

              {onRefresh && (
                <button
                  type="button"
                  onClick={onRefresh}
                  disabled={isRefreshing}
                  className="inline-flex items-center gap-1 rounded-full border border-[#C4D6E5] bg-[#E6EEF4] px-2.5 py-1 text-[11px] font-bold text-[#3F5F7B] transition hover:bg-[#D8E6F1] active:scale-95 disabled:opacity-50"
                >
                  <span>{isRefreshing ? "更新中..." : "更新"}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </header>

      {/* 投稿完了などの通知バナー */}
      {noticeMessage && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-2xl border border-[#C9DBC4] bg-[#E9F0E6] px-4 py-2.5 text-xs font-bold text-[#3E5D42]"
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

      {/* 絵本ページ本体（空の白紙カード または 左右スワイプでページめくり） */}
      {!currentPage ? (
        <article className="flex flex-col items-center justify-center gap-4 rounded-3xl border-2 border-[#E3D9CA] border-l-[6px] border-l-[#E5D3B8] bg-[#FFFDF9] p-6 text-center shadow-[0_12px_30px_-12px_rgba(92,75,56,0.18)] sm:p-10">
          <span
            aria-hidden="true"
            className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FAECE6] text-[#D97757]"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-7 w-7"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4Z" />
            </svg>
          </span>

          <div className="space-y-1.5">
            <h2 className="text-base font-bold text-[#3D352E] sm:text-lg">
              まだページがありません
            </h2>
            <p className="text-xs leading-relaxed text-[#7A6D60] sm:text-sm">
              ランダムなお題で20秒落書きして、最初の1ページ目を投稿してみよう！
            </p>
            {roomCode && (
              <p className="text-[11px] font-medium text-[#8A7B6D]">
                友達にコード「<span className="font-bold">{roomCode}</span>
                」を送ると、みんなの絵がこの絵本に並びます。
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenCanvas}
            className="rounded-full bg-[#D97757] px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#C96747] active:scale-95"
          >
            白紙キャンバスを開く
          </button>
        </article>
      ) : (
        <>
          <article
            aria-label={`p.${currentPage.pageNumber} ${currentPage.name}のページ`}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUp}
            onPointerCancel={() => {
              mouseStartRef.current = null;
            }}
            className="touch-pan-y select-none rounded-3xl border-2 border-[#E3D9CA] border-l-[6px] border-l-[#E5D3B8] bg-[#FFFDF9] p-4 shadow-[0_12px_30px_-12px_rgba(92,75,56,0.18)] sm:p-6"
          >
            <BookPageContent key={currentPage.id} page={currentPage} />
          </article>

          {/* ページめくりフッター */}
          <nav
            aria-label="ページめくり"
            className="flex flex-col gap-2.5 rounded-3xl border-2 border-[#E6DDD0] bg-[#FFFDF9] p-3 shadow-[0_6px_20px_-6px_rgba(92,75,56,0.1)] sm:p-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => canPrev && onChangeIndex(safeIndex - 1)}
                disabled={!canPrev}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#E0D5C3] bg-[#FAF6F0] px-3.5 py-2 text-xs font-bold text-[#5E5348] transition hover:bg-[#F1E9DC] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 sm:px-4 sm:text-sm"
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
                <span>前のページ</span>
              </button>

              <div
                role="group"
                aria-label="ページ番号"
                className="flex flex-wrap items-center justify-center gap-1"
              >
                {pages.map((page, index) => {
                  const isCurrent = index === safeIndex;
                  return (
                    <button
                      key={page.id}
                      type="button"
                      onClick={() => onChangeIndex(index)}
                      aria-label={`p.${page.pageNumber} ${page.name}`}
                      aria-current={isCurrent ? "page" : undefined}
                      className={`flex h-7 min-w-[1.75rem] items-center justify-center rounded-full px-2 text-xs font-bold tabular-nums transition ${
                        isCurrent
                          ? "bg-[#D97757] text-white shadow-xs"
                          : "border border-[#E6DDD0] bg-[#FAF6F0] text-[#6E6256] hover:bg-[#F1E9DC]"
                      }`}
                    >
                      {page.pageNumber}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => canNext && onChangeIndex(safeIndex + 1)}
                disabled={!canNext}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#E0D5C3] bg-[#FAF6F0] px-3.5 py-2 text-xs font-bold text-[#5E5348] transition hover:bg-[#F1E9DC] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 sm:px-4 sm:text-sm"
              >
                <span>次のページ</span>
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

            <p className="text-center text-[11px] font-medium text-[#8A7B6D]">
              左右スワイプ・矢印キー・ボタンでページをめくれます
            </p>
          </nav>
        </>
      )}
    </main>
  );
}
