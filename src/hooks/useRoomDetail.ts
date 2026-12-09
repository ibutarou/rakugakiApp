"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiClientError, fetchRoomDetail } from "@/lib/apiClient";
import type { PageReactionRecord } from "@/types/reaction";
import type {
  ApiErrorCode,
  DrawingPageRecord,
  RoomDetailResponse,
  RoomSummary,
} from "@/types/room";

const DEFAULT_INITIAL_PAGE_LIMIT = 20;
const LOAD_OLDER_PAGE_LIMIT = 20;

export interface RoomDetailErrorState {
  code: ApiErrorCode;
  message: string;
  hint?: string;
}

export interface UseRoomDetailOptions {
  initialPageId?: string;
}

export interface UseRoomDetailReturn {
  room: RoomSummary | null;
  pages: DrawingPageRecord[];
  totalPageCount: number;
  hasMoreOlder: boolean;
  isLoading: boolean;
  isRefreshing: boolean;
  isLoadingOlder: boolean;
  error: RoomDetailErrorState | null;
  loadOlderError: string | null;
  reload: () => Promise<void>;
  loadOlderPages: () => Promise<{ loadedCount: number }>;
  appendPage: (page: DrawingPageRecord) => void;
  removePage: (pageId: string) => void;
  appendReaction: (pageId: string, reaction: PageReactionRecord) => void;
  removeReaction: (pageId: string, reactionId: string) => void;
  updateRoomSummary: (nextRoom: RoomSummary) => void;
}

function toDetailError(err: unknown): RoomDetailErrorState {
  if (err instanceof ApiClientError) {
    return {
      code: err.code,
      message: err.message,
      hint: err.hint,
    };
  }
  return {
    code: "NETWORK_ERROR",
    message: "ルームの読み込みに失敗しました。",
  };
}

/**
 * 指定されたルームコードのルーム情報・累積ページ一覧を Neon API から取得するフック。
 * 初回は最新20件を取得し、過去のページへさかのぼる際に追加読み込みできる。
 */
