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

/**
 * Neon API 経由で共有ルーム一覧の取得・作成を行うクライアントフック。
 */
export function useRooms(): UseRoomsReturn {
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [serverTime, setServerTime] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<RoomsErrorState | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const loadRooms = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    setError(null);

    try {
      const data = await fetchRooms(controller.signal);
      if (controller.signal.aborted) return;
      setRooms(data.rooms);
      setServerTime(data.serverTime);
      setIsLoading(false);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      if (controller.signal.aborted) return;
      setError(toErrorState(err));
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    abortRef.current = controller;

    fetchRooms(controller.signal)
      .then((data) => {
        if (!active || controller.signal.aborted) return;
        setRooms(data.rooms);
        setServerTime(data.serverTime);
        setIsLoading(false);
      })
      .catch((err) => {
        if (!active || controller.signal.aborted) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(toErrorState(err));
        setIsLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  const createNewRoom = useCallback(async (input: CreateRoomInput) => {
    const { room } = await createRoom(input);
    setRooms((prev) => [room, ...prev.filter((item) => item.id !== room.id)]);
    setServerTime(room.updatedAt ?? room.createdAt);
    return room;
  }, []);

  return {
    rooms,
    serverTime,
    isLoading,
    error,
    reload: loadRooms,
    createNewRoom,
  };
}
