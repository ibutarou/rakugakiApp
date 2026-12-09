"use client";

import { useSyncExternalStore } from "react";
import {
  REACTION_MAX_STROKES,
  REACTION_MAX_TOTAL_POINTS,
  REACTION_PRESET_IDS,
} from "@/constants/reactions";
import {
  MAX_READ_PAGE_IDS_PER_ROOM,
  type RoomReadRecord,
} from "@/lib/roomReadNavigation";
import { validateAndSanitizeStrokes } from "@/lib/strokeValidation";
import type { Stroke } from "@/types/drawing";
import type { ReactionPresetId, ReactionPresetMap } from "@/types/reaction";

const NICKNAME_STORAGE_KEY = "rakugaki-app:nickname:v1";
const MY_PAGE_IDS_STORAGE_KEY = "rakugaki-app:my-page-ids:v1";
const LAST_POST_ROOM_CODES_STORAGE_KEY =
  "rakugaki-app:last-post-room-codes:v1";
const LEFT_ROOM_CODES_STORAGE_KEY = "rakugaki-app:left-room-codes:v1";
const REACTION_PRESETS_STORAGE_KEY = "rakugaki-app:reaction-presets:v1";
const MY_PAGE_REACTIONS_STORAGE_KEY = "rakugaki-app:my-page-reactions:v1";
const ROOM_READ_STATE_STORAGE_KEY = "rakugaki-app:room-read-state:v1";

const MAX_MY_PAGE_IDS = 200;
const MAX_LAST_POST_ROOM_CODES = 50;
const MAX_LEFT_ROOM_CODES = 200;
const MAX_MY_PAGE_REACTIONS = 200;
const MAX_STORED_READ_ROOMS = 100;

const listeners = new Set<() => void>();

let cachedNicknameRaw: string | null | undefined = undefined;
let cachedNickname = "";

let cachedMyPageIdsRaw: string | null | undefined = undefined;
let cachedMyPageIds: string[] = [];

let cachedLastPostRoomCodesRaw: string | null | undefined = undefined;
let cachedLastPostRoomCodes: string[] = [];

let cachedLeftRoomCodesRaw: string | null | undefined = undefined;
let cachedLeftRoomCodes: string[] = [];

let cachedReactionPresetsRaw: string | null | undefined = undefined;
let cachedReactionPresets: ReactionPresetMap = {};

let cachedMyPageReactionsRaw: string | null | undefined = undefined;
let cachedMyPageReactions: Record<string, string> = {};

let cachedRoomReadStateRaw: string | null | undefined = undefined;
let cachedRoomReadState: Record<string, RoomReadRecord> = {};

const EMPTY_STRING_ARRAY: string[] = [];
const EMPTY_REACTION_PRESETS: ReactionPresetMap = {};
const EMPTY_MY_PAGE_REACTIONS: Record<string, string> = {};
const EMPTY_ROOM_READ_STATE: Record<string, RoomReadRecord> = {};

function notifyClientStorage(): void {
  for (const listener of listeners) {
    listener();
  }
}

function subscribeClientStorage(listener: () => void): () => void {
  listeners.add(listener);

  if (typeof window === "undefined") {
    return () => {
      listeners.delete(listener);
    };
  }

  const handleStorage = (event: StorageEvent) => {
    if (
      event.key === null ||
      event.key === NICKNAME_STORAGE_KEY ||
      event.key === MY_PAGE_IDS_STORAGE_KEY ||
      event.key === LAST_POST_ROOM_CODES_STORAGE_KEY ||
      event.key === LEFT_ROOM_CODES_STORAGE_KEY ||
      event.key === REACTION_PRESETS_STORAGE_KEY ||
      event.key === MY_PAGE_REACTIONS_STORAGE_KEY ||
      event.key === ROOM_READ_STATE_STORAGE_KEY
    ) {
      cachedNicknameRaw = undefined;
      cachedMyPageIdsRaw = undefined;
      cachedLastPostRoomCodesRaw = undefined;
      cachedLeftRoomCodesRaw = undefined;
      cachedReactionPresetsRaw = undefined;
      cachedMyPageReactionsRaw = undefined;
      cachedRoomReadStateRaw = undefined;
      listener();
    }
  };

  window.addEventListener("storage", handleStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", handleStorage);
  };
}

