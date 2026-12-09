"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  BatchPostModal,
  type BatchRoomPostStatus,
} from "@/components/BatchPostModal";
import { BookPageView } from "@/components/BookPageView";
import { DrawingCanvas } from "@/components/DrawingCanvas";
import { PageComposeStage } from "@/components/PageComposeStage";
import { ResultPanel } from "@/components/ResultPanel";
import { SessionHeader } from "@/components/SessionHeader";
import { ShareModal } from "@/components/ShareModal";
import { Toolbar } from "@/components/Toolbar";
import {
  BRUSH_COLORS,
  BRUSH_SIZES,
  FIXED_DURATION_SEC,
  FREE_DRAWING_PROMPT_TEXT,
  MAX_PAGE_PARTS,
} from "@/constants/drawing";
import { DEFAULT_AUTHOR_NAME } from "@/constants/rooms";
import { useDrawingSession } from "@/hooks/useDrawingSession";
import { usePageReactions } from "@/hooks/usePageReactions";
import { usePagePlayback } from "@/hooks/useStrokePlayback";
import { useTraceImage } from "@/hooks/useTraceImage";
import { ApiClientError, createRoomPage, deleteRoomPage } from "@/lib/apiClient";
import {
  forgetMyPageId,
  forgetMyPageReactionId,
  forgetRoomReadPageId,
  getLastPostRoomCodes,
  getRoomReadRecord,
  markRoomPageAsRead,
  rememberLastPostRoomCodes,
  rememberMyPageId,
  useMyPageIds,
  useStoredNickname,
} from "@/lib/clientStorage";
import {
  createInitialPartTransform,
  createPartId,
  flattenPagePartStrokes,
  normalizePageParts,
} from "@/lib/pageParts";
import { resolveInitialPageIndex } from "@/lib/roomReadNavigation";
import {
  formatPageDateTime,
  formatPostedAgo,
  getAuthorAccentClass,
} from "@/lib/timeFormat";
import type {
  PageDrawingPart,
  PagePartTransform,
  Stroke,
} from "@/types/drawing";
import type { BookPage } from "@/types/member";
import type { PageReactionRecord } from "@/types/reaction";
import type {
  CanvasRoomInfo,
  DrawingPageRecord,
  RoomSummary,
} from "@/types/room";

interface RakugakiAppProps {
  room?: CanvasRoomInfo;
  pages?: DrawingPageRecord[];
  totalPageCount?: number;
  hasMoreOlder?: boolean;
  initialPageId?: string;
  isRefreshing?: boolean;
  isLoadingOlder?: boolean;
  loadOlderError?: string | null;
  onRefreshPages?: () => Promise<void>;
  onLoadOlderPages?: () => Promise<{ loadedCount: number }>;
  onPageCreated?: (page: DrawingPageRecord) => void;
  onPageDeleted?: (pageId: string) => void;
  onLeaveRoom?: () => Promise<void>;
  onReactionCreated?: (pageId: string, reaction: PageReactionRecord) => void;
  onReactionDeleted?: (pageId: string, reactionId: string) => void;
  onRoomUpdated?: (room: RoomSummary) => void;
}

type PageCursor = { kind: "artwork"; index: number } | { kind: "blank" };

/**
 * 「絵本の中」の世界観でルーム内を管理するメインコンテナ。
 * 共有ルーム時は既存ページ（p.1〜p.N）と末尾の空き白紙ページ（p.(N+1)）を1つの本として管理する。
 */
