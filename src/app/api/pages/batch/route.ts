import { NextRequest, NextResponse } from "next/server";
import {
  ensureSchema,
  getSql,
  jsonApiError,
  normalizeRoomCode,
  toApiErrorResponse,
} from "@/lib/db";
import {
  insertPageIntoRoom,
  validateCreatePageBody,
} from "@/lib/roomPageServer";
import type {
  BatchCreatePagesResponse,
  BatchPageResultItem,
} from "@/types/room";

const MAX_BATCH_ROOM_CODES = 50;
const BATCH_CONCURRENCY = 4;

/**
 * 描いた落書きページを複数の共有ルームへ一括保存する。
 * ストローク検証を1回のみ行い、各ルームの保存は独立して実行するため部分成功・部分失敗をそのまま返却する。
 */
export async function POST(request: NextRequest) {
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
  if (!Array.isArray(input.roomCodes)) {
    return jsonApiError(
      400,
      "VALIDATION_ERROR",
      "投稿先のルームコード一覧（roomCodes）を指定してください。",
    );
  }

  const uniqueCodes: string[] = [];
  const seenCodes = new Set<string>();
  for (const raw of input.roomCodes) {
    if (typeof raw !== "string") continue;
    const normalized = normalizeRoomCode(raw);
    if (!normalized || seenCodes.has(normalized)) continue;
    seenCodes.add(normalized);
    uniqueCodes.push(normalized);
  }

  if (uniqueCodes.length === 0) {
    return jsonApiError(
      400,
      "VALIDATION_ERROR",
      "投稿先のルームを1つ以上選択してください。",
    );
  }

  if (uniqueCodes.length > MAX_BATCH_ROOM_CODES) {
    return jsonApiError(
      400,
      "VALIDATION_ERROR",
      `一度に一括投稿できるルーム数は最大${MAX_BATCH_ROOM_CODES}件までです。`,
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

    const results: BatchPageResultItem[] = new Array(uniqueCodes.length);
    let cursor = 0;

    const worker = async () => {
      while (cursor < uniqueCodes.length) {
        const index = cursor;
        cursor += 1;
        const targetCode = uniqueCodes[index];
        const inserted = await insertPageIntoRoom(
          sql,
          targetCode,
          validation.value,
        );

        if (inserted.ok) {
          results[index] = {
            code: inserted.code,
            ok: true,
            page: inserted.page,
          };
        } else {
          results[index] = {
            code: inserted.code || targetCode,
            ok: false,
            error: inserted.error,
          };
        }
      }
    };

    const workerCount = Math.min(BATCH_CONCURRENCY, uniqueCodes.length);
    await Promise.all(Array.from({ length: workerCount }, () => worker()));

    const responsePayload: BatchCreatePagesResponse = { results };
    return NextResponse.json(responsePayload, { status: 200 });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