function safeGetItem(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // プライベートブラウズ等で保存できない場合は無視する
  }
}

export function getStoredNickname(): string {
  const raw = safeGetItem(NICKNAME_STORAGE_KEY);
  if (cachedNicknameRaw === raw) return cachedNickname;

  cachedNicknameRaw = raw;
  cachedNickname = raw ? raw.slice(0, 24) : "";
  return cachedNickname;
}

export function setStoredNickname(name: string): void {
  const sanitized = name.slice(0, 24);
  safeSetItem(NICKNAME_STORAGE_KEY, sanitized);
  cachedNicknameRaw = undefined;
  notifyClientStorage();
}

export function getMyPageIds(): string[] {
  const raw = safeGetItem(MY_PAGE_IDS_STORAGE_KEY);
  if (cachedMyPageIdsRaw === raw) return cachedMyPageIds;

  cachedMyPageIdsRaw = raw;
  if (!raw) {
    cachedMyPageIds = EMPTY_STRING_ARRAY;
    return cachedMyPageIds;
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      cachedMyPageIds = parsed.filter(
        (id): id is string => typeof id === "string" && id.length > 0,
      );
      return cachedMyPageIds;
    }
  } catch {
    // 破損時は空配列にフォールバック
  }

  cachedMyPageIds = EMPTY_STRING_ARRAY;
  return cachedMyPageIds;
}

export function rememberMyPageId(pageId: string): void {
  if (!pageId) return;
  const current = getMyPageIds();
  const next = [pageId, ...current.filter((id) => id !== pageId)].slice(
    0,
    MAX_MY_PAGE_IDS,
  );
  safeSetItem(MY_PAGE_IDS_STORAGE_KEY, JSON.stringify(next));
  cachedMyPageIdsRaw = undefined;
  notifyClientStorage();
}

export function forgetMyPageId(pageId: string): void {
  if (!pageId) return;
  const current = getMyPageIds();
  const next = current.filter((id) => id !== pageId);
  if (next.length === current.length) return;
  safeSetItem(MY_PAGE_IDS_STORAGE_KEY, JSON.stringify(next));
  cachedMyPageIdsRaw = undefined;
  notifyClientStorage();
}

function normalizeStoredRoomCode(raw: string): string {
  return raw.trim().replace(/[\s-]+/g, "").toUpperCase();
}

export function getLastPostRoomCodes(): string[] {
  const raw = safeGetItem(LAST_POST_ROOM_CODES_STORAGE_KEY);
  if (cachedLastPostRoomCodesRaw === raw) return cachedLastPostRoomCodes;

  cachedLastPostRoomCodesRaw = raw;
  if (!raw) {
    cachedLastPostRoomCodes = EMPTY_STRING_ARRAY;
    return cachedLastPostRoomCodes;
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const normalized = parsed
        .filter((code): code is string => typeof code === "string")
        .map(normalizeStoredRoomCode)
        .filter((code) => code.length > 0 && code !== "FREE");
      cachedLastPostRoomCodes = Array.from(new Set(normalized)).slice(
        0,
        MAX_LAST_POST_ROOM_CODES,
      );
      return cachedLastPostRoomCodes;
    }
  } catch {
    // 破損時は空配列にフォールバック
  }

  cachedLastPostRoomCodes = EMPTY_STRING_ARRAY;
  return cachedLastPostRoomCodes;
}

export function rememberLastPostRoomCodes(codes: string[]): void {
  const normalized: string[] = [];
  const seen = new Set<string>();
  for (const raw of codes) {
    const code = normalizeStoredRoomCode(raw);
    if (!code || code === "FREE" || seen.has(code)) continue;
    seen.add(code);
    normalized.push(code);
    if (normalized.length >= MAX_LAST_POST_ROOM_CODES) break;
  }
  if (normalized.length === 0) return;

  safeSetItem(LAST_POST_ROOM_CODES_STORAGE_KEY, JSON.stringify(normalized));
  cachedLastPostRoomCodesRaw = undefined;
  notifyClientStorage();
}

