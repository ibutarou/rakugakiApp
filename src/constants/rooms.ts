import type { CanvasRoomInfo } from "@/types/room";

/** フリーキャンバス遷移用の予約ルームID */
export const FREE_CANVAS_ROOM_ID = "free";

/** フリーキャンバス用セッション情報 */
export const FREE_CANVAS_ROOM: CanvasRoomInfo = {
  id: FREE_CANVAS_ROOM_ID,
  code: "FREE",
  name: "フリーキャンバス",
  isFreeCanvas: true,
};

/** ニックネーム未入力時のデフォルト表示名 */
export const DEFAULT_AUTHOR_NAME = "ななしさん";

/** 落書きページの既定保持時間（時間） */
export const DEFAULT_ROOM_TTL_HOURS = 24;

/** ルーム作成時に選べるページ消滅までの時間 */
export const ROOM_TTL_OPTIONS: ReadonlyArray<{ hours: number; label: string }> = [
  { hours: 1, label: "1時間" },
  { hours: 6, label: "6時間" },
  { hours: 24, label: "24時間" },
  { hours: 72, label: "3日間" },
];