export function RakugakiApp({
  room,
  pages = [],
  totalPageCount,
  hasMoreOlder = false,
  initialPageId,
  isRefreshing = false,
  isLoadingOlder = false,
  loadOlderError = null,
  onRefreshPages,
  onLoadOlderPages,
  onPageCreated,
  onPageDeleted,
  onLeaveRoom,
  onReactionCreated,
  onReactionDeleted,
  onRoomUpdated,
}: RakugakiAppProps) {
  const isFreeCanvas = room?.isFreeCanvas ?? true;

  const [pageCursor, setPageCursor] = useState<PageCursor>(() => {
    if (!isFreeCanvas && pages.length > 0) {
      const readRecord = room?.code ? getRoomReadRecord(room.code) : null;
      const targetIndex = resolveInitialPageIndex(pages, readRecord, {
        initialPageId,
      });
      if (targetIndex !== null) {
        return { kind: "artwork", index: targetIndex };
      }
    }
    return { kind: "blank" };
  });
  const [selectedColor, setSelectedColor] = useState<string>(
    BRUSH_COLORS[0].hex,
  );
  const [selectedSizeRatio, setSelectedSizeRatio] = useState<number>(
    BRUSH_SIZES[1].sizeRatio,
  );

  const storedNickname = useStoredNickname();
  const myPageIds = useMyPageIds();
  const trimmedNickname = storedNickname.trim();
  const resolvedAuthorName = trimmedNickname || DEFAULT_AUTHOR_NAME;

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeletingPage, setIsDeletingPage] = useState(false);
  const [submitError, setSubmitError] = useState<{
    message: string;
    hint?: string;
  } | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

  const [isBatchPostOpen, setIsBatchPostOpen] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [freeCanvasSessionKey, setFreeCanvasSessionKey] = useState(0);
  const [batchResultsByCode, setBatchResultsByCode] = useState<
    Record<string, BatchRoomPostStatus>
  >({});

  const [parts, setParts] = useState<PageDrawingPart[]>([]);
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);
  const [editorMode, setEditorMode] = useState<"draw" | "compose">("draw");
  const partsRef = useRef<PageDrawingPart[]>([]);
  useEffect(() => {
    partsRef.current = parts;
  }, [parts]);

  const batchSuccessCount = useMemo(
    () =>
      Object.values(batchResultsByCode).filter(
        (item) => item.status === "success",
      ).length,
    [batchResultsByCode],
  );
  const batchErrorCount = useMemo(
    () =>
      Object.values(batchResultsByCode).filter((item) => item.status === "error")
        .length,
    [batchResultsByCode],
  );

  const myPageIdSet = useMemo(() => new Set(myPageIds), [myPageIds]);
  const effectiveTotalPageCount = Math.max(
    totalPageCount ?? pages.length,
    pages.length,
  );
  const unloadedOlderCount = Math.max(
    0,
    effectiveTotalPageCount - pages.length,
  );

  const bookPages = useMemo<BookPage[]>(() => {
    if (isFreeCanvas) return [];

    return pages.map((record, index) => {
      const isSelf = myPageIdSet.has(record.id);
      const recordParts = normalizePageParts(record.parts, record.strokes);
      return {
        id: record.id,
        pageNumber: unloadedOlderCount + index + 1,
        name: record.authorName,
        isSelf,
        accentClass: getAuthorAccentClass(record.authorName, isSelf),
        hasArtwork: recordParts.length > 0,
        promptText: record.promptText,
        statusLabel: "完成",
        metaLabel: formatPostedAgo(record.createdAt),
        dateTimeLabel: formatPageDateTime(record.createdAt),
        createdAt: record.createdAt,
        strokes: record.strokes,
        parts: recordParts,
        reactions: record.reactions ?? [],
      };
    });
  }, [isFreeCanvas, myPageIdSet, pages, unloadedOlderCount]);

  const trace = useTraceImage();
  const traceClearRef = useRef(trace.clear);
  useEffect(() => {
    traceClearRef.current = trace.clear;
  }, [trace.clear]);

  const sessionResetRef = useRef<(() => void) | null>(null);

  const handleSessionComplete = (finalStrokes: Stroke[]) => {
    if (finalStrokes.length === 0) {
      if (partsRef.current.length > 0) {
        traceClearRef.current();
        sessionResetRef.current?.();
        setEditorMode("compose");
      }
      return;
    }

    const existing = partsRef.current;
    if (existing.length >= MAX_PAGE_PARTS) {
      traceClearRef.current();
      sessionResetRef.current?.();
      setEditorMode("compose");
      return;
    }

    const newPart: PageDrawingPart = {
      id: createPartId(),
      strokes: finalStrokes,
      transform: createInitialPartTransform(finalStrokes, existing.length),
    };
    const nextParts = [...existing, newPart];
    partsRef.current = nextParts;
    setParts(nextParts);
    setSelectedPartId(newPart.id);
    setEditorMode("compose");
    setSubmitError(null);
    setBatchResultsByCode({});
    setFreeCanvasSessionKey((prev) => prev + 1);
    traceClearRef.current();
    sessionResetRef.current?.();
  };

  const session = useDrawingSession({ onComplete: handleSessionComplete });
  useEffect(() => {
    sessionResetRef.current = session.resetSession;
  }, [session.resetSession]);

  const playback = usePagePlayback(parts);
  const flattenedPartStrokes = useMemo(
    () => flattenPagePartStrokes(parts),
    [parts],
  );
  const pageReactions = usePageReactions({
    roomCode: isFreeCanvas ? undefined : room?.code,
    authorName: resolvedAuthorName,
    onReactionCreated,
    onReactionDeleted,
  });

  const activeSlotIndex =
    bookPages.length === 0 || pageCursor.kind === "blank"
      ? bookPages.length
      : Math.min(Math.max(0, pageCursor.index), bookPages.length - 1);

  const currentDisplayedPage =
    !isFreeCanvas && activeSlotIndex < pages.length
      ? (pages[activeSlotIndex] ?? null)
      : null;
  const currentDisplayedPageId = currentDisplayedPage?.id ?? null;
  const currentDisplayedPageCreatedAt = currentDisplayedPage?.createdAt;
  const roomCodeForRead = isFreeCanvas ? undefined : room?.code;

  useEffect(() => {
    if (!roomCodeForRead || !currentDisplayedPageId) return;
    markRoomPageAsRead(
      roomCodeForRead,
      currentDisplayedPageId,
      currentDisplayedPageCreatedAt,
    );
  }, [
    currentDisplayedPageCreatedAt,
    currentDisplayedPageId,
    roomCodeForRead,
  ]);

  const handleSelectSlot = (nextIndex: number) => {
    if (isSubmitting || isDeletingPage || isLoadingOlder) return;

    const clampedIndex = Math.min(Math.max(0, nextIndex), bookPages.length);
    const wasBlank = bookPages.length === 0 || pageCursor.kind === "blank";
    const willBeBlank = bookPages.length === 0 || clampedIndex === bookPages.length;

    if (wasBlank && !willBeBlank) {
      playback.stop();
      session.resetSession();
      trace.clear();
      setParts([]);
      setSelectedPartId(null);
      setEditorMode("draw");
      setSubmitError(null);
    } else if (!wasBlank && willBeBlank) {
      playback.stop();
      session.resetSession();
      setParts([]);
      setSelectedPartId(null);
      setEditorMode("draw");
      setSubmitError(null);
      setNoticeMessage(null);
    }

    if (willBeBlank) {
      setPageCursor({ kind: "blank" });
    } else {
      setPageCursor({ kind: "artwork", index: clampedIndex });
    }
  };

  const handleResetAll = () => {
    playback.stop();
    session.resetSession();
    trace.clear();
    partsRef.current = [];
    setParts([]);
    setSelectedPartId(null);
    setEditorMode("draw");
    setSubmitError(null);
    setIsBatchPostOpen(false);
    setIsShareOpen(false);
    setBatchResultsByCode({});
    setFreeCanvasSessionKey((prev) => prev + 1);
  };

  const handleResetCurrentDrawing = () => {
    session.resetSession();
  };

  const handleSelectPart = (partId: string | null, bringToFront = false) => {
    playback.stop();
    if (partId && bringToFront) {
      setParts((prev) => {
        const targetIndex = prev.findIndex((item) => item.id === partId);
        if (targetIndex < 0 || targetIndex === prev.length - 1) return prev;
        const next = [...prev];
        const [picked] = next.splice(targetIndex, 1);
        next.push(picked);
        partsRef.current = next;
        return next;
      });
    }
    setSelectedPartId(partId);
  };

  const handleUpdatePartTransform = (
    partId: string,
    nextTransform: PagePartTransform,
  ) => {
    playback.stop();
    setParts((prev) => {
      const next = prev.map((item) =>
        item.id === partId ? { ...item, transform: nextTransform } : item,
      );
      partsRef.current = next;
      return next;
    });
    setBatchResultsByCode({});
    setFreeCanvasSessionKey((prev) => prev + 1);
  };

  const handleDeletePart = (partId: string) => {
    playback.stop();
    const nextParts = partsRef.current.filter((item) => item.id !== partId);
    partsRef.current = nextParts;
    setParts(nextParts);
    setSubmitError(null);
    setBatchResultsByCode({});
    setFreeCanvasSessionKey((prev) => prev + 1);

    if (nextParts.length === 0) {
      setSelectedPartId(null);
      setEditorMode("draw");
      session.resetSession();
    } else {
      setSelectedPartId((prevSelected) =>
        prevSelected === partId || !nextParts.some((p) => p.id === prevSelected)
          ? nextParts[nextParts.length - 1].id
          : prevSelected,
      );
    }
  };

  const handleStartAddPart = () => {
    if (partsRef.current.length >= MAX_PAGE_PARTS || isSubmitting) return;
    playback.stop();
    trace.clear();
    session.resetSession();
    setSubmitError(null);
    setEditorMode("draw");
  };

  const handleCancelAddPart = () => {
    if (partsRef.current.length === 0) return;
    trace.clear();
    session.resetSession();
    setEditorMode("compose");
  };

  const handleTogglePlayback = () => {
    if (playback.status === "playing") {
      playback.pause();
    } else if (playback.status === "completed") {
      playback.replay();
    } else {
      playback.play();
    }
  };

  const handleSubmitPage = async () => {
    if (isFreeCanvas || !room?.code) return;
    if (parts.length === 0 || isSubmitting) return;

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      // 下絵画像はローカル表示専用のため、パーツのストローク・配置データのみを送信する
      const { page } = await createRoomPage(room.code, {
        authorName: resolvedAuthorName,
        promptText: FREE_DRAWING_PROMPT_TEXT,
        parts,
        strokes: flattenedPartStrokes,
        durationSec: FIXED_DURATION_SEC,
      });

      const postedIndex = pages.length;
      rememberMyPageId(page.id);
      markRoomPageAsRead(room.code, page.id, page.createdAt);
      if (!getLastPostRoomCodes().includes(room.code)) {
        rememberLastPostRoomCodes([room.code]);
      }
      onPageCreated?.(page);

      playback.stop();
      session.resetSession();
      trace.clear();
      partsRef.current = [];
      setParts([]);
      setSelectedPartId(null);
      setEditorMode("draw");
      setIsSubmitting(false);
      setNoticeMessage("ページをルームに投稿しました！");
      setPageCursor({ kind: "artwork", index: postedIndex });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setSubmitError({ message: err.message, hint: err.hint });
      } else {
        setSubmitError({
          message:
            "ページの保存に失敗しました。描いた絵は保持されているのでもう一度お試しください。",
        });
      }
      setIsSubmitting(false);
    }
  };

  const handleLoadOlderPages = async (options?: {
    moveToPrevious?: boolean;
  }) => {
    if (!onLoadOlderPages) return;
    const { loadedCount } = await onLoadOlderPages();
    if (loadedCount > 0) {
      if (options?.moveToPrevious) {
        setPageCursor({ kind: "artwork", index: loadedCount - 1 });
      } else {
        setPageCursor((prev) =>
          prev.kind === "artwork"
            ? { kind: "artwork", index: prev.index + loadedCount }
            : prev,
        );
      }
    }
  };

  const handleDeletePage = async (
    pageId: string,
  ): Promise<{ ok: true } | { ok: false; message: string; hint?: string }> => {
    if (isFreeCanvas || !room?.code || isDeletingPage || !myPageIdSet.has(pageId)) {
      return {
        ok: false,
        message: "削除対象のページが見つかりませんでした。",
      };
    }

    const deletedIndex = pages.findIndex((p) => p.id === pageId);
    const remainingCount = Math.max(0, pages.length - 1);

    const applyDeletedState = async (message: string) => {
      forgetMyPageId(pageId);
      forgetMyPageReactionId(pageId);
      forgetRoomReadPageId(room.code, pageId);
      onPageDeleted?.(pageId);

      if (remainingCount === 0) {
        if (hasMoreOlder && onLoadOlderPages) {
          const { loadedCount } = await onLoadOlderPages();
          if (loadedCount > 0) {
            setPageCursor({ kind: "artwork", index: loadedCount - 1 });
          } else {
            setPageCursor({ kind: "blank" });
          }
        } else {
          setPageCursor({ kind: "blank" });
        }
      } else if (deletedIndex >= remainingCount) {
        setPageCursor({ kind: "artwork", index: remainingCount - 1 });
      } else if (deletedIndex >= 0) {
        setPageCursor({ kind: "artwork", index: deletedIndex });
      }

      setNoticeMessage(message);
    };

    setIsDeletingPage(true);
    try {
      await deleteRoomPage(room.code, pageId);
      await applyDeletedState(
        remainingCount === 0 && !hasMoreOlder
          ? "ページを削除しました。白紙ページから新しく描けます。"
          : "自分のページを削除しました。",
      );
      return { ok: true };
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 404) {
        await applyDeletedState(
          "ページは既に削除されていたため表示を更新しました。",
        );
        return { ok: true };
      }
      if (err instanceof ApiClientError) {
        return { ok: false, message: err.message, hint: err.hint };
      }
      return {
        ok: false,
        message:
          "ページの削除に失敗しました。通信環境をご確認のうえ再試行してください。",
      };
    } finally {
      setIsDeletingPage(false);
    }
  };

  if (!isFreeCanvas) {
    return (
      <BookPageView
        roomName={room?.name ?? "らくがき絵本"}
        roomCode={room?.code}
        roomCover={room?.cover}
        pages={bookPages}
        totalPageCount={effectiveTotalPageCount}
        hasMoreOlder={hasMoreOlder}
        activeSlotIndex={activeSlotIndex}
        isRefreshing={isRefreshing}
        isLoadingOlder={isLoadingOlder}
        loadOlderError={loadOlderError}
        isDeletingPage={isDeletingPage}
        noticeMessage={noticeMessage}
        onDismissNotice={() => setNoticeMessage(null)}
        onRefresh={
          onRefreshPages ? () => void onRefreshPages() : undefined
        }
        onLoadOlderPages={
          onLoadOlderPages ? handleLoadOlderPages : undefined
        }
        onSelectSlot={handleSelectSlot}
        onDeletePage={handleDeletePage}
        onLeaveRoom={onLeaveRoom}
        onCoverUpdated={
          onRoomUpdated
            ? (updatedRoom) => {
                onRoomUpdated(updatedRoom);
                setNoticeMessage("本の表紙を更新しました。");
              }
            : undefined
        }
        reactionControls={{
          presets: pageReactions.presets,
          myPageReactions: pageReactions.myPageReactions,
          isSubmitting: pageReactions.isSubmitting,
          submittingKey: pageReactions.submittingKey,
          errorMessage: pageReactions.errorMessage,
          onClearError: pageReactions.clearError,
          onSavePreset: pageReactions.savePreset,
          onSendReaction: pageReactions.sendReaction,
          onSaveAndSendPreset: pageReactions.saveAndSendPreset,
          onDeleteReaction: pageReactions.deleteReaction,
        }}
        blankPage={{
          editorMode,
          parts,
          selectedPartId,
          maxParts: MAX_PAGE_PARTS,
          phase: session.phase,
          remainingMs: session.remainingMs,
          strokes: editorMode === "compose" ? flattenedPartStrokes : session.strokes,
          activeStroke: session.activeStroke,
          selectedColor,
          selectedSizeRatio,
          playbackStatus: playback.status,
          playbackSpeed: playback.speed,
          playbackTimeMs: playback.currentTimeMs,
          playbackProgress: playback.progress,
          authorName: trimmedNickname,
          isSubmitting,
          submitError,
          traceImage: trace.image,
          isTraceImageLoading: trace.isLoading,
          traceImageError: trace.error,
          getElapsedMs: session.getElapsedMs,
          onBeginStroke: session.beginStroke,
          onAppendPoint: session.appendPoint,
          onEndStroke: session.endStroke,
          onCancelStroke: session.cancelStroke,
          onUndo: session.undo,
          onFinishEarly: session.finishEarly,
          onReset:
            editorMode === "compose"
              ? handleResetAll
              : handleResetCurrentDrawing,
          onSelectColor: setSelectedColor,
          onSelectSize: setSelectedSizeRatio,
          onTogglePlayback: handleTogglePlayback,
          onReplay: playback.replay,
          onSubmitPage: () => void handleSubmitPage(),
          onSelectTraceFile: trace.selectFile,
          onClearTraceImage: trace.clear,
          onSelectPart: handleSelectPart,
          onUpdatePartTransform: handleUpdatePartTransform,
          onDeletePart: handleDeletePart,
          onStartAddPart: handleStartAddPart,
          onCancelAddPart: handleCancelAddPart,
        }}
      />
    );
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col overflow-x-clip px-4 py-2.5 sm:px-7 sm:py-3">
      <SessionHeader
        phase={session.phase}
        remainingMs={session.remainingMs}
        onFinishEarly={session.finishEarly}
        roomName={room?.name ?? "らくがきタイマー"}
        isFreeCanvas
        hideTimer={editorMode === "compose"}
        canReturnToStage={editorMode === "draw" && parts.length > 0}
        onReturnToStage={handleCancelAddPart}
        partProgressLabel={
          editorMode === "draw" && parts.length > 0
            ? `${parts.length + 1}/${MAX_PAGE_PARTS}`
            : undefined
        }
        hasTraceImage={trace.image !== null}
        isTraceImageLoading={trace.isLoading}
        traceImageError={trace.error}
        onSelectTraceFile={trace.selectFile}
        onClearTraceImage={trace.clear}
      />

      {editorMode === "compose" ? (
        <>
          <div className="mt-2 flex min-h-7 shrink-0 items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              {parts.length >= 2 &&
                parts.map((part, idx) => {
                  const isSelected = part.id === selectedPartId;
                  return (
                    <button
                      key={part.id}
                      type="button"
                      onClick={() => handleSelectPart(part.id, true)}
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
              {parts.length}/{MAX_PAGE_PARTS}
            </span>
          </div>

          <div className="flex min-h-0 flex-1 items-center justify-center px-1.5 py-2 sm:py-2.5">
            <PageComposeStage
              parts={parts}
              selectedPartId={selectedPartId}
              playbackStatus={playback.status}
              playbackTimeMs={playback.currentTimeMs}
              playbackProgress={playback.progress}
              onSelectPart={handleSelectPart}
              onUpdatePartTransform={handleUpdatePartTransform}
              onDeletePart={handleDeletePart}
            />
          </div>

          <ResultPanel
            hasAnyStrokes={parts.length > 0}
            partCount={parts.length}
            maxParts={MAX_PAGE_PARTS}
            onAddPart={handleStartAddPart}
            playbackStatus={playback.status}
            onTogglePlayback={handleTogglePlayback}
            onReplay={playback.replay}
            onReset={handleResetAll}
            isSharedRoom={false}
            onOpenBatchPost={() => setIsBatchPostOpen(true)}
            onOpenShare={() => setIsShareOpen(true)}
            batchSuccessCount={batchSuccessCount}
            batchErrorCount={batchErrorCount}
          />
        </>
      ) : (
        <>
          <div className="flex min-h-0 flex-1 items-center justify-center px-1.5 py-2 sm:py-2.5">
            <DrawingCanvas
              phase={session.phase}
              strokes={session.strokes}
              activeStroke={session.activeStroke}
              selectedColor={selectedColor}
              selectedSizeRatio={selectedSizeRatio}
              playbackStatus={playback.status}
              playbackTimeMs={playback.currentTimeMs}
              playbackProgress={playback.progress}
              getElapsedMs={session.getElapsedMs}
              onBeginStroke={session.beginStroke}
              onAppendPoint={session.appendPoint}
              onEndStroke={session.endStroke}
              onCancelStroke={session.cancelStroke}
              traceImage={session.phase === "finished" ? null : trace.image}
            />
          </div>

          {session.phase === "finished" ? (
            <ResultPanel
              hasAnyStrokes={false}
              playbackStatus={playback.status}
              onTogglePlayback={handleTogglePlayback}
              onReplay={playback.replay}
              onReset={handleResetAll}
              isSharedRoom={false}
              onOpenBatchPost={() => setIsBatchPostOpen(true)}
              onOpenShare={() => setIsShareOpen(true)}
              batchSuccessCount={batchSuccessCount}
              batchErrorCount={batchErrorCount}
            />
          ) : (
            <div className="mt-auto shrink-0 border-t border-[#E6DDD0]/80 pt-2.5">
              <Toolbar
                selectedColor={selectedColor}
                selectedSizeRatio={selectedSizeRatio}
                canUndo={session.strokes.length > 0}
                onSelectColor={setSelectedColor}
                onSelectSize={setSelectedSizeRatio}
                onUndo={session.undo}
                onReset={handleResetCurrentDrawing}
              />
            </div>
          )}
        </>
      )}

      <BatchPostModal
        key={freeCanvasSessionKey}
        isOpen={isBatchPostOpen}
        strokes={flattenedPartStrokes}
        parts={parts}
        authorName={resolvedAuthorName}
        resultsByCode={batchResultsByCode}
        onUpdateResults={setBatchResultsByCode}
        onClose={() => setIsBatchPostOpen(false)}
      />

      {isShareOpen && parts.length > 0 && (
        <ShareModal
          target={{
            strokes: flattenedPartStrokes,
            parts,
            authorName: trimmedNickname || undefined,
            roomName: room?.name ?? "らくがきタイマー",
            sourceLabel: "フリーキャンバス",
            initialSpeed: playback.speed,
          }}
          onClose={() => setIsShareOpen(false)}
        />
      )}
    </main>
  );
}
