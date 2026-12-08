import type { Stroke } from "@/types/drawing";

/** 6種類の定型感情リアクションプリセットID */
export type ReactionPresetId =
  | "like"
  | "heart"
  | "laugh"
  | "cry"
  | "question"
  | "clap";

/** ページに付与できるリアクション種別（6種プリセット + 自由描き） */
export type ReactionKind = ReactionPresetId | "free";

/** プリセット感情のメタ情報 */
export interface ReactionPresetMeta {
  id: ReactionPresetId;
  label: string;
  symbol: string;
  hint: string;
  defaultColor: string;
  chipClass: string;
}

/** ユーザーが localStorage に保存する手書きプリセット */
export interface SavedReactionPreset {
  presetId: ReactionPresetId;
  strokes: Stroke[];
  updatedAt: string;
}

/** 保存済みプリセットマップ */
export type ReactionPresetMap = Partial<
  Record<ReactionPresetId, SavedReactionPreset>
>;

/** ページに付与されたリアクションレコード */
export interface PageReactionRecord {
  id: string;
  pageId: string;
  kind: ReactionKind;
  authorName: string;
  strokes: Stroke[];
  createdAt: string;
}

/** リアクション投稿APIへの入力 */
export interface CreateReactionInput {
  kind: ReactionKind;
  authorName?: string;
  strokes: Stroke[];
  /** 既存の自分のリアクションを上書きする場合のID */
  replaceReactionId?: string;
}
