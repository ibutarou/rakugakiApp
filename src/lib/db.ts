import crypto from "node:crypto";
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { NextResponse } from "next/server";
import {
  DEFAULT_PART_TRANSFORM,
  MAX_PAGE_PARTS,
  MAX_PART_SCALE,
  MIN_PART_SCALE,
} from "@/constants/drawing";
import { isReactionKind } from "@/constants/reactions";
import { flattenPagePartStrokes, normalizeRotation } from "@/lib/pageParts";
import type {
  PageDrawingPart,
  PagePartTransform,
  Stroke,
} from "@/types/drawing";
import type { PageReactionRecord } from "@/types/reaction";
import type {
  ApiErrorCode,
  ApiErrorPayload,
  DrawingPageRecord,
  RoomSummary,
} from "@/types/room";

const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ROOM_CODE_LENGTH = 6;

export class DatabaseNotConfiguredError extends Error {
  readonly code = "DB_NOT_CONFIGURED" as const;

  constructor() {
    super(
      "データベース（Neon）が未設定のため、共有ルーム機能を利用できません。",
    );
    this.name = "DatabaseNotConfiguredError";
  }
}

let cachedUrl: string | null = null;
let cachedSql: NeonQueryFunction<false, false> | null = null;
let schemaReadyPromise: Promise<void> | null = null;

/**
 * DATABASE_URL が設定されているかどうかを判定する。
 */
export function isDatabaseConfigured(): boolean {
  const url = process.env.DATABASE_URL?.trim();
  return Boolean(url && url.length > 0);
}

/**
 * Neon HTTP クライアントを遅延生成して返す。
 * 未設定時は DatabaseNotConfiguredError を投げる。
 */
export function getSql(): NeonQueryFunction<false, false> {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new DatabaseNotConfiguredError();
  }

  if (cachedSql && cachedUrl === url) {
    return cachedSql;
  }

  cachedUrl = url;
  cachedSql = neon(url);
  schemaReadyPromise = null;
  return cachedSql;
}

/**
 * 必要なテーブルとインデックスを初回アクセス時に安全に初期化する。
 * 失敗時は次回リクエストで再試行できるようキャッシュを破棄する。
 */
export async function ensureSchema(): Promise<void> {
  const sql = getSql();

  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS rooms (
          id TEXT PRIMARY KEY,
          code VARCHAR(12) NOT NULL UNIQUE,
          name VARCHAR(40) NOT NULL,
          description VARCHAR(100) NOT NULL DEFAULT '',
          ttl_hours INTEGER NOT NULL DEFAULT 24 CHECK (ttl_hours BETWEEN 1 AND 168),
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS drawing_pages (
          id TEXT PRIMARY KEY,
          room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
          author_name VARCHAR(24) NOT NULL,
          prompt_text VARCHAR(100) NOT NULL,
          strokes JSONB NOT NULL,
          stroke_count INTEGER NOT NULL DEFAULT 0,
          duration_sec INTEGER NOT NULL DEFAULT 20,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          expires_at TIMESTAMPTZ NOT NULL
        )
      `;

      await sql`
        CREATE INDEX IF NOT EXISTS idx_rooms_created_at
          ON rooms (created_at DESC)
      `;

      await sql`
        CREATE INDEX IF NOT EXISTS idx_drawing_pages_room_active
          ON drawing_pages (room_id, expires_at DESC, created_at ASC)
      `;

      await sql`
        CREATE INDEX IF NOT EXISTS idx_drawing_pages_expires_at
          ON drawing_pages (expires_at)
      `;

      await sql`
        CREATE INDEX IF NOT EXISTS idx_drawing_pages_room_created_id
          ON drawing_pages (room_id, created_at DESC, id DESC)
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS page_reactions (
          id TEXT PRIMARY KEY,
          page_id TEXT NOT NULL REFERENCES drawing_pages(id) ON DELETE CASCADE,
          kind VARCHAR(16) NOT NULL CHECK (kind IN ('like', 'heart', 'laugh', 'cry', 'question', 'clap', 'free')),
          author_name VARCHAR(24) NOT NULL,
          strokes JSONB NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;

      await sql`
        CREATE INDEX IF NOT EXISTS idx_page_reactions_page_created
          ON page_reactions (page_id, created_at ASC)
      `;
    })().catch((error) => {
      schemaReadyPromise = null;
      throw error;
    });
  }

  return schemaReadyPromise;
}

