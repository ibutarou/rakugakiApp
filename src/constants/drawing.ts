import type { BrushColor, BrushSize } from "@/types/drawing";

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