export function forgetLastPostRoomCode(rawCode: string): void {
  const code = normalizeStoredRoomCode(rawCode);
  if (!code || code === "FREE") return;

  const current = getLastPostRoomCodes();
  const next = current.filter((item) => item !== code);
  if (next.length === current.length) return;

  safeSetItem(LAST_POST_ROOM_CODES_STORAGE_KEY, JSON.stringify(next));
  cachedLastPostRoomCodesRaw = undefined;
  notifyClientStorage();
}

export function getLeftRoomCodes(): string[] {
  const raw = safeGetItem(LEFT_ROOM_CODES_STORAGE_KEY);
  if (cachedLeftRoomCodesRaw === raw) return cachedLeftRoomCodes;

  cachedLeftRoomCodesRaw = raw;
  if (!raw) {
    cachedLeftRoomCodes = EMPTY_STRING_ARRAY;
    return cachedLeftRoomCodes;
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const normalized = parsed
        .filter((code): code is string => typeof code === "string")
        .map(normalizeStoredRoomCode)
        .filter((code) => code.length > 0 && code !== "FREE");
      cachedLeftRoomCodes = Array.from(new Set(normalized)).slice(
        0,
        MAX_LEFT_ROOM_CODES,
      );
      return cachedLeftRoomCodes;
    }
  } catch {
    // 破損時は空配列にフォールバック
  }

  cachedLeftRoomCodes = EMPTY_STRING_ARRAY;
  return cachedLeftRoomCodes;
}

export function useLeftRoomCodes(): string[] {
  return useSyncExternalStore(
    subscribeClientStorage,
    getLeftRoomCodes,
    () => EMPTY_STRING_ARRAY,
  );
}

export function leaveRoomLocally(rawCode: string): void {
  const code = normalizeStoredRoomCode(rawCode);
  if (!code || code === "FREE") {
    throw new Error("退出対象のルームコードが不正です。");
  }
  if (typeof window === "undefined") {
    throw new Error("ブラウザ環境でのみ退出できます。");
  }

  const previousLeftCodes = getLeftRoomCodes();
  const nextLeftCodes = [
    code,
    ...previousLeftCodes.filter((item) => item !== code),
  ].slice(0, MAX_LEFT_ROOM_CODES);

  const previousLastPostCodes = getLastPostRoomCodes();
  const nextLastPostCodes = previousLastPostCodes.filter(
    (item) => item !== code,
  );
  const shouldUpdateLastPostCodes =
    nextLastPostCodes.length !== previousLastPostCodes.length;

  try {
    window.localStorage.setItem(
      LEFT_ROOM_CODES_STORAGE_KEY,
      JSON.stringify(nextLeftCodes),
    );
  } catch {
    throw new Error(
      "退出状態をこの端末に保存できませんでした。ブラウザのストレージ設定を確認してもう一度お試しください。",
    );
  }

  if (shouldUpdateLastPostCodes) {
    try {
      window.localStorage.setItem(
        LAST_POST_ROOM_CODES_STORAGE_KEY,
        JSON.stringify(nextLastPostCodes),
      );
    } catch {
      try {
        window.localStorage.setItem(
          LEFT_ROOM_CODES_STORAGE_KEY,
          JSON.stringify(previousLeftCodes),
        );
      } catch {
        // ロールバック失敗時はキャッシュをリセットして不整合を最小限に抑える
      }
      cachedLeftRoomCodesRaw = undefined;
      cachedLastPostRoomCodesRaw = undefined;
      throw new Error(
        "退出状態の更新中にエラーが発生しました。時間をおいてもう一度お試しください。",
      );
    }
  }

  cachedLeftRoomCodesRaw = undefined;
  cachedLastPostRoomCodesRaw = undefined;
  notifyClientStorage();
}

export function unleaveRoomLocally(rawCode: string): void {
  const code = normalizeStoredRoomCode(rawCode);
  if (!code || code === "FREE") return;

  const current = getLeftRoomCodes();
  if (!current.includes(code)) return;

  const next = current.filter((item) => item !== code);
  safeSetItem(LEFT_ROOM_CODES_STORAGE_KEY, JSON.stringify(next));
  cachedLeftRoomCodesRaw = undefined;
  notifyClientStorage();
}

export function useStoredNickname(): string {
  return useSyncExternalStore(
    subscribeClientStorage,
    getStoredNickname,
    () => "",
  );
}

export function useMyPageIds(): string[] {
  return useSyncExternalStore(
    subscribeClientStorage,
    getMyPageIds,
    () => EMPTY_STRING_ARRAY,
  );
}

