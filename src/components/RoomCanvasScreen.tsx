"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef } from "react";
import { RakugakiApp } from "@/components/RakugakiApp";
import { FREE_CANVAS_ROOM, FREE_CANVAS_ROOM_ID } from "@/constants/rooms";
import { useRoomDetail } from "@/hooks/useRoomDetail";
import {
  getLastPostRoomCodes,
  leaveRoomLocally,
  rememberLastPostRoomCodes,
  unleaveRoomLocally,
} from "@/lib/clientStorage";

interface RoomCanvasScreenProps {
  roomId: string;
}

function normalizeCode(raw: string): string {
  return raw.trim().replace(/[\s-]+/g, "").toUpperCase();
}

function SharedRoomScreen({
  roomCode,
  initialPageId,
}: {
  roomCode: string;
  initialPageId?: string;
}) {
  const router = useRouter();
  const {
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
  } = useRoomDetail(roomCode, { initialPageId });

  const isLeavingRef = useRef(false);
  const loadedRoomCode = room?.code;

  useEffect(() => {
    if (!loadedRoomCode || isLeavingRef.current) return;
    unleaveRoomLocally(loadedRoomCode);
    if (!getLastPostRoomCodes().includes(loadedRoomCode)) {
      rememberLastPostRoomCodes([loadedRoomCode]);
    }
  }, [loadedRoomCode]);

  const handleLeaveRoom = useCallback(async () => {
    if (!loadedRoomCode) return;
    isLeavingRef.current = true;
    try {
      leaveRoomLocally(loadedRoomCode);
      router.replace("/");
    } catch (err) {
      isLeavingRef.current = false;
      throw err;
    }
  }, [loadedRoomCode, router]);

  if (isLoading) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-4 py-6 text-center sm:border-l sm:border-[#E6DDD0]/80 sm:px-7">
        <div className="space-y-2 py-6">
          <p className="text-sm font-bold text-[#3D352E]">
            ルーム（{roomCode}）を読み込み中...
          </p>
          <p className="text-xs text-[#8A7B6D]">
            データベース起動中は数秒かかることがあります
          </p>
        </div>
      </main>
    );
  }

  if (error || !room) {
    const isNotFound = error?.code === "NOT_FOUND";
    const isNotConfigured = error?.code === "DB_NOT_CONFIGURED";

    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-4 py-6 sm:border-l sm:border-[#E6DDD0]/80 sm:px-7">
        <section className="space-y-4 py-6 text-center">
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold text-[#3D352E] sm:text-xl">
              {isNotFound
                ? `ルームコード「${roomCode}」が見つかりませんでした`
                : "ルームを読み込めませんでした"}
            </h1>
            <p className="text-xs leading-relaxed text-[#7A6D60] sm:text-sm">
              {error?.message ??
                "ルームの取得中にエラーが発生しました。もう一度お試しください。"}
            </p>
            {error?.hint && (
              <p className="text-xs leading-relaxed text-[#8A7B6D]">
                {error.hint}
              </p>
            )}
          </div>

          {isNotConfigured && (
            <div className="rounded-xl bg-[#EFE7DA]/75 p-3.5 text-left text-xs text-[#5E5348]">
              <p className="font-bold">DB未設定時の確認ポイント:</p>
              <p className="mt-1 leading-relaxed">
                <code>.env.local</code> に Neon の <code>DATABASE_URL</code>{" "}
                を設定すると共有ルームが利用できます。DBなしでもフリーキャンバスは利用できます。
              </p>
            </div>
          )}

          <div className="flex flex-col justify-center gap-2.5 pt-2 sm:flex-row">
            {!isNotFound && (
              <button
                type="button"
                onClick={() => void reload()}
                className="inline-flex items-center justify-center rounded-full bg-[#6A8EAE] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#5B7E9E] active:scale-95"
              >
                再試行する
              </button>
            )}
            <Link
              href="/"
              className="inline-flex items-center justify-center rounded-full bg-[#EFE7DA] px-5 py-2.5 text-sm font-bold text-[#5E5348] transition hover:bg-[#E7DAC7]"
            >
              本棚へ戻る
            </Link>
            <Link
              href={`/room/${FREE_CANVAS_ROOM_ID}`}
              className="inline-flex items-center justify-center rounded-full bg-[#D97757] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#C96747]"
            >
              フリーキャンバスへ
            </Link>
          </div>
        </section>
      </main>
    );
  }

  return (
    <RakugakiApp
      key={room.code}
      room={{
        id: room.id,
        code: room.code,
        name: room.name,
        description: room.description,
        ttlHours: room.ttlHours,
        cover: room.cover,
        isFreeCanvas: false,
      }}
      pages={pages}
      totalPageCount={totalPageCount}
      hasMoreOlder={hasMoreOlder}
      initialPageId={initialPageId}
      isRefreshing={isRefreshing}
      isLoadingOlder={isLoadingOlder}
      loadOlderError={loadOlderError}
      onRefreshPages={reload}
      onLoadOlderPages={loadOlderPages}
      onPageCreated={appendPage}
      onPageDeleted={removePage}
      onLeaveRoom={handleLeaveRoom}
      onReactionCreated={appendReaction}
      onReactionDeleted={removeReaction}
      onRoomUpdated={updateRoomSummary}
    />
  );
}

/**
 * URLパラメータの roomId を解決し、フリーキャンバスまたは Neon 共有ルームを表示する。
 */
export function RoomCanvasScreen({ roomId }: RoomCanvasScreenProps) {
  const searchParams = useSearchParams();
  const initialPageId = searchParams.get("page")?.trim() || undefined;

  let decodedId = roomId;
  try {
    decodedId = decodeURIComponent(roomId);
  } catch {
    decodedId = roomId;
  }

  if (decodedId.trim().toLowerCase() === FREE_CANVAS_ROOM_ID) {
    return <RakugakiApp key={FREE_CANVAS_ROOM_ID} room={FREE_CANVAS_ROOM} />;
  }

  const normalizedCode = normalizeCode(decodedId);
  return (
    <SharedRoomScreen
      key={normalizedCode}
      roomCode={normalizedCode}
      initialPageId={initialPageId}
    />
  );
}
