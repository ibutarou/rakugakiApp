import type { PageDrawingPart, Stroke } from "@/types/drawing";
import type { PageReactionRecord } from "@/types/reaction";

/** ルーム内に表示するメンバー作品情報 */
export interface RoomMember {
  id: string;
  name: string;
  isSelf: boolean;
  accentClass: string;
  promptText: string;
  postedAgo: string;
  strokes: Stroke[];
}

/** 自分が描き終えて自分のページへ反映する作品データ */
export interface UserArtwork {
  promptText: string;
  strokes: Stroke[];
}

/** 絵本の目次・ページ閲覧で扱う1ページ分のデータ */
export interface BookPage {
  id: string;
  pageNumber: number;
  name: string;
  isSelf: boolean;
  accentClass: string;
  hasArtwork: boolean;
  promptText?: string;
  statusLabel: string;
  metaLabel?: string;
  dateTimeLabel?: string;
  createdAt?: string;
  expiresAt?: string;
  remainingLabel?: string;
  strokes: Stroke[];
  parts?: PageDrawingPart[];
  reactions: PageReactionRecord[];
}
