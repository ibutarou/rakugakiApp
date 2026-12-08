"use client";

import { useMemo, useState } from "react";
import { BookPageView } from "@/components/BookPageView";
import { DrawingCanvas } from "@/components/DrawingCanvas";
import { ResultPanel } from "@/components/ResultPanel";
import { SessionHeader } from "@/components/SessionHeader";
import { Toolbar } from "@/components/Toolbar";
import {
  BRUSH_COLORS,
  BRUSH_SIZES,
  FIXED_DURATION_SEC,
  FREE_DRAWING_PROMPT_TEXT,
} from "@/constants/drawing";
import { useDrawingSession } from "@/hooks/useDrawingSession";
import { usePageReactions } from "@/hooks/usePageReactions";
import { useStrokePlayback } from "@/hooks/useStrokePlayback";
import { useTraceImage } from "@/hooks/useTraceImage";
import { ApiClientError, createRoomPage } from "@/lib/apiClient";
import {
  rememberMyPageId,
  setStoredNickname,
  useMyPageIds,
  useStoredNickname,
} from "@/lib/clientStorage";
import {
  formatPostedAgo,
  formatRemainingTime,
  getAuthorAccentClass,
} from "@/lib/timeFormat";
import type { BookPage } from "@/types/member";
import type { PageReactionRecord } from "@/types/reaction";
import type { CanvasRoomInfo, DrawingPageRecord } from "@/types/room";

interface RakugakiAppProps {
  room?: CanvasRoomInfo;
  pages?: DrawingPageRecord[];
  isRefreshing?: boolean;
  onRefreshPages?: () => Promise<void>;
  onPageCreated?: (page: DrawingPageRecord) => void;
  onReactionCreated?: (pageId: string, reaction: PageReactionRecord) => void;
}

type PageCursor = { kind: "artwork"; index: number } | { kind: "blank" };

/**
 * 「絵本の中」の世界観でルーム内を管理するメインコンテナ。
 * 共有ルーム時は先頭の空き白紙ページ（p.1）と既存ページ（p.2〜p.(N+1)）を1つの本として管理する。
 */
