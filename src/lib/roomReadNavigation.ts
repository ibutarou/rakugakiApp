export const MAX_READ_PAGE_IDS_PER_ROOM = 200;

export interface RoomReadRecord {
  readPageIds: string[];
  lastReadPageId: string | null;
  lastReadAt: string | null;
  updatedAt: string;
}

export interface ResolveInitialPageOptions {
  initialPageId?: string;
  maxStoredReadIds?: number;
}

/**
 * ルーム閲覧開始時の初期ページインデックス（pages配列内の0始まり位置）を決定する。
 * 1. initialPageId が明示指定され存在すればそれを優先
 * 2. 未訪問（既読レコードなし）なら先頭の最古ページ（0）
 * 3. 訪問済みなら時系列順で最初の未読ページ
 * 4. すべて既読なら最新ページ（pages.length - 1）
 * 5. ページが0件なら null（呼び出し側で白紙ページへフォールバック）
 */
export function resolveInitialPageIndex(
  pages: ReadonlyArray<{ id: string; createdAt: string }>,
  readRecord: RoomReadRecord | null | undefined,
  options?: ResolveInitialPageOptions,
): number | null {
  if (pages.length === 0) return null;

  if (options?.initialPageId) {
    const targetIndex = pages.findIndex((p) => p.id === options.initialPageId);
    if (targetIndex >= 0) {
      return targetIndex;
    }
  }

  if (!readRecord) {
    return 0;
  }

  const readIdSet = new Set(readRecord.readPageIds);
  const lastReadMs = readRecord.lastReadAt
    ? Date.parse(readRecord.lastReadAt)
    : Number.NaN;
  const hasAnyMatchingId = pages.some((p) => readIdSet.has(p.id));
  const maxIds = options?.maxStoredReadIds ?? MAX_READ_PAGE_IDS_PER_ROOM;
  const useTimestampFallback =
    Number.isFinite(lastReadMs) &&
    (!hasAnyMatchingId || readRecord.readPageIds.length >= maxIds);

  for (let i = 0; i < pages.length; i += 1) {
    const page = pages[i];
    if (readIdSet.has(page.id)) {
      continue;
    }
    if (useTimestampFallback) {
      const createdMs = Date.parse(page.createdAt);
      if (Number.isFinite(createdMs) && createdMs <= lastReadMs) {
        continue;
      }
    }
    return i;
  }

  return pages.length - 1;
}

/**
 * 本棚表示用に、ルームへ未読ページがあるかどうかを軽量に判定する。
 * ページが0件なら false、既読履歴が未保存なら true、保存済みなら最新投稿時刻と lastReadAt を比較する。
 */
export function hasUnreadRoomPages(
  room: { activePageCount: number; latestPageAt?: string | null },
  readRecord: RoomReadRecord | null | undefined,
): boolean {
  if (room.activePageCount <= 0) return false;
  if (!readRecord) return true;

  if (room.latestPageAt) {
    const latestMs = Date.parse(room.latestPageAt);
    const lastReadMs = readRecord.lastReadAt
      ? Date.parse(readRecord.lastReadAt)
      : Number.NaN;
    if (Number.isFinite(latestMs)) {
      return !Number.isFinite(lastReadMs) || latestMs > lastReadMs;
    }
  }

  return readRecord.readPageIds.length < room.activePageCount;
}
