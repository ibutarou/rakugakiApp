"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { BookPageView } from "@/components/BookPageView";
import { DrawingCanvas } from "@/components/DrawingCanvas";
import { ResultPanel } from "@/components/ResultPanel";
import { SessionHeader } from "@/components/SessionHeader";
import { Toolbar } from "@/components/Toolbar";
import {
  BRUSH_COLORS,
  BRUSH_SIZES,
  FIXED_DURATION_SEC,
} from "@/constants/drawing";
import { DEFAULT_PROMPT, pickRandomPrompt } from "@/constants/prompts";
import { useDrawingSession } from "@/hooks/useDrawingSession";
import { useStrokePlayback } from "@/hooks/useStrokePlayback";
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
import type { PromptOption } from "@/types/drawing";
import type { BookPage } from "@/types/member";
import type { CanvasRoomInfo, DrawingPageRecord } from "@/types/room";

interface RakugakiAppProps {
  room?: CanvasRoomInfo;
  pages?: DrawingPageRecord[];
  isRefreshing?: boolean;
  onRefreshPages?: () => Promise<void>;
  onPageCreated?: (page: DrawingPageRecord) => void;
}

type PageCursor = { kind: "artwork"; index: number } | { kind: "blank" };

const subscribeNoop = () => () => {};
const roomPromptCache = new Map<string, PromptOption>();

function getClientInitialPrompt(roomKey: string): PromptOption {
  const existing = roomPromptCache.get(roomKey);
  if (existing) return existing;

  const picked = pickRandomPrompt();
  roomPromptCache.set(roomKey, picked);
  return picked;
}

function getServerInitialPrompt(): PromptOption {
  return DEFAULT_PROMPT;
}

/**
 * 「絵本の中」の世界観でルーム内を管理するメインコンテナ。
 * 共有ルーム時は既存ページ（p.1〜p.N）と末尾の空き白紙ページ（p.(N+1)）を1つの本として管理する。
 */
export function RakugakiApp({
  room,
  pages = [],
  isRefreshing = false,
  onRefreshPages,
  onPageCreated,
}: RakugakiAppProps) {
  const isFreeCanvas = room?.isFreeCanvas ?? true;
  const roomKey = room?.code ?? room?.id ?? "free";

  const [pageCursor, setPageCursor] = useState<PageCursor>(
    pages.length === 0 ? { kind: "blank" } : { kind: "artwork", index: 0 },
  );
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

  const initialPrompt = useSyncExternalStore(
    subscribeNoop,
    () => getClientInitialPrompt(roomKey),
    getServerInitialPrompt,
  );
  const [rerolledPrompt, setRerolledPrompt] = useState<PromptOption | null>(
    null,
  );
  const currentPrompt = rerolledPrompt ?? initialPrompt;

  useEffect(() => {
    return () => {
      roomPromptCache.delete(roomKey);
    };
  }, [roomKey]);

  const myPageIdSet = useMemo(() => new Set(myPageIds), [myPageIds]);

  const bookPages = useMemo<BookPage[]>(() => {
    if (isFreeCanvas) return [];

    return pages.map((record, index) => {
      const isSelf = myPageIdSet.has(record.id);
      return {
        id: record.id,
        pageNumber: index + 1,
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
      };
    });
  }, [isFreeCanvas, myPageIdSet, pages]);

  const hasMyArtwork = useMemo(
    () => bookPages.some((page) => page.isSelf),
    [bookPages],
  );

  const session = useDrawingSession();
  const playback = useStrokePlayback(session.strokes);

  const activeSlotIndex =
    bookPages.length === 0
      ? 0
      : pageCursor.kind === "blank"
        ? bookPages.length
        : Math.min(Math.max(0, pageCursor.index), bookPages.length - 1);

  const handleChangeAuthorName = (nextName: string) => {
    setDraftAuthorName(nextName);
    setStoredNickname(nextName);
  };

  const handleRerollPrompt = () => {
    setRerolledPrompt(pickRandomPrompt(currentPrompt.id));
  };

  const handleSelectSlot = (nextIndex: number) => {
    if (isSubmitting) return;

    const clampedIndex = Math.min(Math.max(0, nextIndex), bookPages.length);
    const wasBlank = bookPages.length === 0 || pageCursor.kind === "blank";
    const willBeBlank = clampedIndex >= bookPages.length;

    if (wasBlank && !willBeBlank) {
      playback.stop();
      session.resetSession();
      setSubmitError(null);
    } else if (!wasBlank && willBeBlank) {
      playback.stop();
      session.resetSession();
      setSubmitError(null);
      setNoticeMessage(null);
      setRerolledPrompt(pickRandomPrompt(currentPrompt.id));
    }

    if (willBeBlank) {
      setPageCursor({ kind: "blank" });
    } else {
      setPageCursor({ kind: "artwork", index: clampedIndex });
    }
  };

  const handleReset = () => {
    playback.stop();
    session.resetSession();
    setSubmitError(null);
    setRerolledPrompt(pickRandomPrompt(currentPrompt.id));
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
      const { page } = await createRoomPage(room.code, {
        authorName,
        promptText: currentPrompt.text,
        strokes: session.strokes,
        durationSec: FIXED_DURATION_SEC,
      });

      const postedIndex = pages.length;
      rememberMyPageId(page.id);
      onPageCreated?.(page);

      playback.stop();
      session.resetSession();
      setRerolledPrompt(pickRandomPrompt(currentPrompt.id));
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
        blankPage={{
          phase: session.phase,
          remainingMs: session.remainingMs,
          strokes: session.strokes,
          activeStroke: session.activeStroke,
          selectedColor,
          selectedSizeRatio,
          promptText: currentPrompt.text,
          playbackStatus: playback.status,
          playbackSpeed: playback.speed,
          playbackTimeMs: playback.currentTimeMs,
          playbackProgress: playback.progress,
          authorName,
          isSubmitting,
          submitError,
          getElapsedMs: session.getElapsedMs,
          onStartSession: session.startSession,
          onBeginStroke: session.beginStroke,
          onAppendPoint: session.appendPoint,
          onEndStroke: session.endStroke,
          onUndo: session.undo,
          onFinishEarly: session.finishEarly,
          onReset: handleReset,
          onRerollPrompt: handleRerollPrompt,
          onSelectColor: setSelectedColor,
          onSelectSize: setSelectedSizeRatio,
          onTogglePlayback: handleTogglePlayback,
          onReplay: playback.replay,
          onSelectSpeed: playback.setSpeed,
          onChangeAuthorName: handleChangeAuthorName,
          onSubmitPage: () => void handleSubmitPage(),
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
        promptText={currentPrompt.text}
        onFinishEarly={session.finishEarly}
        onRerollPrompt={
          session.phase === "waiting" ? handleRerollPrompt : undefined
        }
        roomName={room?.name ?? "らくがきタイマー"}
        isFreeCanvas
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
        />
      </div>

      {session.phase === "finished" ? (
        <ResultPanel
          promptText={currentPrompt.text}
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
          {session.phase === "waiting" && (
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5 text-xs text-[#7A6D60]">
                <span className="shrink-0 rounded-full bg-[#E9F0E6] px-2 py-0.5 text-[10px] font-bold text-[#4E6E52]">
                  20秒（固定）
                </span>
                <span className="truncate font-medium">描くかボタンで開始</span>
              </div>
              <button
                type="button"
                onClick={session.startSession}
                className="shrink-0 rounded-full bg-[#D97757] px-3.5 py-1 text-xs font-bold text-white transition hover:bg-[#C96747] active:scale-95"
              >
                描き始める
              </button>
            </div>
          )}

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
