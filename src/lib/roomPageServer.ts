import crypto from "node:crypto";
import type { NeonQueryFunction } from "@neondatabase/serverless";
import { DEFAULT_PART_TRANSFORM, FIXED_DURATION_SEC } from "@/constants/drawing";
import { DEFAULT_AUTHOR_NAME } from "@/constants/rooms";
import {
  isValidRoomCodeFormat,
  mapDrawingPageRow,
  normalizeRoomCode,
  toApiErrorPayload,
  type DrawingPageRow,
} from "@/lib/db";
import {
  validateAndSanitizePageParts,
  validateAndSanitizeStrokes,
} from "@/lib/strokeValidation";
import type { PageDrawingPart, SerializedPageDrawingV2 } from "@/types/drawing";
import type { ApiErrorPayload, DrawingPageRecord } from "@/types/room";

export interface ValidatedPagePayload {
  authorName: string;
  promptText: string;
  durationSec: number;
  parts: PageDrawingPart[];
  strokeCount: number;
  strokesJson: string;
}

export type PageInputValidationResult =
  | { ok: true; value: ValidatedPagePayload }
  | {
      ok: false;
      status: number;
      error: ApiErrorPayload["error"];
    };

export type RoomPageInsertResult =
  | { ok: true; code: string; page: DrawingPageRecord }
  | {
      ok: false;
      code: string;
      status: number;
      error: ApiErrorPayload["error"];
    };

/**
 * ページ投稿リクエストの本文を検証・正規化する。
 * ストロークの割合座標（0.0〜1.0）・sizeRatio・作成者名・制限時間の整合性を保証する。
 */
export function validateCreatePageBody(
  body: unknown,
): PageInputValidationResult {
  if (typeof body !== "object" || body === null) {
    return {
      ok: false,
      status: 400,
      error: { code: "VALIDATION_ERROR", message: "入力データが不正です。" },
    };
  }

  const input = body as Record<string, unknown>;

  const rawPrompt =
    typeof input.promptText === "string" ? input.promptText.trim() : "";
  if (rawPrompt.length === 0 || rawPrompt.length > 100) {
    return {
      ok: false,
      status: 400,
      error: {
        code: "VALIDATION_ERROR",
        message: "お題テキストは1〜100文字で指定してください。",
      },
    };
  }

  const rawAuthor =
    typeof input.authorName === "string" ? input.authorName.trim() : "";
  const authorName =
    rawAuthor.length > 0 ? rawAuthor.slice(0, 24) : DEFAULT_AUTHOR_NAME;

  let durationSec = FIXED_DURATION_SEC;
  if (input.durationSec !== undefined) {
    if (
      typeof input.durationSec !== "number" ||
      !Number.isFinite(input.durationSec)
    ) {
      return {
        ok: false,
        status: 400,
        error: {
          code: "VALIDATION_ERROR",
          message: "制限時間（durationSec）の値が不正です。",
        },
      };
    }
    durationSec = Math.min(60, Math.max(1, Math.trunc(input.durationSec)));
  }

  let parts: PageDrawingPart[];
  let strokeCount: number;

  if (input.parts !== undefined) {
    const partsCheck = validateAndSanitizePageParts(input.parts);
    if (!partsCheck.ok) {
      return {
        ok: false,
        status: partsCheck.tooLarge ? 413 : 400,
        error: {
          code: partsCheck.tooLarge ? "PAYLOAD_TOO_LARGE" : "VALIDATION_ERROR",
          message: partsCheck.message,
        },
      };
    }
    parts = partsCheck.parts;
    strokeCount = partsCheck.totalStrokeCount;
  } else {
    const strokeCheck = validateAndSanitizeStrokes(input.strokes);
    if (!strokeCheck.ok) {
      return {
        ok: false,
        status: strokeCheck.tooLarge ? 413 : 400,
        error: {
          code: strokeCheck.tooLarge ? "PAYLOAD_TOO_LARGE" : "VALIDATION_ERROR",
          message: strokeCheck.message,
        },
      };
    }
    parts = [
      {
        id: "part-1",
        strokes: strokeCheck.strokes,
        transform: { ...DEFAULT_PART_TRANSFORM },
      },
    ];
    strokeCount = strokeCheck.strokes.length;
  }

  const serialized: SerializedPageDrawingV2 = {
    version: 2,
    parts,
  };

  return {
    ok: true,
    value: {
      authorName,
      promptText: rawPrompt,
      durationSec,
      parts,
      strokeCount,
      strokesJson: JSON.stringify(serialized),
    },
  };
}

/**
 * 指定されたルームコードの共有ルームへ1ページ分のデータを永続保存する。
 * 既存DBカラム（expires_at NOT NULL）互換のため、遠い将来日時を設定する。
 */
export async function insertPageIntoRoom(
  sql: NeonQueryFunction<false, false>,
  rawCode: string,
  payload: ValidatedPagePayload,
): Promise<RoomPageInsertResult> {
  const code = normalizeRoomCode(rawCode);

  if (!isValidRoomCodeFormat(code)) {
    return {
      ok: false,
      code,
      status: 404,
      error: {
        code: "NOT_FOUND",
        message: "ルームコードが見つかりませんでした。コードを確認してください。",
      },
    };
  }

  try {
    const roomRows = (await sql`
      SELECT id
      FROM rooms
      WHERE code = ${code}
      LIMIT 1
    `) as Array<{ id: string }>;

    if (roomRows.length === 0) {
      return {
        ok: false,
        code,
        status: 404,
        error: {
          code: "NOT_FOUND",
          message: "ルームコードが見つかりませんでした。コードを確認してください。",
        },
      };
    }

    const room = roomRows[0];

    const pageId = crypto.randomUUID();
    const inserted = (await sql`
      INSERT INTO drawing_pages (
        id,
        room_id,
        author_name,
        prompt_text,
        strokes,
        stroke_count,
        duration_sec,
        expires_at
      )
      VALUES (
        ${pageId},
        ${room.id},
        ${payload.authorName},
        ${payload.promptText},
        ${payload.strokesJson}::jsonb,
        ${payload.strokeCount},
        ${payload.durationSec},
        '9999-12-31T23:59:59.000Z'::timestamptz
      )
      RETURNING
        id,
        room_id,
        author_name,
        prompt_text,
        strokes,
        stroke_count,
        duration_sec,
        created_at,
        expires_at
    `) as DrawingPageRow[];

    await sql`
      UPDATE rooms
      SET updated_at = NOW()
      WHERE id = ${room.id}
    `;

    return {
      ok: true,
      code,
      page: mapDrawingPageRow(inserted[0]),
    };
  } catch (error) {
    const { status, error: apiError } = toApiErrorPayload(error);
    return {
      ok: false,
      code,
      status,
      error: apiError,
    };
  }
}
