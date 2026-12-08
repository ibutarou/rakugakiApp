"use client";

import { useSyncExternalStore } from "react";
import {
  REACTION_MAX_STROKES,
  REACTION_MAX_TOTAL_POINTS,
  REACTION_PRESET_IDS,
} from "@/constants/reactions";
import { validateAndSanitizeStrokes } from "@/lib/strokeValidation";
import type { Stroke } from "@/types/drawing";
import type { ReactionPresetId, ReactionPresetMap } from "@/types/reaction";

const NICKNAME_STORAGE_KEY = "rakugaki-app:nickname:v1";
const MY_PAGE_IDS_STORAGE_KEY = "rakugaki-app:my-page-ids:v1";
const RECENT_ROOMS_STORAGE_KEY = "rakugaki-app:recent-rooms:v1";
const REACTION_PRESETS_STORAGE_KEY = "rakugaki-app:reaction-presets:v1";
const MY_PAGE_REACTIONS_STORAGE_KEY = "rakugaki-app:my-page-reactions:v1";

const MAX_MY_PAGE_IDS = 200;
const MAX_RECENT_ROOMS = 12;
const MAX_MY_PAGE_REACTIONS = 200;

export interface RecentRoomEntry {
  code: string;
  name: string;
  visitedAt: string;
}

const listeners = new Set<() => void>();

let cachedNicknameRaw: string | null | undefined = undefined;
let cachedNickname = "";

let cachedMyPageIdsRaw: string | null | undefined = undefined;
let cachedMyPageIds: string[] = [];

let cachedRecentRoomsRaw: string | null | undefined = undefined;
let cachedRecentRooms: RecentRoomEntry[] = [];

let cachedReactionPresetsRaw: string | null | undefined = undefined;
let cachedReactionPresets: ReactionPresetMap = {};

const EMPTY_STRING_ARRAY: string[] = [];
const EMPTY_RECENT_ROOMS: RecentRoomEntry[] = [];
const EMPTY_REACTION_PRESETS: ReactionPresetMap = {};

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
      event.key === RECENT_ROOMS_STORAGE_KEY ||
      event.key === REACTION_PRESETS_STORAGE_KEY
    ) {
      cachedNicknameRaw = undefined;
      cachedMyPageIdsRaw = undefined;
      cachedRecentRoomsRaw = undefined;
      cachedReactionPresetsRaw = undefined;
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

export function getRecentRooms(): RecentRoomEntry[] {
  const raw = safeGetItem(RECENT_ROOMS_STORAGE_KEY);
  if (cachedRecentRoomsRaw === raw) return cachedRecentRooms;

  cachedRecentRoomsRaw = raw;
  if (!raw) {
    cachedRecentRooms = EMPTY_RECENT_ROOMS;
    return cachedRecentRooms;
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      cachedRecentRooms = parsed.filter(
        (item): item is RecentRoomEntry =>
          typeof item === "object" &&
          item !== null &&
          typeof (item as RecentRoomEntry).code === "string" &&
          typeof (item as RecentRoomEntry).name === "string" &&
          typeof (item as RecentRoomEntry).visitedAt === "string",
      );
      return cachedRecentRooms;
    }
  } catch {
    // 破損時は空配列にフォールバック
  }

  cachedRecentRooms = EMPTY_RECENT_ROOMS;
  return cachedRecentRooms;
}

export function rememberRecentRoom(entry: { code: string; name: string }): void {
  const code = entry.code.trim().toUpperCase();
  const name = entry.name.trim();
  if (!code || !name) return;

  const current = getRecentRooms();
  const next: RecentRoomEntry[] = [
    { code, name, visitedAt: new Date().toISOString() },
    ...current.filter((item) => item.code !== code),
  ].slice(0, MAX_RECENT_ROOMS);

  safeSetItem(RECENT_ROOMS_STORAGE_KEY, JSON.stringify(next));
  cachedRecentRoomsRaw = undefined;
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

export function useRecentRooms(): RecentRoomEntry[] {
  return useSyncExternalStore(
    subscribeClientStorage,
    getRecentRooms,
    () => EMPTY_RECENT_ROOMS,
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

export function getMyPageReactionId(pageId: string): string | null {
  if (!pageId) return null;
  const entries = readMyPageReactionEntries();
  const found = entries.find(([pid]) => pid === pageId);
  return found ? found[1] : null;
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
