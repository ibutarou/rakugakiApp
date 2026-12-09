import crypto from "node:crypto";
import { connection, NextRequest, NextResponse } from "next/server";
import { pickRandomBookCoverColor } from "@/constants/bookCover";
import { DEFAULT_ROOM_TTL_HOURS } from "@/constants/rooms";
import {
  ensureSchema,
  generateRoomCode,
  getSql,
  jsonApiError,
  mapRoomRow,
  toApiErrorResponse,
  validateRoomCoverInput,
  type RoomRow,
} from "@/lib/db";

const MAX_CODE_GENERATION_ATTEMPTS = 5;

function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const code = (error as { code?: unknown }).code;
  return code === "23505";
}

/**
 * 最近の共有ルーム一覧と、各ルームの累計ページ数・最新投稿日時を返す。
 */
export async function GET(request: NextRequest) {
  await connection();

  const rawLimit = Number(request.nextUrl.searchParams.get("limit") ?? "20");
  const limit = Number.isFinite(rawLimit)
    ? Math.min(50, Math.max(1, Math.trunc(rawLimit)))
    : 20;

  try {
    const sql = getSql();
    await ensureSchema();

    const rows = (await sql`
      SELECT
        r.id,
        r.code,
        r.name,
        r.description,
        r.ttl_hours,
        r.cover_color,
        r.cover_title,
        r.cover_style,
        r.cover_strokes,
        r.cover_updated_at,
        r.created_at,
        r.updated_at,
        MAX(p.created_at) AS latest_page_at,
        COUNT(p.id)::int AS active_page_count
      FROM rooms r
      LEFT JOIN drawing_pages p ON p.room_id = r.id
      GROUP BY r.id
      ORDER BY r.updated_at DESC, r.created_at DESC
      LIMIT ${limit}
    `) as RoomRow[];

    return NextResponse.json(
      {
        rooms: rows.map(mapRoomRow),
        serverTime: new Date().toISOString(),
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (error) {
    return toApiErrorResponse(error);
  }
}

/**
 * アカウント不要で新規ルームを作成し、一意な6桁ルームコードを発行する。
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
  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (name.length === 0 || name.length > 40) {
    return jsonApiError(
      400,
      "VALIDATION_ERROR",
      "ルーム名は1〜40文字で入力してください。",
    );
  }

  const description =
    typeof input.description === "string"
      ? input.description.trim().slice(0, 100)
      : "";

  let ttlHours = DEFAULT_ROOM_TTL_HOURS;
  if (input.ttlHours !== undefined) {
    if (
      typeof input.ttlHours !== "number" ||
      !Number.isFinite(input.ttlHours)
    ) {
      return jsonApiError(
        400,
        "VALIDATION_ERROR",
        "ページの有効期限（ttlHours）は数値で指定してください。",
      );
    }
    ttlHours = Math.trunc(input.ttlHours);
    if (ttlHours < 1 || ttlHours > 168) {
      return jsonApiError(
        400,
        "VALIDATION_ERROR",
        "ページの有効期限は1時間〜168時間（7日間）の範囲で指定してください。",
      );
    }
  }

  let coverColor: string | null = null;
  let coverTitle: string | null = null;
  let coverStyle: string | null = null;
  let coverStrokesJson: string | null = null;
  let hasInitialCover = false;

  if (input.cover !== undefined && input.cover !== null) {
    const coverCheck = validateRoomCoverInput(input.cover);
    if (!coverCheck.ok) {
      return jsonApiError(
        coverCheck.tooLarge ? 413 : 400,
        coverCheck.tooLarge ? "PAYLOAD_TOO_LARGE" : "VALIDATION_ERROR",
        coverCheck.message,
      );
    }
    coverColor = coverCheck.value.color;
    coverTitle = coverCheck.value.title;
    coverStyle = coverCheck.value.style;
    coverStrokesJson =
      coverCheck.value.strokes && coverCheck.value.strokes.length > 0
        ? JSON.stringify(coverCheck.value.strokes)
        : null;
    hasInitialCover = coverCheck.value.hasAnyField;
  }

  if (coverColor === null) {
    coverColor = pickRandomBookCoverColor();
    hasInitialCover = true;
  }

  try {
    const sql = getSql();
    await ensureSchema();

    for (let attempt = 0; attempt < MAX_CODE_GENERATION_ATTEMPTS; attempt += 1) {
      const id = crypto.randomUUID();
      const code = generateRoomCode();

      try {
        const inserted = (await sql`
          INSERT INTO rooms (
            id,
            code,
            name,
            description,
            ttl_hours,
            cover_color,
            cover_title,
            cover_style,
            cover_strokes,
            cover_updated_at
          )
          VALUES (
            ${id},
            ${code},
            ${name},
            ${description},
            ${ttlHours},
            ${coverColor},
            ${coverTitle},
            ${coverStyle},
            ${coverStrokesJson}::jsonb,
            ${hasInitialCover ? new Date().toISOString() : null}
          )
          RETURNING
            id,
            code,
            name,
            description,
            ttl_hours,
            cover_color,
            cover_title,
            cover_style,
            cover_strokes,
            cover_updated_at,
            created_at,
            updated_at,
            NULL::timestamptz AS latest_page_at,
            0::int AS active_page_count
        `) as RoomRow[];

        return NextResponse.json(
          { room: mapRoomRow(inserted[0]) },
          { status: 201 },
        );
      } catch (insertError) {
        if (
          isUniqueViolation(insertError) &&
          attempt < MAX_CODE_GENERATION_ATTEMPTS - 1
        ) {
          continue;
        }
        throw insertError;
      }
    }

    return jsonApiError(
      503,
      "DB_ERROR",
      "ルームコードの生成に失敗しました。もう一度お試しください。",
    );
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