export function useLastPostRoomCodes(): string[] {
  return useSyncExternalStore(
    subscribeClientStorage,
    getLastPostRoomCodes,
    () => EMPTY_STRING_ARRAY,
  );
}

export function getReactionPresets(): ReactionPresetMap {
  const raw = safeGetItem(REACTION_PRESETS_STORAGE_KEY);
  if (cachedReactionPresetsRaw === raw) return cachedReactionPresets;

  cachedReactionPresetsRaw = raw;
  if (!raw) {
    cachedReactionPresets = EMPTY_REACTION_PRESETS;
    return cachedReactionPresets;
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === "object" && parsed !== null) {
      const record = parsed as Record<string, unknown>;
      const next: ReactionPresetMap = {};

      for (const presetId of REACTION_PRESET_IDS) {
        const entry = record[presetId];
        if (typeof entry !== "object" || entry === null) continue;
        const candidate = entry as Record<string, unknown>;
        const checked = validateAndSanitizeStrokes(candidate.strokes, {
          maxStrokes: REACTION_MAX_STROKES,
          maxTotalPoints: REACTION_MAX_TOTAL_POINTS,
        });
        if (!checked.ok) continue;

        next[presetId] = {
          presetId,
          strokes: checked.strokes,
          updatedAt:
            typeof candidate.updatedAt === "string"
              ? candidate.updatedAt
              : new Date().toISOString(),
        };
      }

      cachedReactionPresets = next;
      return cachedReactionPresets;
    }
  } catch {
    // 破損時は空マップにフォールバック
  }

  cachedReactionPresets = EMPTY_REACTION_PRESETS;
  return cachedReactionPresets;
}

export function saveReactionPreset(
  presetId: ReactionPresetId,
  strokes: Stroke[],
): void {
  const checked = validateAndSanitizeStrokes(strokes, {
    maxStrokes: REACTION_MAX_STROKES,
    maxTotalPoints: REACTION_MAX_TOTAL_POINTS,
  });
  if (!checked.ok) return;

  const current = getReactionPresets();
  const next: ReactionPresetMap = {
    ...current,
    [presetId]: {
      presetId,
      strokes: checked.strokes,
      updatedAt: new Date().toISOString(),
    },
  };

  safeSetItem(REACTION_PRESETS_STORAGE_KEY, JSON.stringify(next));
  cachedReactionPresetsRaw = undefined;
  notifyClientStorage();
}

export function useReactionPresets(): ReactionPresetMap {
  return useSyncExternalStore(
    subscribeClientStorage,
    getReactionPresets,
    () => EMPTY_REACTION_PRESETS,
  );
}

type PageReactionIdEntry = [string, string];

function readMyPageReactionEntries(): PageReactionIdEntry[] {
  const raw = safeGetItem(MY_PAGE_REACTIONS_STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is PageReactionIdEntry =>
        Array.isArray(item) &&
        item.length === 2 &&
        typeof item[0] === "string" &&
        item[0].length > 0 &&
        typeof item[1] === "string" &&
        item[1].length > 0,
    );
  } catch {
    return [];
  }
}

export function getMyPageReactionsMap(): Record<string, string> {
  const raw = safeGetItem(MY_PAGE_REACTIONS_STORAGE_KEY);
  if (cachedMyPageReactionsRaw === raw) return cachedMyPageReactions;

  cachedMyPageReactionsRaw = raw;
  const entries = readMyPageReactionEntries();
  if (entries.length === 0) {
    cachedMyPageReactions = EMPTY_MY_PAGE_REACTIONS;
    return cachedMyPageReactions;
  }

  const next: Record<string, string> = {};
  for (const [pid, rid] of entries) {
    next[pid] = rid;
  }
  cachedMyPageReactions = next;
  return cachedMyPageReactions;
}

export function useMyPageReactions(): Record<string, string> {
  return useSyncExternalStore(
    subscribeClientStorage,
    getMyPageReactionsMap,
    () => EMPTY_MY_PAGE_REACTIONS,
  );
}

export function getMyPageReactionId(pageId: string): string | null {
  if (!pageId) return null;
  return getMyPageReactionsMap()[pageId] ?? null;
}

