import { NextResponse } from "next/server";
import { ensureSchema, getSql, toApiErrorResponse } from "@/lib/db";

/**
 * 有効期限切れ（expires_at <= NOW()）の落書きページを物理削除するクリーンアップエンドポイント。
 */
export async function POST() {
  try {
    const sql = getSql();
    await ensureSchema();

    const deleted = (await sql`
      DELETE FROM drawing_pages
      WHERE expires_at <= NOW()
      RETURNING id
    `) as Array<{ id: string }>;

    return NextResponse.json({
      deletedCount: deleted.length,
      cleanedAt: new Date().toISOString(),
    });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
