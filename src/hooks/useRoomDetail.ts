"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiClientError, fetchRoomDetail } from "@/lib/apiClient";
import type { PageReactionRecord } from "@/types/reaction";
import type {
  ApiErrorCode,
  DrawingPageRecord,
  RoomSummary,
} from "@/types/room";

export interface RoomDetailErrorState {
  code: ApiErrorCode;
  message: string;
  hint?: string;
}

export interface UseRoomDetailReturn {
  room: RoomSummary | null;
  pages: DrawingPageRecord[];
  isLoading: boolean;
  isRefreshing: boolean;
  error: RoomDetailErrorState | null;
  reload: () => Promise<void>;
  appendPage: (page: DrawingPageRecord) => void;
  appendReaction: (pageId: string, reaction: PageReactionRecord) => void;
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
 * 指定されたルームコードのルーム情報・有効期限内ページ一覧を Neon API から取得するフック。
 */
export function useRoomDetail(roomCode: string): UseRoomDetailReturn {
  const [room, setRoom] = useState<RoomSummary | null>(null);
  const [pages, setPages] = useState<DrawingPageRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<RoomDetailErrorState | null>(null);

  const hasLoadedRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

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

    try {
      const data = await fetchRoomDetail(roomCode, controller.signal);
      if (controller.signal.aborted) return;
      hasLoadedRef.current = true;
      setRoom(data.room);
      setPages(data.pages);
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
  }, [roomCode]);

  useEffect(() => {
    let active = true;
    hasLoadedRef.current = false;
    const controller = new AbortController();
    abortRef.current = controller;

    fetchRoomDetail(roomCode, controller.signal)
      .then((data) => {
        if (!active || controller.signal.aborted) return;
        hasLoadedRef.current = true;
        setRoom(data.room);
        setPages(data.pages);
        setError(null);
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
  }, [roomCode]);

  const appendPage = useCallback((page: DrawingPageRecord) => {
    setPages((prev) => {
      if (prev.some((item) => item.id === page.id)) return prev;
      return [...prev, page];
    });
    setRoom((prev) =>
      prev
        ? {
            ...prev,
            activePageCount: prev.activePageCount + 1,
          }
        : prev,
    );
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

  return {
    room,
    pages,
    isLoading,
    isRefreshing,
    error,
    reload,
    appendPage,
    appendReaction,
  };
}