export function rememberMyPageReactionId(
  pageId: string,
  reactionId: string,
): void {
  if (!pageId || !reactionId) return;
  const entries = readMyPageReactionEntries().filter(([pid]) => pid !== pageId);
  const next: PageReactionIdEntry[] = [
    [pageId, reactionId] as PageReactionIdEntry,
    ...entries,
  ].slice(0, MAX_MY_PAGE_REACTIONS);
  safeSetItem(MY_PAGE_REACTIONS_STORAGE_KEY, JSON.stringify(next));
  cachedMyPageReactionsRaw = undefined;
  notifyClientStorage();
}

export function forgetMyPageReactionId(pageId: string): void {
  if (!pageId) return;
  const current = readMyPageReactionEntries();
  const next = current.filter(([pid]) => pid !== pageId);
  if (next.length === current.length) return;
  safeSetItem(MY_PAGE_REACTIONS_STORAGE_KEY, JSON.stringify(next));
  cachedMyPageReactionsRaw = undefined;
  notifyClientStorage();
}

function getRoomReadStateMap(): Record<string, RoomReadRecord> {
  const raw = safeGetItem(ROOM_READ_STATE_STORAGE_KEY);
  if (cachedRoomReadStateRaw === raw) return cachedRoomReadState;

  cachedRoomReadStateRaw = raw;
  if (!raw) {
    cachedRoomReadState = EMPTY_ROOM_READ_STATE;
    return cachedRoomReadState;
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      const record = parsed as Record<string, unknown>;
      const next: Record<string, RoomReadRecord> = {};

      for (const [rawCode, value] of Object.entries(record)) {
        const code = normalizeStoredRoomCode(rawCode);
        if (!code || code === "FREE") continue;
        if (typeof value !== "object" || value === null || Array.isArray(value)) {
          continue;
        }
        const entry = value as Record<string, unknown>;
        const readPageIds = Array.isArray(entry.readPageIds)
          ? Array.from(
              new Set(
                entry.readPageIds.filter(
                  (id): id is string => typeof id === "string" && id.length > 0,
                ),
              ),
            ).slice(0, MAX_READ_PAGE_IDS_PER_ROOM)
          : [];
        const lastReadPageId =
          typeof entry.lastReadPageId === "string" &&
          entry.lastReadPageId.length > 0
            ? entry.lastReadPageId
            : null;
        const lastReadAt =
          typeof entry.lastReadAt === "string" &&
          Number.isFinite(Date.parse(entry.lastReadAt))
            ? entry.lastReadAt
            : null;
        const updatedAt =
          typeof entry.updatedAt === "string" &&
          Number.isFinite(Date.parse(entry.updatedAt))
            ? entry.updatedAt
            : new Date(0).toISOString();

        next[code] = {
          readPageIds,
          lastReadPageId,
          lastReadAt,
          updatedAt,
        };
      }

      cachedRoomReadState = next;
      return cachedRoomReadState;
    }
  } catch {
    // 破損時は空マップにフォールバック
  }

  cachedRoomReadState = EMPTY_ROOM_READ_STATE;
  return cachedRoomReadState;
}

export function getRoomReadRecord(rawCode: string): RoomReadRecord | null {
  const code = normalizeStoredRoomCode(rawCode);
  if (!code || code === "FREE") return null;
  return getRoomReadStateMap()[code] ?? null;
}

export function useRoomReadStateMap(): Record<string, RoomReadRecord> {
  return useSyncExternalStore(
    subscribeClientStorage,
    getRoomReadStateMap,
    () => EMPTY_ROOM_READ_STATE,
  );
}

function pruneRoomReadStateMap(
  map: Record<string, RoomReadRecord>,
): Record<string, RoomReadRecord> {
  const entries = Object.entries(map);
  if (entries.length <= MAX_STORED_READ_ROOMS) return map;

  entries.sort((a, b) => Date.parse(b[1].updatedAt) - Date.parse(a[1].updatedAt));
  return Object.fromEntries(entries.slice(0, MAX_STORED_READ_ROOMS));
}

