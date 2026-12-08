import { NextResponse } from "next/server";

/**
 * 旧クリーンアップ用エンドポイント。
 * ページの有効期限による自動消去を廃止したため、削除を行わず安全な no-op レスポンスを返す。
 */
export async function POST() {
  return NextResponse.json({
    deletedCount: 0,
    disabled: true,
    cleanedAt: new Date().toISOString(),
  });
}
