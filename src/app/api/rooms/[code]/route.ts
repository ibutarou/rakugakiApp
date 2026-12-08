import { connection, NextRequest, NextResponse } from "next/server";
import {
  ensureSchema,
  getSql,
  isValidRoomCodeFormat,
  jsonApiError,
  mapDrawingPageRow,
  mapRoomRow,
  normalizeRoomCode,
  toApiErrorResponse,
  type DrawingPageRow,
  type RoomRow,
} from "@/lib/db";

/**
 * ルームコードからルーム情報と有効期限内の落書きページ一覧（expires_at > NOW()）を取得する。
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ code: string }> },
) {
  await connection();

  const { code: rawCode } = await context.params;
  const code = normalizeRoomCode(rawCode);

  if (!isValidRoomCodeFormat(code)) {
    return jsonApiError(
      404,
      "NOT_FOUND",
      "ルームコードが見つかりませんでした。コードを確認してください。",
    );
  }

  try {
    const sql = getSql();
    await ensureSchema();

    const roomRows = (await sql`
      SELECT id, code, name, description, ttl_hours, created_at
      FROM rooms
      WHERE code = ${code}
      LIMIT 1
    `) as RoomRow[];

    if (roomRows.length === 0) {
      return jsonApiError(
        404,
        "NOT_FOUND",
        "ルームコードが見つかりませんでした。コードを確認してください。",
      );
    }

    const roomRow = roomRows[0];

    const pageRows = (await sql`
      SELECT
        id,
        room_id,
        author_name,
        prompt_text,
        strokes,
        stroke_count,
        duration_sec,
        created_at,
        expires_at
      FROM drawing_pages
      WHERE room_id = ${roomRow.id}
        AND expires_at > NOW()
      ORDER BY created_at ASC
    `) as DrawingPageRow[];

    const pages = pageRows.map(mapDrawingPageRow);
    const room = mapRoomRow({
      ...roomRow,
      active_page_count: pages.length,
    });

    return NextResponse.json({
      room,
      pages,
      serverTime: new Date().toISOString(),
    });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