export function markRoomPageAsRead(
  rawCode: string,
  pageId: string,
  pageCreatedAt?: string,
): void {
  const code = normalizeStoredRoomCode(rawCode);
  if (!code || code === "FREE" || !pageId) return;

  const currentMap = getRoomReadStateMap();
  const prev = currentMap[code];

  const prevLastReadMs = prev?.lastReadAt
    ? Date.parse(prev.lastReadAt)
    : Number.NaN;
  const pageCreatedMs = pageCreatedAt ? Date.parse(pageCreatedAt) : Number.NaN;
  const shouldAdvanceLastReadAt =
    Number.isFinite(pageCreatedMs) &&
    (!Number.isFinite(prevLastReadMs) || pageCreatedMs > prevLastReadMs);

  const alreadyRecorded = prev ? prev.readPageIds.includes(pageId) : false;
  if (alreadyRecorded && !shouldAdvanceLastReadAt) {
    return;
  }

  const nextReadPageIds = [
    pageId,
    ...(prev?.readPageIds.filter((id) => id !== pageId) ?? []),
  ].slice(0, MAX_READ_PAGE_IDS_PER_ROOM);

  const nextRecord: RoomReadRecord = {
    readPageIds: nextReadPageIds,
    lastReadPageId: pageId,
    lastReadAt: shouldAdvanceLastReadAt
      ? (pageCreatedAt ?? prev?.lastReadAt ?? null)
      : (prev?.lastReadAt ?? null),
    updatedAt: new Date().toISOString(),
  };

  const nextMap = pruneRoomReadStateMap({
    ...currentMap,
    [code]: nextRecord,
  });

  safeSetItem(ROOM_READ_STATE_STORAGE_KEY, JSON.stringify(nextMap));
  cachedRoomReadStateRaw = undefined;
  notifyClientStorage();
}

export function forgetRoomReadPageId(rawCode: string, pageId: string): void {
  const code = normalizeStoredRoomCode(rawCode);
  if (!code || code === "FREE" || !pageId) return;

  const currentMap = getRoomReadStateMap();
  const prev = currentMap[code];
  if (!prev) return;

  const nextReadPageIds = prev.readPageIds.filter((id) => id !== pageId);
  const needsUpdate =
    nextReadPageIds.length !== prev.readPageIds.length ||
    prev.lastReadPageId === pageId;
  if (!needsUpdate) return;

  const nextRecord: RoomReadRecord = {
    readPageIds: nextReadPageIds,
    lastReadPageId:
      prev.lastReadPageId === pageId
        ? (nextReadPageIds[0] ?? null)
        : prev.lastReadPageId,
    lastReadAt: prev.lastReadAt,
    updatedAt: new Date().toISOString(),
  };

  const nextMap = {
    ...currentMap,
    [code]: nextRecord,
  };

  safeSetItem(ROOM_READ_STATE_STORAGE_KEY, JSON.stringify(nextMap));
  cachedRoomReadStateRaw = undefined;
  notifyClientStorage();
}

const VIEWED_PAGE_IDS_STORAGE_KEY = "rakugaki-app:viewed-page-ids:v1";
const MAX_VIEWED_PAGE_IDS = 500;

const viewedPageIdsMemory = new Set<string>();
let viewedPageIdsHydrated = false;

function loadViewedPageIds(): Set<string> {
  if (viewedPageIdsHydrated || typeof window === "undefined") {
    return viewedPageIdsMemory;
  }

  viewedPageIdsHydrated = true;
  try {
    const raw = window.sessionStorage.getItem(VIEWED_PAGE_IDS_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const id of parsed) {
          if (typeof id === "string" && id.length > 0) {
            viewedPageIdsMemory.add(id);
          }
        }
      }
    }
  } catch {
    // sessionStorage が利用できない環境ではメモリ上の記録のみを使う
  }

  return viewedPageIdsMemory;
}

export function hasViewedPage(pageId: string): boolean {
  if (!pageId) return false;
  return loadViewedPageIds().has(pageId);
}

export function markPageAsViewed(pageId: string): void {
  if (!pageId) return;
  const set = loadViewedPageIds();
  if (set.has(pageId)) return;

  set.add(pageId);
  while (set.size > MAX_VIEWED_PAGE_IDS) {
    const oldest = set.values().next().value;
    if (oldest === undefined) break;
    set.delete(oldest);
  }

  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      VIEWED_PAGE_IDS_STORAGE_KEY,
      JSON.stringify(Array.from(set)),
    );
  } catch {
    // sessionStorage が利用できない環境では無視する
  }
}
