import type { MoodTag, PromptOption } from "@/types/drawing";

/** いまの気分・状況を表すプリセットタグ */
export const MOOD_TAGS: MoodTag[] = [
  {
    id: "relax",
    label: "まったり",
    emoji: "🍵",
    badgeClass: "border-[#C9DBC4] bg-[#E9F0E6] text-[#4E6E52]",
  },
  {
    id: "sleepy",
    label: "ねむい",
    emoji: "😴",
    badgeClass: "border-[#D4CBE2] bg-[#EFEAF5] text-[#66557B]",
  },
  {
    id: "bored",
    label: "ひま",
    emoji: "☁️",
    badgeClass: "border-[#C4D6E5] bg-[#E6EEF4] text-[#4C6D8A]",
  },
  {
    id: "focus",
    label: "しゅうちゅう",
    emoji: "✏️",
    badgeClass: "border-[#E3D3B8] bg-[#F7EFE1] text-[#806238]",
  },
  {
    id: "great",
    label: "さいこう",
    emoji: "✨",
    badgeClass: "border-[#F0D3AE] bg-[#FDF1DF] text-[#9A6328]",
  },
  {
    id: "hungry",
    label: "おなかすいた",
    emoji: "🍙",
    badgeClass: "border-[#F0C8B8] bg-[#FAE8E0] text-[#B85B3C]",
  },
];

/** そのまま描き始められるひとことお題 */
export const PROMPT_OPTIONS: PromptOption[] = [
  { id: "free", text: "いまの気分をそのまま描く" },
  { id: "place", text: "いま目の前にあるもの" },
  { id: "food", text: "いま食べたいもの" },
  { id: "weather", text: "今の気持ちをお天気で" },
  { id: "animal", text: "今の自分を動物にたとえると" },
  { id: "doodle", text: "友達へのひとこと落書き" },
];

export const DEFAULT_MOOD_ID = MOOD_TAGS[0].id;
export const DEFAULT_PROMPT_ID = PROMPT_OPTIONS[0].id;

export function getMoodById(id: string): MoodTag {
  return MOOD_TAGS.find((mood) => mood.id === id) ?? MOOD_TAGS[0];
}

export function getPromptById(id: string): PromptOption {
  return PROMPT_OPTIONS.find((prompt) => prompt.id === id) ?? PROMPT_OPTIONS[0];
}
