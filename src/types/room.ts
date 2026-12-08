import type { PageDrawingPart, Stroke } from "@/types/drawing";
import type { PageReactionRecord } from "@/types/reaction";

/** APIエラー種別 */
export type ApiErrorCode =
  | "DB_NOT_CONFIGURED"
  | "DB_ERROR"
  | "NOT_FOUND"
  | "VALIDATION_ERROR"
  | "PAYLOAD_TOO_LARGE"
  | "NETWORK_ERROR";

/** API共通エラーペイロード */
export interface ApiErrorPayload {
  error: {
    code: ApiErrorCode;
    message: string;
    hint?: string;
  };
}

/** ホーム画面の本棚／APIで扱う共有ルーム概要 */
export interface RoomSummary {
  id: string;
  code: string;
  name: string;
  description: string;
  ttlHours: number;
  activePageCount: number;
  createdAt: string;
  updatedAt?: string;
  latestPageAt?: string | null;
}

/** Neon Postgres に保存・取得される落書きページレコード */
export interface DrawingPageRecord {
  id: string;
  roomId: string;
  authorName: string;
  promptText: string;
  strokes: Stroke[];
  parts: PageDrawingPart[];
  strokeCount: number;
  durationSec: number;
  createdAt: string;
  expiresAt: string;
  reactions: PageReactionRecord[];
}

/** ルームページ一覧のページネーション情報 */
export interface RoomPagesPagination {
  totalCount: number;
  limit: number;
  hasMoreOlder: boolean;
  oldestCursor: {
    createdAt: string;
    id: string;
  } | null;
}

/** ルーム詳細取得APIのレスポンス */
export interface RoomDetailResponse {
  room: RoomSummary;
  pages: DrawingPageRecord[];
  pagination?: RoomPagesPagination;
  serverTime: string;
}

/** ルーム作成APIへの入力 */
export interface CreateRoomInput {
  name: string;
  description?: string;
  ttlHours?: number;
}

/** 落書きページ投稿APIへの入力 */
export interface CreatePageInput {
  authorName?: string;
  promptText: string;
  strokes?: Stroke[];
  parts?: PageDrawingPart[];
  durationSec?: number;
}

/** 複数ルーム一括投稿APIへの入力 */
export interface BatchCreatePageInput extends CreatePageInput {
  roomCodes: string[];
}

/** 複数ルーム一括投稿APIにおけるルーム別結果 */
export type BatchPageResultItem =
  | {
      code: string;
      ok: true;
      page: DrawingPageRecord;
    }
  | {
      code: string;
      ok: false;
      error: ApiErrorPayload["error"];
    };

/** 複数ルーム一括投稿APIのレスポンス */
export interface BatchCreatePagesResponse {
  results: BatchPageResultItem[];
}

/** キャンバス画面へ渡すルーム文脈 */
export interface CanvasRoomInfo {
  id: string;
  code: string;
  name: string;
  description?: string;
  ttlHours?: number;
  isFreeCanvas: boolean;
}
