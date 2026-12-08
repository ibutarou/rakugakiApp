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
 * 閲覧中の落書きページに付与されたリアクションを1件削除する。
 */
export async function DELETE(
  _request: NextRequest,
  context: {
    params: Promise<{ code: string; pageId: string; reactionId: string }>;
  },
) {
  const {
    code: rawCode,
    pageId: rawPageId,
    reactionId: rawReactionId,
  } = await context.params;
  const code = normalizeRoomCode(rawCode);
  const pageId = rawPageId.trim();
  const reactionId = rawReactionId.trim();

  if (!isValidRoomCodeFormat(code) || !pageId || !reactionId) {
    return jsonApiError(
      404,
      "NOT_FOUND",
      "削除対象のリアクションが見つかりませんでした。",
    );
  }

  try {
    const sql = getSql();
    await ensureSchema();

    const deleted = (await sql`
      DELETE FROM page_reactions pr
      USING drawing_pages dp, rooms r
      WHERE pr.id = ${reactionId}
        AND pr.page_id = ${pageId}
        AND dp.id = pr.page_id
        AND r.id = dp.room_id
        AND r.code = ${code}
      RETURNING pr.id
    `) as Array<{ id: string }>;

    if (deleted.length === 0) {
      return jsonApiError(
        404,
        "NOT_FOUND",
        "リアクションが既に見つからないか、対象ページが削除されています。",
      );
    }

    return NextResponse.json({ deletedId: deleted[0].id }, { status: 200 });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