export function RakugakiApp({
  room,
  pages = [],
  isRefreshing = false,
  onRefreshPages,
  onPageCreated,
  onReactionCreated,
}: RakugakiAppProps) {
  const isFreeCanvas = room?.isFreeCanvas ?? true;

  const [pageCursor, setPageCursor] = useState<PageCursor>({ kind: "blank" });
  const [selectedColor, setSelectedColor] = useState<string>(
    BRUSH_COLORS[0].hex,
  );
  const [selectedSizeRatio, setSelectedSizeRatio] = useState<number>(
    BRUSH_SIZES[1].sizeRatio,
  );

  const storedNickname = useStoredNickname();
  const myPageIds = useMyPageIds();
  const [draftAuthorName, setDraftAuthorName] = useState<string | null>(null);
  const authorName = draftAuthorName ?? storedNickname;

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<{
    message: string;
    hint?: string;
  } | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

  const myPageIdSet = useMemo(() => new Set(myPageIds), [myPageIds]);

  const bookPages = useMemo<BookPage[]>(() => {
    if (isFreeCanvas) return [];

    return pages.map((record, index) => {
      const isSelf = myPageIdSet.has(record.id);
      return {
        id: record.id,
        pageNumber: index + 2,
        name: record.authorName,
        isSelf,
        accentClass: getAuthorAccentClass(record.authorName, isSelf),
        hasArtwork: record.strokes.length > 0,
        promptText: record.promptText,
        statusLabel: "完成",
        metaLabel: formatPostedAgo(record.createdAt),
        createdAt: record.createdAt,
        expiresAt: record.expiresAt,
        remainingLabel: formatRemainingTime(record.expiresAt),
        strokes: record.strokes,
        reactions: record.reactions ?? [],
      };
    });
  }, [isFreeCanvas, myPageIdSet, pages]);

  const hasMyArtwork = useMemo(
    () => bookPages.some((page) => page.isSelf),
    [bookPages],
  );

  const session = useDrawingSession();
  const playback = useStrokePlayback(session.strokes);
  const trace = useTraceImage();
  const pageReactions = usePageReactions({
    roomCode: isFreeCanvas ? undefined : room?.code,
    authorName,
    onReactionCreated,
  });

  const activeSlotIndex =
    bookPages.length === 0 || pageCursor.kind === "blank"
      ? 0
      : Math.min(Math.max(0, pageCursor.index), bookPages.length - 1) + 1;

  const handleChangeAuthorName = (nextName: string) => {
    setDraftAuthorName(nextName);
    setStoredNickname(nextName);
  };

  const handleSelectSlot = (nextIndex: number) => {
    if (isSubmitting) return;

    const clampedIndex = Math.min(Math.max(0, nextIndex), bookPages.length);
    const wasBlank = bookPages.length === 0 || pageCursor.kind === "blank";
    const willBeBlank = bookPages.length === 0 || clampedIndex === 0;

    if (wasBlank && !willBeBlank) {
      playback.stop();
      session.resetSession();
      trace.clear();
      setSubmitError(null);
    } else if (!wasBlank && willBeBlank) {
      playback.stop();
      session.resetSession();
      setSubmitError(null);
      setNoticeMessage(null);
    }

    if (willBeBlank) {
      setPageCursor({ kind: "blank" });
    } else {
      setPageCursor({ kind: "artwork", index: clampedIndex - 1 });
    }
  };

  const handleReset = () => {
    playback.stop();
    session.resetSession();
    setSubmitError(null);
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
    if (session.strokes.length === 0 || isSubmitting) return;

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      // 下絵画像はローカル表示専用のため、ストロークデータ等のみを送信する
      const { page } = await createRoomPage(room.code, {
        authorName,
        promptText: FREE_DRAWING_PROMPT_TEXT,
        strokes: session.strokes,
        durationSec: FIXED_DURATION_SEC,
      });

      const postedIndex = pages.length;
      rememberMyPageId(page.id);
      onPageCreated?.(page);

      playback.stop();
      session.resetSession();
      trace.clear();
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

  if (!isFreeCanvas) {
    return (
      <BookPageView
        roomName={room?.name ?? "らくがき絵本"}
        roomCode={room?.code}
        ttlHours={room?.ttlHours}
        pages={bookPages}
        activeSlotIndex={activeSlotIndex}
        hasMyArtwork={hasMyArtwork}
        isRefreshing={isRefreshing}
        noticeMessage={noticeMessage}
        onDismissNotice={() => setNoticeMessage(null)}
        onRefresh={
          onRefreshPages ? () => void onRefreshPages() : undefined
        }
        onSelectSlot={handleSelectSlot}
        reactionControls={{
          presets: pageReactions.presets,
          isSubmitting: pageReactions.isSubmitting,
          submittingKey: pageReactions.submittingKey,
          errorMessage: pageReactions.errorMessage,
          onClearError: pageReactions.clearError,
          onSavePreset: pageReactions.savePreset,
          onSendReaction: pageReactions.sendReaction,
          onSaveAndSendPreset: pageReactions.saveAndSendPreset,
        }}
        blankPage={{
          phase: session.phase,
          remainingMs: session.remainingMs,
          strokes: session.strokes,
          activeStroke: session.activeStroke,
          selectedColor,
          selectedSizeRatio,
          playbackStatus: playback.status,
          playbackSpeed: playback.speed,
          playbackTimeMs: playback.currentTimeMs,
          playbackProgress: playback.progress,
          authorName,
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
          onReset: handleReset,
          onSelectColor: setSelectedColor,
          onSelectSize: setSelectedSizeRatio,
          onTogglePlayback: handleTogglePlayback,
          onReplay: playback.replay,
          onSelectSpeed: playback.setSpeed,
          onChangeAuthorName: handleChangeAuthorName,
          onSubmitPage: () => void handleSubmitPage(),
          onSelectTraceFile: trace.selectFile,
          onClearTraceImage: trace.clear,
        }}
      />
    );
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col overflow-x-clip px-4 py-2.5 sm:border-l sm:border-[#E6DDD0]/80 sm:px-7 sm:py-3">
      <SessionHeader
        phase={session.phase}
        remainingMs={session.remainingMs}
        playbackStatus={playback.status}
        onFinishEarly={session.finishEarly}
        roomName={room?.name ?? "らくがきタイマー"}
        isFreeCanvas
        hasTraceImage={trace.image !== null}
        isTraceImageLoading={trace.isLoading}
        traceImageError={trace.error}
        onSelectTraceFile={trace.selectFile}
        onClearTraceImage={trace.clear}
      />

      <div className="flex min-h-0 flex-1 items-center justify-center py-2 sm:py-2.5">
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
          strokeCount={session.strokes.length}
          hasAnyStrokes={session.strokes.length > 0}
          playbackStatus={playback.status}
          playbackSpeed={playback.speed}
          playbackProgress={playback.progress}
          onTogglePlayback={handleTogglePlayback}
          onReplay={playback.replay}
          onSelectSpeed={playback.setSpeed}
          onReset={handleReset}
          isSharedRoom={false}
        />
      ) : (
        <div className="mt-auto shrink-0 border-t border-[#E6DDD0] pt-2.5">
          <div
            aria-hidden={session.phase !== "waiting"}
            className={`mb-2 flex items-center gap-1.5 text-xs text-[#7A6D60] ${
              session.phase === "waiting"
                ? ""
                : "pointer-events-none invisible select-none"
            }`}
          >
            <span className="shrink-0 rounded-full bg-[#E9F0E6] px-2 py-0.5 text-[10px] font-bold text-[#4E6E52]">
              20秒（固定）
            </span>
            <span className="truncate font-medium">
              {trace.image
                ? "下絵をなぞり始めるとタイマー開始"
                : "描き始めるとタイマー開始"}
            </span>
          </div>

          <Toolbar
            selectedColor={selectedColor}
            selectedSizeRatio={selectedSizeRatio}
            canUndo={session.strokes.length > 0}
            onSelectColor={setSelectedColor}
            onSelectSize={setSelectedSizeRatio}
            onUndo={session.undo}
            onReset={handleReset}
          />
        </div>
      )}
    </main>
  );
}
