"use client";

import { useSyncExternalStore } from "react";

const NICKNAME_STORAGE_KEY = "rakugaki-app:nickname:v1";
const MY_PAGE_IDS_STORAGE_KEY = "rakugaki-app:my-page-ids:v1";
const RECENT_ROOMS_STORAGE_KEY = "rakugaki-app:recent-rooms:v1";

const MAX_MY_PAGE_IDS = 200;
const MAX_RECENT_ROOMS = 12;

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

const EMPTY_STRING_ARRAY: string[] = [];
const EMPTY_RECENT_ROOMS: RecentRoomEntry[] = [];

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
      event.key === RECENT_ROOMS_STORAGE_KEY
    ) {
      cachedNicknameRaw = undefined;
      cachedMyPageIdsRaw = undefined;
      cachedRecentRoomsRaw = undefined;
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
