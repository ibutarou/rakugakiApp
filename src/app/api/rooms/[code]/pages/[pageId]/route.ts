import { NextRequest, NextResponse } from "next/server";
import {
  ensureSchema,
  getSql,
  isValidRoomCodeFormat,
  jsonApiError,
  normalizeRoomCode,
  toApiErrorResponse,
} from "@/lib/db";

/**
 * 共有ルーム内の落書きページを1件削除する。
 * 関連するリアクションは page_reactions の ON DELETE CASCADE により自動削除される。
 */
export async function DELETE(
  _request: NextRequest,
  context: {
    params: Promise<{ code: string; pageId: string }>;
  },
) {
  const { code: rawCode, pageId: rawPageId } = await context.params;
  const code = normalizeRoomCode(rawCode);
  const pageId = rawPageId.trim();

  if (!isValidRoomCodeFormat(code) || !pageId) {
    return jsonApiError(
      404,
      "NOT_FOUND",
      "削除対象のページが見つかりませんでした。",
    );
  }

  try {
    const sql = getSql();
    await ensureSchema();

    const deleted = (await sql`
      DELETE FROM drawing_pages dp
      USING rooms r
      WHERE dp.id = ${pageId}
        AND dp.room_id = r.id
        AND r.code = ${code}
      RETURNING dp.id
    `) as Array<{ id: string }>;

    if (deleted.length === 0) {
      return jsonApiError(
        404,
        "NOT_FOUND",
        "削除対象のページが見つからないか、既に削除されています。",
      );
    }

    return NextResponse.json({ deletedId: deleted[0].id }, { status: 200 });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
