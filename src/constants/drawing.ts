import type { BrushColor, BrushSize, PagePartTransform } from "@/types/drawing";

/** アースカラー／パステル調のやさしい色パレット */
export const BRUSH_COLORS: BrushColor[] = [
  { id: "sumi", label: "すみ", hex: "#3D352E" },
  { id: "terracotta", label: "テラコッタ", hex: "#D97757" },
  { id: "sage", label: "セージ", hex: "#6B8E6E" },
  { id: "sky", label: "スカイ", hex: "#6A8EAE" },
  { id: "mustard", label: "マスタード", hex: "#D9A441" },
  { id: "lavender", label: "ラベンダー", hex: "#9B7E9E" },
];

/** キャンバス幅に対する割合で定義した太さプリセット */
export const BRUSH_SIZES: BrushSize[] = [
  { id: "thin", label: "ほそい", sizeRatio: 0.008 },
  { id: "medium", label: "ふつう", sizeRatio: 0.018 },
  { id: "thick", label: "ふとい", sizeRatio: 0.034 },
];

/** 制限時間は20秒固定 */
export const FIXED_DURATION_SEC = 20;
export const DEFAULT_DURATION_SEC = FIXED_DURATION_SEC;

/**
 * 既存のページ投稿API（promptText 1〜100文字必須）との後方互換用内部値。
 * 画面上には表示せず、保存リクエスト送信時のみ使用する。
 */
export const FREE_DRAWING_PROMPT_TEXT = "いまの落書き";

/** 1ページあたりに描ける最大パーツ数（20秒×最大5回） */
export const MAX_PAGE_PARTS = 5;

/** 配置ステージ上のパーツ拡大率の範囲 */
export const MIN_PART_SCALE = 0.25;
export const MAX_PART_SCALE = 2.5;

/** パーツ配置の初期値（台紙中央・等倍・無回転） */
export const DEFAULT_PART_TRANSFORM: PagePartTransform = {
  x: 0.5,
  y: 0.5,
  scale: 1,
  rotation: 0,
};
