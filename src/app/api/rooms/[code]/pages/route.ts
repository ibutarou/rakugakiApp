import { NextRequest, NextResponse } from "next/server";
import {
  ensureSchema,
  getSql,
  isValidRoomCodeFormat,
  jsonApiError,
  normalizeRoomCode,
  toApiErrorResponse,
} from "@/lib/db";
import {
  insertPageIntoRoom,
  validateCreatePageBody,
} from "@/lib/roomPageServer";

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

  const validation = validateCreatePageBody(body);
  if (!validation.ok) {
    return jsonApiError(
      validation.status,
      validation.error.code,
      validation.error.message,
      validation.error.hint,
    );
  }

  try {
    const sql = getSql();
    await ensureSchema();

    const result = await insertPageIntoRoom(sql, code, validation.value);
    if (!result.ok) {
      return jsonApiError(
        result.status,
        result.error.code,
        result.error.message,
        result.error.hint,
      );
    }

    return NextResponse.json({ page: result.page }, { status: 201 });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
