import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { FIXED_DURATION_SEC } from "@/constants/drawing";
import { DEFAULT_AUTHOR_NAME } from "@/constants/rooms";
import {
  ensureSchema,
  getSql,
  isValidRoomCodeFormat,
  jsonApiError,
  mapDrawingPageRow,
  normalizeRoomCode,
  toApiErrorResponse,
  type DrawingPageRow,
} from "@/lib/db";
import { validateAndSanitizeStrokes } from "@/lib/strokeValidation";

/**
 * 描いた落書きページを Neon Postgres に保存し、有効期限（expires_at）を設定する。
 * 投稿時に同ルームの期限切れデータ（expires_at <= NOW()）も清掃する。
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ code: string }> },
) {
  const { code: rawCode } = await context.params;
  const code = normalizeRoomCode(rawCode);

  if (!isValidRoomCodeFormat(code)) {
    return jsonApiError(
      404,
      "NOT_FOUND",
      "ルームコードが見つかりませんでした。コードを確認してください。",
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonApiError(
      400,
      "VALIDATION_ERROR",
      "リクエスト本文のJSON形式が不正です。",
    );
  }

  if (typeof body !== "object" || body === null) {
    return jsonApiError(400, "VALIDATION_ERROR", "入力データが不正です。");
  }

  const input = body as Record<string, unknown>;

  const rawPrompt =
    typeof input.promptText === "string" ? input.promptText.trim() : "";
  if (rawPrompt.length === 0 || rawPrompt.length > 100) {
    return jsonApiError(
      400,
      "VALIDATION_ERROR",
      "お題テキストは1〜100文字で指定してください。",
    );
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
      return jsonApiError(
        400,
        "VALIDATION_ERROR",
        "制限時間（durationSec）の値が不正です。",
      );
    }
    durationSec = Math.min(60, Math.max(1, Math.trunc(input.durationSec)));
  }

  const strokeCheck = validateAndSanitizeStrokes(input.strokes);
  if (!strokeCheck.ok) {
    return jsonApiError(
      strokeCheck.tooLarge ? 413 : 400,
      strokeCheck.tooLarge ? "PAYLOAD_TOO_LARGE" : "VALIDATION_ERROR",
      strokeCheck.message,
    );
  }

  try {
    const sql = getSql();
    await ensureSchema();

    const roomRows = (await sql`
      SELECT id, ttl_hours
      FROM rooms
      WHERE code = ${code}
      LIMIT 1
    `) as Array<{ id: string; ttl_hours: number }>;

    if (roomRows.length === 0) {
      return jsonApiError(
        404,
        "NOT_FOUND",
        "ルームコードが見つかりませんでした。コードを確認してください。",
      );
    }

    const room = roomRows[0];

    // 同一ルームの期限切れページをこの機会に削除する
    await sql`
      DELETE FROM drawing_pages
      WHERE room_id = ${room.id}
        AND expires_at <= NOW()
    `;

    const pageId = crypto.randomUUID();
    const strokesJson = JSON.stringify(strokeCheck.strokes);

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
        ${authorName},
        ${rawPrompt},
        ${strokesJson}::jsonb,
        ${strokeCheck.strokes.length},
        ${durationSec},
        NOW() + make_interval(hours => ${room.ttl_hours})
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

    return NextResponse.json(
      { page: mapDrawingPageRow(inserted[0]) },
      { status: 201 },
    );
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
