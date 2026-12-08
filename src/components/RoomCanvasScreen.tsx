"use client";

import Link from "next/link";
import { useEffect } from "react";
import { RakugakiApp } from "@/components/RakugakiApp";
import { FREE_CANVAS_ROOM, FREE_CANVAS_ROOM_ID } from "@/constants/rooms";
import { useRoomDetail } from "@/hooks/useRoomDetail";
import { rememberRecentRoom } from "@/lib/clientStorage";

interface RoomCanvasScreenProps {
  roomId: string;
}

function normalizeCode(raw: string): string {
  return raw.trim().replace(/[\s-]+/g, "").toUpperCase();
}

function SharedRoomScreen({ roomCode }: { roomCode: string }) {
  const { room, pages, isLoading, isRefreshing, error, reload, appendPage } =
    useRoomDetail(roomCode);

  useEffect(() => {
    if (room) {
      rememberRecentRoom({ code: room.code, name: room.name });
    }
  }, [room]);

  if (isLoading) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col justify-center px-3 py-6 sm:px-5">
        <div className="space-y-2 rounded-3xl border-2 border-[#E6DDD0] bg-[#FFFDF9] p-6 text-center shadow-[0_6px_20px_-6px_rgba(92,75,56,0.12)]">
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
      <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col justify-center px-3 py-6 sm:px-5">
        <section className="space-y-4 rounded-3xl border-2 border-[#E6DDD0] bg-[#FFFDF9] p-6 text-center shadow-[0_6px_20px_-6px_rgba(92,75,56,0.12)] sm:p-8">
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
            <div className="rounded-2xl border border-[#EAD4C6] bg-[#FAF6F0] p-3.5 text-left text-xs text-[#5E5348]">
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
                className="inline-flex items-center justify-center rounded-full bg-[#6A8EAE] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#5B7E9E] active:scale-95"
              >
                再試行する
              </button>
            )}
            <Link
              href="/"
              className="inline-flex items-center justify-center rounded-full border-2 border-[#E0D5C3] bg-[#FAF6F0] px-5 py-2.5 text-sm font-bold text-[#5E5348] transition hover:bg-[#F1E9DC]"
            >
              もくじへ戻る
            </Link>
            <Link
              href={`/room/${FREE_CANVAS_ROOM_ID}`}
              className="inline-flex items-center justify-center rounded-full bg-[#D97757] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#C96747]"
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
        isFreeCanvas: false,
      }}
      pages={pages}
      isRefreshing={isRefreshing}
      onRefreshPages={reload}
      onPageCreated={appendPage}
    />
  );
}

/**
 * URLパラメータの roomId を解決し、フリーキャンバスまたは Neon 共有ルームを表示する。
 */
export function RoomCanvasScreen({ roomId }: RoomCanvasScreenProps) {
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
  return <SharedRoomScreen key={normalizedCode} roomCode={normalizedCode} />;
}