/**
 * ルームコードの空白・ハイフンを除去し、大文字へ正規化する。
 */
export function normalizeRoomCode(raw: string): string {
  return raw.trim().replace(/[\s-]+/g, "").toUpperCase();
}

/**
 * 共有ルームコードの形式（4〜12桁英数字、予約語 FREE 除外）を検証する。
 */
export function isValidRoomCodeFormat(code: string): boolean {
  return /^[A-Z0-9]{4,12}$/.test(code) && code !== "FREE";
}

/**
 * 視認性の高い6桁英数字のルームコードを生成する。
 */
export function generateRoomCode(): string {
  let code = "";
  while (code.length !== ROOM_CODE_LENGTH || code === "FREE") {
    let next = "";
    for (let i = 0; i < ROOM_CODE_LENGTH; i += 1) {
      next += ROOM_CODE_ALPHABET[crypto.randomInt(ROOM_CODE_ALPHABET.length)];
    }
    code = next;
  }
  return code;
}

/**
 * JSONB から取得した strokes カラムを配列として安全に取り出す（リアクション等用）。
 */
export function parseStrokesColumn(raw: unknown): Stroke[] {
  if (Array.isArray(raw)) {
    return raw as Stroke[];
  }
  if (typeof raw === "string") {
    try {
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as Stroke[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function sanitizeStoredTransform(raw: unknown): PagePartTransform {
  if (typeof raw !== "object" || raw === null) {
    return { ...DEFAULT_PART_TRANSFORM };
  }
  const obj = raw as Record<string, unknown>;
  const x =
    typeof obj.x === "number" && Number.isFinite(obj.x)
      ? Math.min(3.5, Math.max(-2.5, obj.x))
      : DEFAULT_PART_TRANSFORM.x;
  const y =
    typeof obj.y === "number" && Number.isFinite(obj.y)
      ? Math.min(3.5, Math.max(-2.5, obj.y))
      : DEFAULT_PART_TRANSFORM.y;
  const scale =
    typeof obj.scale === "number" && Number.isFinite(obj.scale)
      ? Math.min(MAX_PART_SCALE, Math.max(MIN_PART_SCALE, obj.scale))
      : DEFAULT_PART_TRANSFORM.scale;
  const rotation =
    typeof obj.rotation === "number" && Number.isFinite(obj.rotation)
      ? normalizeRotation(obj.rotation)
      : DEFAULT_PART_TRANSFORM.rotation;

  return { x, y, scale, rotation };
}

/**
 * drawing_pages.strokes（JSONB）を旧形式（Stroke[]）と新形式（{ version: 2, parts }）の
 * 両方から安全に読み出し、parts と互換用の統合 strokes を返す。
 */
export function parsePageDrawingData(raw: unknown): {
  parts: PageDrawingPart[];
  strokes: Stroke[];
} {
  let parsed: unknown = raw;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return { parts: [], strokes: [] };
    }
  }

  if (Array.isArray(parsed)) {
    const strokes = parsed as Stroke[];
    const parts: PageDrawingPart[] =
      strokes.length > 0
        ? [
            {
              id: "legacy-part-1",
              strokes,
              transform: { ...DEFAULT_PART_TRANSFORM },
            },
          ]
        : [];
    return { parts, strokes };
  }

  if (typeof parsed === "object" && parsed !== null) {
    const record = parsed as Record<string, unknown>;
    if (record.version === 2 && Array.isArray(record.parts)) {
      const parts: PageDrawingPart[] = [];
      for (let i = 0; i < record.parts.length && i < MAX_PAGE_PARTS; i += 1) {
        const item = record.parts[i];
        if (typeof item !== "object" || item === null) continue;
        const partObj = item as Record<string, unknown>;
        const strokes = Array.isArray(partObj.strokes)
          ? (partObj.strokes as Stroke[])
          : [];
        if (strokes.length === 0) continue;

        const id =
          typeof partObj.id === "string" && partObj.id.trim().length > 0
            ? partObj.id.trim()
            : `part-${i + 1}`;
        parts.push({
          id,
          strokes,
          transform: sanitizeStoredTransform(partObj.transform),
        });
      }
      return {
        parts,
        strokes: flattenPagePartStrokes(parts),
      };
    }
  }

  return { parts: [], strokes: [] };
}

export function toIsoString(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") {
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? new Date(ms).toISOString() : value;
  }
  return new Date().toISOString();
}

export interface RoomRow {
  id: string;
  code: string;
  name: string;
  description: string;
  ttl_hours: number;
  active_page_count?: number;
  created_at: string | Date;
  updated_at?: string | Date;
  latest_page_at?: string | Date | null;
}

export interface DrawingPageRow {
  id: string;
  room_id: string;
  author_name: string;
  prompt_text: string;
  strokes: unknown;
  stroke_count: number;
  duration_sec: number;
  created_at: string | Date;
  expires_at: string | Date;
}

export interface PageReactionRow {
  id: string;
  page_id: string;
  kind: string;
  author_name: string;
  strokes: unknown;
  created_at: string | Date;
}

export function mapRoomRow(row: RoomRow): RoomSummary {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    ttlHours: Number(row.ttl_hours) || 24,
    activePageCount: Number(row.active_page_count ?? 0) || 0,
    createdAt: toIsoString(row.created_at),
    updatedAt: row.updated_at
      ? toIsoString(row.updated_at)
      : toIsoString(row.created_at),
    latestPageAt: row.latest_page_at ? toIsoString(row.latest_page_at) : null,
  };
}