export function useRoomDetail(
  roomCode: string,
  options?: UseRoomDetailOptions,
): UseRoomDetailReturn {
  const initialPageId = options?.initialPageId;

  const [room, setRoom] = useState<RoomSummary | null>(null);
  const [pages, setPages] = useState<DrawingPageRecord[]>([]);
  const [totalPageCount, setTotalPageCount] = useState(0);
  const [hasMoreOlder, setHasMoreOlder] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const [error, setError] = useState<RoomDetailErrorState | null>(null);
  const [loadOlderError, setLoadOlderError] = useState<string | null>(null);

  const hasLoadedRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const pagesRef = useRef<DrawingPageRecord[]>([]);
  const oldestCursorRef = useRef<{ createdAt: string; id: string } | null>(
    null,
  );
  const isLoadingOlderRef = useRef(false);

  useEffect(() => {
    pagesRef.current = pages;
  }, [pages]);

  const applyInitialOrReloadResponse = useCallback((data: RoomDetailResponse) => {
    const resolvedTotal = Math.max(
      data.pagination?.totalCount ??
        data.room.activePageCount ??
        data.pages.length,
      data.pages.length,
    );
    hasLoadedRef.current = true;
    pagesRef.current = data.pages;
    oldestCursorRef.current =
      data.pagination?.oldestCursor ??
      (data.pages.length > 0
        ? { createdAt: data.pages[0].createdAt, id: data.pages[0].id }
        : null);
    setRoom(data.room);
    setPages(data.pages);
    setTotalPageCount(resolvedTotal);
    setHasMoreOlder(Boolean(data.pagination?.hasMoreOlder));
    setLoadOlderError(null);
    setError(null);
  }, []);

  const reload = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    if (hasLoadedRef.current) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setError(null);

    const reloadLimit = Math.min(
      50,
      Math.max(DEFAULT_INITIAL_PAGE_LIMIT, pagesRef.current.length),
    );

    try {
      const data = await fetchRoomDetail(roomCode, {
        signal: controller.signal,
        limit: reloadLimit,
      });
      if (controller.signal.aborted) return;
      applyInitialOrReloadResponse(data);
      setIsLoading(false);
      setIsRefreshing(false);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      if (controller.signal.aborted) return;
      setError(toDetailError(err));
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [applyInitialOrReloadResponse, roomCode]);

  useEffect(() => {
    let active = true;
    hasLoadedRef.current = false;
    oldestCursorRef.current = null;
    isLoadingOlderRef.current = false;
    const controller = new AbortController();
    abortRef.current = controller;

    fetchRoomDetail(roomCode, {
      signal: controller.signal,
      limit: DEFAULT_INITIAL_PAGE_LIMIT,
      includePageId: initialPageId,
    })
      .then((data) => {
        if (!active || controller.signal.aborted) return;
        applyInitialOrReloadResponse(data);
        setIsLoading(false);
      })
      .catch((err) => {
        if (!active || controller.signal.aborted) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(toDetailError(err));
        setIsLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [applyInitialOrReloadResponse, initialPageId, roomCode]);

  const loadOlderPages = useCallback(async (): Promise<{
    loadedCount: number;
  }> => {
    const cursor = oldestCursorRef.current;
    if (isLoadingOlderRef.current || !cursor) {
      return { loadedCount: 0 };
    }

    isLoadingOlderRef.current = true;
    setIsLoadingOlder(true);
    setLoadOlderError(null);

    try {
      const data = await fetchRoomDetail(roomCode, {
        limit: LOAD_OLDER_PAGE_LIMIT,
        beforeCreatedAt: cursor.createdAt,
        beforeId: cursor.id,
      });

      const currentPages = pagesRef.current;
      const existingIds = new Set(currentPages.map((page) => page.id));
      const uniqueOlder = data.pages.filter(
        (page) => !existingIds.has(page.id),
      );
      const mergedPages = [...uniqueOlder, ...currentPages];

      pagesRef.current = mergedPages;
      setPages(mergedPages);

      const nextTotal = Math.max(
        data.pagination?.totalCount ?? mergedPages.length,
        mergedPages.length,
      );
      setTotalPageCount(nextTotal);
      setHasMoreOlder(Boolean(data.pagination?.hasMoreOlder));

      if (data.pagination?.oldestCursor) {
        oldestCursorRef.current = data.pagination.oldestCursor;
      } else if (mergedPages.length > 0) {
        oldestCursorRef.current = {
          createdAt: mergedPages[0].createdAt,
          id: mergedPages[0].id,
        };
      }

      setRoom((prev) =>
        prev
          ? {
              ...prev,
              activePageCount: nextTotal,
              latestPageAt: data.room.latestPageAt ?? prev.latestPageAt,
            }
          : data.room,
      );

      return { loadedCount: uniqueOlder.length };
    } catch (err) {
      if (err instanceof ApiClientError) {
        setLoadOlderError(err.message);
      } else {
        setLoadOlderError("過去のページの読み込みに失敗しました。");
      }
      return { loadedCount: 0 };
    } finally {
      isLoadingOlderRef.current = false;
      setIsLoadingOlder(false);
    }
  }, [roomCode]);

  const appendPage = useCallback((page: DrawingPageRecord) => {
    const current = pagesRef.current;
    if (current.some((item) => item.id === page.id)) return;

    const nextPages = [...current, page];
    pagesRef.current = nextPages;
    setPages(nextPages);

    if (!oldestCursorRef.current && nextPages.length > 0) {
      oldestCursorRef.current = {
        createdAt: nextPages[0].createdAt,
        id: nextPages[0].id,
      };
    }

    setTotalPageCount((prev) => Math.max(nextPages.length, prev + 1));
    setRoom((prev) =>
      prev
        ? {
            ...prev,
            activePageCount: prev.activePageCount + 1,
            latestPageAt: page.createdAt,
          }
        : prev,
    );
  }, []);

  const removePage = useCallback((pageId: string) => {
    const current = pagesRef.current;
    const nextPages = current.filter((page) => page.id !== pageId);
    if (nextPages.length === current.length) return;

    pagesRef.current = nextPages;
    setPages(nextPages);

    if (nextPages.length > 0) {
      oldestCursorRef.current = {
        createdAt: nextPages[0].createdAt,
        id: nextPages[0].id,
      };
    }

    setTotalPageCount((prev) => Math.max(nextPages.length, prev - 1));
    setRoom((prev) => {
      if (!prev) return prev;
      const nextCount = Math.max(nextPages.length, prev.activePageCount - 1);
      return {
        ...prev,
        activePageCount: nextCount,
        latestPageAt:
          nextPages.length > 0
            ? nextPages[nextPages.length - 1].createdAt
            : nextCount === 0
              ? null
              : prev.latestPageAt,
      };
    });
  }, []);

  const appendReaction = useCallback(
    (pageId: string, reaction: PageReactionRecord) => {
      setPages((prev) =>
        prev.map((page) => {
          if (page.id !== pageId) return page;
          const existing = page.reactions ?? [];
          const hasExisting = existing.some((item) => item.id === reaction.id);
          return {
            ...page,
            reactions: hasExisting
              ? existing.map((item) =>
                  item.id === reaction.id ? reaction : item,
                )
              : [...existing, reaction],
          };
        }),
      );
    },
    [],
  );

  const removeReaction = useCallback((pageId: string, reactionId: string) => {
    setPages((prev) =>
      prev.map((page) => {
        if (page.id !== pageId) return page;
        const existing = page.reactions ?? [];
        const next = existing.filter((item) => item.id !== reactionId);
        if (next.length === existing.length) return page;
        return {
          ...page,
          reactions: next,
        };
      }),
    );
  }, []);

  const updateRoomSummary = useCallback((nextRoom: RoomSummary) => {
    setRoom(nextRoom);
  }, []);

  return {
    room,
    pages,
    totalPageCount,
    hasMoreOlder,
    isLoading,
    isRefreshing,
    isLoadingOlder,
    error,
    loadOlderError,
    reload,
    loadOlderPages,
    appendPage,
    removePage,
    appendReaction,
    removeReaction,
    updateRoomSummary,
  };
}
