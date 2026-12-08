import type { PromptOption } from "@/types/drawing";

/** ランダム抽選用のお題リスト */
export const RANDOM_PROMPTS: PromptOption[] = [
  { id: "neko", text: "ねむそうなネコ" },
  { id: "onigiri", text: "できたてのおにぎり" },
  { id: "kasa", text: "雨の日のカラフルな傘" },
  { id: "coffee", text: "湯気の立つコーヒーカップ" },
  { id: "ghost", text: "ちょっとドジなおばけ" },
  { id: "rocket", text: "宇宙へ向かうミニロケット" },
  { id: "penguin", text: "マフラーを巻いたペンギン" },
  { id: "cake", text: "いちごのショートケーキ" },
  { id: "cloud", text: "ひつじみたいな入道雲" },
  { id: "bicycle", text: "お気に入りの自転車" },
];

export const DEFAULT_PROMPT: PromptOption = RANDOM_PROMPTS[0];

/** 現在のお題と重複しないようランダムに1つ選出する */
export function pickRandomPrompt(excludeId?: string): PromptOption {
  const candidates = excludeId
    ? RANDOM_PROMPTS.filter((prompt) => prompt.id !== excludeId)
    : RANDOM_PROMPTS;
  const pool = candidates.length > 0 ? candidates : RANDOM_PROMPTS;
  return pool[Math.floor(Math.random() * pool.length)];
}
