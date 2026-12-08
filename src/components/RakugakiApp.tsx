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

type RoomViewState =
  | { kind: "page"; index: number }
  | { kind: "canvas" };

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
 * 共有ルーム時は Neon から取得したページを1ページずつめくり、白紙キャンバスで描いた絵を投稿・共有できる。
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

  const [viewState, setViewState] = useState<RoomViewState>(
    isFreeCanvas ? { kind: "canvas" } : { kind: "page", index: 0 },
  );
  const [lastPageIndex, setLastPageIndex] = useState(0);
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

  const handleChangeAuthorName = (nextName: string) => {
    setDraftAuthorName(nextName);
    setStoredNickname(nextName);
  };

  const handleRerollPrompt = () => {
    setRerolledPrompt(pickRandomPrompt(currentPrompt.id));
  };

  const handleOpenCanvas = () => {
    if (viewState.kind === "page") {
      setLastPageIndex(viewState.index);
    }
    playback.stop();
    session.resetSession();
    setSubmitError(null);
    setNoticeMessage(null);
    setRerolledPrompt(pickRandomPrompt(currentPrompt.id));
    setViewState({ kind: "canvas" });
  };

  const handleBackToPages = () => {
    playback.stop();
    session.resetSession();
    setSubmitError(null);
    setViewState({ kind: "page", index: lastPageIndex });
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

      rememberMyPageId(page.id);
      const nextIndex = pages.length;
      onPageCreated?.(page);

      playback.stop();
      session.resetSession();
      setIsSubmitting(false);
      setNoticeMessage("ページをルームに投稿しました！");
      setLastPageIndex(nextIndex);
      setViewState({ kind: "page", index: nextIndex });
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

  if (!isFreeCanvas && viewState.kind === "page") {
    return (
      <BookPageView
        roomName={room?.name ?? "らくがき絵本"}
        roomCode={room?.code}
        ttlHours={room?.ttlHours}
        pages={bookPages}
        currentIndex={viewState.index}
        hasMyArtwork={hasMyArtwork}
        isRefreshing={isRefreshing}
        noticeMessage={noticeMessage}
        onDismissNotice={() => setNoticeMessage(null)}
        onRefresh={
          onRefreshPages ? () => void onRefreshPages() : undefined
        }
        onChangeIndex={(nextIndex) => {
          setLastPageIndex(nextIndex);
          setViewState({ kind: "page", index: nextIndex });
        }}
        onOpenCanvas={handleOpenCanvas}
      />
    );
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-3 px-3 py-3 sm:gap-4 sm:px-5 sm:py-5">
      <SessionHeader
        phase={session.phase}
        remainingMs={session.remainingMs}
        playbackStatus={playback.status}
        promptText={currentPrompt.text}
        onFinishEarly={session.finishEarly}
        onRerollPrompt={
          session.phase === "waiting" ? handleRerollPrompt : undefined
        }
        onBackToPages={isFreeCanvas ? undefined : handleBackToPages}
        roomName={room?.name ?? "らくがきタイマー"}
        isFreeCanvas={isFreeCanvas}
      />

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
          isSharedRoom={!isFreeCanvas}
          authorName={authorName}
          onChangeAuthorName={handleChangeAuthorName}
          isSubmitting={isSubmitting}
          submitError={submitError}
          onSubmitPage={isFreeCanvas ? undefined : () => void handleSubmitPage()}
          onBackToPages={isFreeCanvas ? undefined : handleBackToPages}
        />
      ) : (
        <>
          {session.phase === "waiting" && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-3xl border-2 border-[#E6DDD0] bg-[#FFFDF9] px-4 py-2.5 shadow-[0_6px_20px_-6px_rgba(92,75,56,0.1)]">
              <div className="flex items-center gap-2">
                <span className="rounded-full border border-[#C9DBC4] bg-[#E9F0E6] px-3 py-0.5 text-xs font-bold text-[#4E6E52]">
                  20秒（固定）
                </span>
                <span className="text-xs font-medium text-[#7A6D60]">
                  描くかボタンで開始
                </span>
              </div>
              <button
                type="button"
                onClick={session.startSession}
                className="rounded-full bg-[#D97757] px-4 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#C96747] active:scale-95 sm:text-sm"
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
        </>
      )}
    </main>
  );
}
