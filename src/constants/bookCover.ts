export const COVER_MAX_STROKES = 300;
export const COVER_MAX_TOTAL_POINTS = 25000;

export const BOOK_COVER_STYLES = ["plain", "frame", "band", "linen"] as const;

export type BookCoverStyle = (typeof BOOK_COVER_STYLES)[number];

export function isBookCoverStyle(value: unknown): value is BookCoverStyle {
  return (
    typeof value === "string" &&
    (BOOK_COVER_STYLES as readonly string[]).includes(value)
  );
}

export const BOOK_COVER_HEX_PATTERN = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export function isValidCoverHexColor(value: string): boolean {
  return BOOK_COVER_HEX_PATTERN.test(value.trim());
}

export interface BookCoverColorPreset {
  id: string;
  label: string;
  /** DB保存値 */
  hex: string;
  /** スウォッチ表示用カラー */
  swatchHex: string;
}

export const BOOK_COVER_COLOR_PRESETS: readonly BookCoverColorPreset[] = [
  { id: "paper", label: "紙のしろ", hex: "#FFFDF8", swatchHex: "#FFFDF8" },
  { id: "cream", label: "生成り", hex: "#F5EAD8", swatchHex: "#F5EAD8" },
  { id: "terracotta", label: "テラコッタ", hex: "#D88263", swatchHex: "#D88263" },
  { id: "sage", label: "セージ", hex: "#76977A", swatchHex: "#76977A" },
  { id: "slate", label: "スレート", hex: "#6A8AA6", swatchHex: "#6A8AA6" },
  { id: "ochre", label: "からし", hex: "#C89B54", swatchHex: "#C89B54" },
  { id: "mauve", label: "モーヴ", hex: "#9A7D9D", swatchHex: "#9A7D9D" },
  { id: "cocoa", label: "ココア", hex: "#8E715B", swatchHex: "#8E715B" },
  { id: "sumi", label: "すみ", hex: "#433B34", swatchHex: "#433B34" },
] as const;

export const BOOK_COVER_RANDOM_COLORS: readonly string[] = [
  "#F5EAD8",
  "#D88263",
  "#76977A",
  "#6A8AA6",
  "#C89B54",
  "#9A7D9D",
  "#8E715B",
  "#433B34",
] as const;

/**
 * 白以外のプリセットカラーからランダムに1色を返す（新規ルーム作成の初期値用）。
 */
export function pickRandomBookCoverColor(): string {
  const index = Math.floor(Math.random() * BOOK_COVER_RANDOM_COLORS.length);
  return BOOK_COVER_RANDOM_COLORS[index];
}

/**
 * ルームコード等から決定的に白以外の表紙カラーを選ぶ（色未設定の既存ルーム表示用）。
 */
export function pickDeterministicBookCoverColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return BOOK_COVER_RANDOM_COLORS[hash % BOOK_COVER_RANDOM_COLORS.length];
}

/**
 * 表紙カラーを解決する。明示指定がなければルームコード由来の色（白以外）にフォールバックする。
 */
export function resolveRoomCoverColor(
  coverColor: string | null | undefined,
  roomCode: string,
): string {
  if (typeof coverColor === "string" && isValidCoverHexColor(coverColor)) {
    return coverColor.trim().toUpperCase();
  }
  return pickDeterministicBookCoverColor(roomCode);
}

export interface BookCoverStyleOption {
  id: BookCoverStyle;
  label: string;
  description: string;
}

export const BOOK_COVER_STYLE_OPTIONS: readonly BookCoverStyleOption[] = [
  { id: "plain", label: "シンプル", description: "紙の質感と控えめな区切り線" },
  { id: "frame", label: "額縁", description: "表紙の内側に繊細な細枠ライン" },
  { id: "band", label: "帯ラベル", description: "本の帯のような落ち着いたタイトル帯" },
  { id: "linen", label: "クロス", description: "布クロス風の細かな織り目" },
] as const;
