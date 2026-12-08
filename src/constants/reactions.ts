import type {
  ReactionKind,
  ReactionPresetId,
  ReactionPresetMeta,
} from "@/types/reaction";

export const REACTION_PRESET_IDS: readonly ReactionPresetId[] = [
  "like",
  "heart",
  "laugh",
  "cry",
  "question",
  "clap",
];

/** 6種類の感情リアクションプリセット定義 */
export const REACTION_PRESETS: readonly ReactionPresetMeta[] = [
  {
    id: "like",
    label: "いいね",
    symbol: "👍",
    hint: "親指やマークなどを手書きしてみよう",
    defaultColor: "#6A8EAE",
    chipClass: "bg-[#E6EEF4] text-[#4C6D8A]",
  },
  {
    id: "heart",
    label: "ハート",
    symbol: "♥",
    hint: "ハートの形を自由に描いてみよう",
    defaultColor: "#D97757",
    chipClass: "bg-[#FAE8E0] text-[#B85B3C]",
  },
  {
    id: "laugh",
    label: "笑",
    symbol: "😆",
    hint: "笑顔やマークを描いてみよう",
    defaultColor: "#D9A441",
    chipClass: "bg-[#FDF1DF] text-[#9A6328]",
  },
  {
    id: "cry",
    label: "泣",
    symbol: "😢",
    hint: "涙やしずく、泣き顔を描いてみよう",
    defaultColor: "#6A8EAE",
    chipClass: "bg-[#E8EFF6] text-[#476885]",
  },
  {
    id: "question",
    label: "？",
    symbol: "？",
    hint: "「？」を弧と点の2画で描いてみよう",
    defaultColor: "#9B7E9E",
    chipClass: "bg-[#EFEAF5] text-[#66557B]",
  },
  {
    id: "clap",
    label: "拍手",
    symbol: "👏",
    hint: "拍手やパチパチ線を複数画で描いてみよう",
    defaultColor: "#6B8E6E",
    chipClass: "bg-[#E9F0E6] text-[#4E6E52]",
  },
];

/** その場で描く自由描きリアクションの定義 */
export const FREE_REACTION_META = {
  id: "free" as const,
  label: "自由描き",
  shortLabel: "自由",
  hint: "いまの気持ちをサッと描いて送ろう",
  defaultColor: "#3D352E",
  chipClass: "bg-[#EFE7DA] text-[#5E5348]",
};

export interface ReactionBrushSize {
  id: "thin" | "medium" | "thick";
  label: string;
  sizeRatio: number;
}

/** ミニキャンバスでの視認性に合わせた線幅プリセット */
export const REACTION_BRUSH_SIZES: readonly ReactionBrushSize[] = [
  { id: "thin", label: "ほそい", sizeRatio: 0.032 },
  { id: "medium", label: "ふつう", sizeRatio: 0.052 },
  { id: "thick", label: "ふとい", sizeRatio: 0.078 },
];

export const REACTION_DEFAULT_SIZE_RATIO = 0.052;
export const REACTION_MAX_STROKES = 60;
export const REACTION_MAX_TOTAL_POINTS = 6000;

export function isReactionPresetId(value: unknown): value is ReactionPresetId {
  return (
    typeof value === "string" &&
    (REACTION_PRESET_IDS as readonly string[]).includes(value)
  );
}

export function isReactionKind(value: unknown): value is ReactionKind {
  return value === "free" || isReactionPresetId(value);
}

export function getReactionPresetMeta(
  id: ReactionPresetId,
): ReactionPresetMeta {
  return REACTION_PRESETS.find((item) => item.id === id) ?? REACTION_PRESETS[0];
}

export function getReactionKindLabel(kind: ReactionKind): string {
  if (kind === "free") return FREE_REACTION_META.label;
  return getReactionPresetMeta(kind).label;
}

export function getReactionKindChipClass(kind: ReactionKind): string {
  if (kind === "free") return FREE_REACTION_META.chipClass;
  return getReactionPresetMeta(kind).chipClass;
}
