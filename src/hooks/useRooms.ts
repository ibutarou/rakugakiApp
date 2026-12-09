"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiClientError, createRoom, fetchRooms } from "@/lib/apiClient";
import type { ApiErrorCode, CreateRoomInput, RoomSummary } from "@/types/room";

export interface RoomsErrorState {
  code: ApiErrorCode;
  message: string;
  hint?: string;
}

export interface UseRoomsReturn {
  rooms: RoomSummary[];
  serverTime: string | null;
  isLoading: boolean;
  error: RoomsErrorState | null;
  reload: () => Promise<void>;
  createNewRoom: (input: CreateRoomInput) => Promise<RoomSummary>;
  updateRoomSummary: (updatedRoom: RoomSummary) => void;
}

function toErrorState(err: unknown): RoomsErrorState {
  if (err instanceof ApiClientError) {
    return {
      code: err.code,
      message: err.message,
      hint: err.hint,
    };
  }
  return {
    code: "NETWORK_ERROR",
    message: "ルーム一覧の取得に失敗しました。",
  };
}

const SILENT_REFRESH_MIN_INTERVAL_MS = 1500;

/**
 * Neon API 経由で共有ルーム一覧の取得・作成を行うクライアントフック。
 * 初回・明示更新に加えて、ブラウザバック（bfcache復帰）やタブ再表示時にも最新表紙を静かに再取得する。
 */
export function useRooms(): UseRoomsReturn {
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [serverTime, setServerTime] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<RoomsErrorState | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const silentAbortRef = useRef<AbortController | null>(null);
  const hasLoadedRef = useRef(false);
  const lastFetchedAtRef = useRef(0);
  const isExplicitLoadingRef = useRef(true);

  const loadRooms = useCallback(async () => {
    abortRef.current?.abort();
    silentAbortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    isExplicitLoadingRef.current = true;

    setIsLoading(true);
    setError(null);

    try {
      const data = await fetchRooms(controller.signal);
      if (controller.signal.aborted) return;
      hasLoadedRef.current = true;
      lastFetchedAtRef.current = Date.now();
      isExplicitLoadingRef.current = false;
      setRooms(data.rooms);
      setServerTime(data.serverTime);
      setIsLoading(false);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      if (controller.signal.aborted) return;
      isExplicitLoadingRef.current = false;
      setError(toErrorState(err));
      setIsLoading(false);
    }
  }, []);

  const refreshSilently = useCallback(async () => {
    if (!hasLoadedRef.current || isExplicitLoadingRef.current) return;
    if (Date.now() - lastFetchedAtRef.current < SILENT_REFRESH_MIN_INTERVAL_MS) {
      return;
    }

    silentAbortRef.current?.abort();
    const controller = new AbortController();
    silentAbortRef.current = controller;

    try {
      const data = await fetchRooms(controller.signal);
      if (controller.signal.aborted) return;
      lastFetchedAtRef.current = Date.now();
      setRooms(data.rooms);
      setServerTime(data.serverTime);
      setError(null);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      // 既に表示中の本棚一覧は維持し、バックグラウンド更新失敗時は表示を壊さない
    }
  }, []);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    abortRef.current = controller;
    isExplicitLoadingRef.current = true;

    fetchRooms(controller.signal)
      .then((data) => {
        if (!active || controller.signal.aborted) return;
        hasLoadedRef.current = true;
        lastFetchedAtRef.current = Date.now();
        isExplicitLoadingRef.current = false;
        setRooms(data.rooms);
        setServerTime(data.serverTime);
        setIsLoading(false);
      })
      .catch((err) => {
        if (!active || controller.signal.aborted) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        isExplicitLoadingRef.current = false;
        setError(toErrorState(err));
        setIsLoading(false);
      });

    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        void refreshSilently();
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void refreshSilently();
      }
    };

    window.addEventListener("pageshow", handlePageShow);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      active = false;
      controller.abort();
      silentAbortRef.current?.abort();
      window.removeEventListener("pageshow", handlePageShow);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [refreshSilently]);

  const createNewRoom = useCallback(async (input: CreateRoomInput) => {
    const { room } = await createRoom(input);
    hasLoadedRef.current = true;
    lastFetchedAtRef.current = Date.now();
    setRooms((prev) => [room, ...prev.filter((item) => item.id !== room.id)]);
    setServerTime(room.updatedAt ?? room.createdAt);
    return room;
  }, []);

  const updateRoomSummary = useCallback((updatedRoom: RoomSummary) => {
    lastFetchedAtRef.current = Date.now();
    setRooms((prev) =>
      prev.map((item) => (item.id === updatedRoom.id ? updatedRoom : item)),
    );
  }, []);

  return {
    rooms,
    serverTime,
    isLoading,
    error,
    reload: loadRooms,
    createNewRoom,
    updateRoomSummary,
  };
}
