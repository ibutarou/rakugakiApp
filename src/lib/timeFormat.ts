const PEER_ACCENT_CLASSES = [
  "border-[#C4D6E5] bg-[#E6EEF4] text-[#3F5F7B]",
  "border-[#C9DBC4] bg-[#E9F0E6] text-[#4E6E52]",
  "border-[#E5D3B8] bg-[#F7EFE1] text-[#806238]",
  "border-[#D9CCE0] bg-[#EFE9F3] text-[#6B5470]",
] as const;

const SELF_ACCENT_CLASS = "border-[#F0C8B8] bg-[#FAE8E0] text-[#B85B3C]";

/**
 * 投稿時刻からの経過時間をやさしい日本語表記へ変換する。
 */
export function formatPostedAgo(
  iso: string,
  nowMs: number = Date.now(),
): string {
  const createdMs = Date.parse(iso);
  if (!Number.isFinite(createdMs)) return "";

  const diffSec = Math.max(0, Math.floor((nowMs - createdMs) / 1000));
  if (diffSec < 60) return "たった今";

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}分前`;

  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}時間前`;

  const diffDay = Math.floor(diffHour / 24);
  return `${diffDay}日前`;
}

function padTwo(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * ページの作成日時を読みやすい日時表記（例: 12/8 21:45、年跨ぎ時は 2026/12/8 21:45）へ変換する。
 */
export function formatPageDateTime(
  iso: string,
  nowMs: number = Date.now(),
): string {
  const createdMs = Date.parse(iso);
  if (!Number.isFinite(createdMs)) return "";

  const date = new Date(createdMs);
  const nowDate = new Date(nowMs);
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = padTwo(date.getHours());
  const minutes = padTwo(date.getMinutes());

  if (date.getFullYear() === nowDate.getFullYear()) {
    return `${month}/${day} ${hours}:${minutes}`;
  }
  return `${date.getFullYear()}/${month}/${day} ${hours}:${minutes}`;
}

/**
 * カードや一覧向けの短い日付表記（例: 12/8、年跨ぎ時は 2026/12/8）を返す。
 */
export function formatShortDate(
  iso: string,
  nowMs: number = Date.now(),
): string {
  const targetMs = Date.parse(iso);
  if (!Number.isFinite(targetMs)) return "";

  const date = new Date(targetMs);
  const nowDate = new Date(nowMs);
  const month = date.getMonth() + 1;
  const day = date.getDate();

  if (date.getFullYear() === nowDate.getFullYear()) {
    return `${month}/${day}`;
  }
  return `${date.getFullYear()}/${month}/${day}`;
}

/**
 * 有効期限までの残り時間を表示用ラベルへ変換する。
 */
export function formatRemainingTime(
  expiresAtIso: string,
  nowMs: number = Date.now(),
): string {
  const expiresMs = Date.parse(expiresAtIso);
  if (!Number.isFinite(expiresMs)) return "";

  const diffMs = expiresMs - nowMs;
  if (diffMs <= 60_000) return "まもなく消えます";

  const diffMin = Math.ceil(diffMs / 60_000);
  if (diffMin < 60) return `あと${diffMin}分`;

  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `あと${diffHour}時間`;

  const diffDay = Math.floor(diffHour / 24);
  const remHour = diffHour % 24;
  return remHour > 0 ? `あと${diffDay}日${remHour}時間` : `あと${diffDay}日`;
}

/**
 * 作者名に応じたパステル調のアクセントクラスを返す。
 */
export function getAuthorAccentClass(
  authorName: string,
  isSelf: boolean,
): string {
  if (isSelf) return SELF_ACCENT_CLASS;

  let hash = 0;
  for (let i = 0; i < authorName.length; i += 1) {
    hash = (hash * 31 + authorName.charCodeAt(i)) >>> 0;
  }
  return PEER_ACCENT_CLASSES[hash % PEER_ACCENT_CLASSES.length];
}