export function mapPageReactionRow(row: PageReactionRow): PageReactionRecord {
  return {
    id: row.id,
    pageId: row.page_id,
    kind: isReactionKind(row.kind) ? row.kind : "free",
    authorName: row.author_name,
    strokes: parseStrokesColumn(row.strokes),
    createdAt: toIsoString(row.created_at),
  };
}

export function mapDrawingPageRow(
  row: DrawingPageRow,
  reactions: PageReactionRecord[] = [],
): DrawingPageRecord {
  const { parts, strokes } = parsePageDrawingData(row.strokes);
  return {
    id: row.id,
    roomId: row.room_id,
    authorName: row.author_name,
    promptText: row.prompt_text,
    strokes,
    parts,
    strokeCount: Number(row.stroke_count) || strokes.length,
    durationSec: Number(row.duration_sec) || 20,
    createdAt: toIsoString(row.created_at),
    expiresAt: toIsoString(row.expires_at),
    reactions,
  };
}

export function jsonApiError(
  status: number,
  code: ApiErrorCode,
  message: string,
  hint?: string,
): NextResponse<ApiErrorPayload> {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(hint ? { hint } : {}),
      },
    },
    { status },
  );
}

/**
 * データベース関連の例外を安全な日本語エラーペイロードへ変換する。
 * 接続文字列や秘密情報は返却しない。
 */
export function toApiErrorPayload(error: unknown): {
  status: number;
  error: ApiErrorPayload["error"];
} {
  if (error instanceof DatabaseNotConfiguredError) {
    return {
      status: 503,
      error: {
        code: "DB_NOT_CONFIGURED",
        message: error.message,
        hint: "プロジェクト直下の .env.local に DATABASE_URL を設定し、サーバーを再起動してください（詳細は .env.example と db/schema.sql を参照）。",
      },
    };
  }

  console.error("[Neon DB Error]", error);
  return {
    status: 503,
    error: {
      code: "DB_ERROR",
      message: "データベースへの接続に時間がかかっているか、一時的に失敗しました。",
      hint: "Neonのコールドスタート中の場合は数秒待ってから再試行してください。.env.local の DATABASE_URL もあわせてご確認ください。",
    },
  };
}

/**
 * データベース関連の例外を安全な日本語エラーレスポンスへ変換する。
 * 接続文字列や秘密情報は返却しない。
 */
export function toApiErrorResponse(
  error: unknown,
): NextResponse<ApiErrorPayload> {
  const { status, error: payload } = toApiErrorPayload(error);
  return jsonApiError(status, payload.code, payload.message, payload.hint);
}
