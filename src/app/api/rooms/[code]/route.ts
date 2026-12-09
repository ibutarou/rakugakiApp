import { connection, NextRequest, NextResponse } from "next/server";
import {
  ensureSchema,
  getSql,
  isValidRoomCodeFormat,
  jsonApiError,
  mapDrawingPageRow,
  mapPageReactionRow,
  mapRoomRow,
  normalizeRoomCode,
  toApiErrorResponse,
  toIsoString,
  validateRoomCoverInput,
  type DrawingPageRow,
  type PageReactionRow,
  type RoomRow,
} from "@/lib/db";
import type { PageReactionRecord } from "@/types/reaction";

const DEFAULT_PAGE_LIMIT = 20;
const MAX_PAGE_LIMIT = 50;
const MAX_INCLUDE_PAGE_SPAN = 100;

/**
 * ルームコードからルーム情報と累積の落書きページ一覧を取得する。
 * 最新側から limit 件（既定20件）を取得し、beforeCreatedAt / beforeId で過去ページを追加読み込みできる。
 */
export async function GET(
  request: NextRequest,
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

  const searchParams = request.nextUrl.searchParams;
  const rawLimitParam = searchParams.get("limit");
  const parsedLimit = rawLimitParam !== null ? Number(rawLimitParam) : NaN;
  const limit = Number.isFinite(parsedLimit)
    ? Math.min(MAX_PAGE_LIMIT, Math.max(1, Math.trunc(parsedLimit)))
    : DEFAULT_PAGE_LIMIT;

  const rawBeforeCreatedAt = searchParams.get("beforeCreatedAt")?.trim() ?? "";
  const rawBeforeId = searchParams.get("beforeId")?.trim() ?? "";
  const parsedBeforeMs = rawBeforeCreatedAt
    ? Date.parse(rawBeforeCreatedAt)
    : Number.NaN;
  const hasCursor =
    rawBeforeId.length > 0 && Number.isFinite(parsedBeforeMs);
  const beforeCreatedAtIso = hasCursor
    ? new Date(parsedBeforeMs).toISOString()
    : "";

  const includePageId =
    !hasCursor ? (searchParams.get("includePageId")?.trim() ?? "") : "";

  try {
    const sql = getSql();
    await ensureSchema();

    const roomRows = (await sql`
      SELECT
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
        updated_at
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

    const aggregateRows = (await sql`
      SELECT
        COUNT(*)::int AS total_count,
        MAX(created_at) AS latest_page_at
      FROM drawing_pages
      WHERE room_id = ${roomRow.id}
    `) as Array<{ total_count: number; latest_page_at: string | Date | null }>;

    const totalCount = Number(aggregateRows[0]?.total_count ?? 0) || 0;
    const latestPageAt = aggregateRows[0]?.latest_page_at ?? null;

    const queryLimit = limit + 1;
    const rawRows = (
      hasCursor
        ? await sql`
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
              AND (
                created_at < ${beforeCreatedAtIso}::timestamptz
                OR (
                  created_at = ${beforeCreatedAtIso}::timestamptz
                  AND id < ${rawBeforeId}
                )
              )
            ORDER BY created_at DESC, id DESC
            LIMIT ${queryLimit}
          `
        : await sql`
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
            ORDER BY created_at DESC, id DESC
            LIMIT ${queryLimit}
          `
    ) as DrawingPageRow[];

    let hasMoreOlder = rawRows.length > limit;
    let selectedDesc = rawRows.slice(0, limit);

    if (
      includePageId &&
      hasMoreOlder &&
      !selectedDesc.some((row) => row.id === includePageId)
    ) {
      const targetRows = (await sql`
        SELECT id, created_at
        FROM drawing_pages
        WHERE room_id = ${roomRow.id}
          AND id = ${includePageId}
        LIMIT 1
      `) as Array<{ id: string; created_at: string | Date }>;

      if (targetRows.length > 0) {
        const targetCreatedIso = toIsoString(targetRows[0].created_at);
        const extendedLimit = MAX_INCLUDE_PAGE_SPAN + 1;
        const extendedRows = (await sql`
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
            AND (
              created_at > ${targetCreatedIso}::timestamptz
              OR (
                created_at = ${targetCreatedIso}::timestamptz
                AND id >= ${targetRows[0].id}
              )
            )
          ORDER BY created_at DESC, id DESC
          LIMIT ${extendedLimit}
        `) as DrawingPageRow[];

        if (extendedRows.length <= MAX_INCLUDE_PAGE_SPAN) {
          selectedDesc = extendedRows;
          hasMoreOlder = totalCount > selectedDesc.length;
        }
      }
    }

    const pageRows = [...selectedDesc].reverse();

    const reactionsByPageId = new Map<string, PageReactionRecord[]>();
    if (pageRows.length > 0) {
      const pageIds = pageRows.map((row) => row.id);
      const reactionRows = (await sql`
        SELECT id, page_id, kind, author_name, strokes, created_at
        FROM page_reactions
        WHERE page_id = ANY(${pageIds})
        ORDER BY created_at ASC
      `) as PageReactionRow[];

      for (const reactionRow of reactionRows) {
        const mapped = mapPageReactionRow(reactionRow);
        const list = reactionsByPageId.get(mapped.pageId);
        if (list) {
          list.push(mapped);
        } else {
          reactionsByPageId.set(mapped.pageId, [mapped]);
        }
      }
    }

    const pages = pageRows.map((row) =>
      mapDrawingPageRow(row, reactionsByPageId.get(row.id) ?? []),
    );

    const oldestCursor =
      pages.length > 0
        ? { createdAt: pages[0].createdAt, id: pages[0].id }
        : null;

    const room = mapRoomRow({
      ...roomRow,
      active_page_count: totalCount,
      latest_page_at: latestPageAt,
    });

    return NextResponse.json(
      {
        room,
        pages,
        pagination: {
          totalCount,
          limit,
          hasMoreOlder,
          oldestCursor,
        },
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
 * 指定されたルームコードの「本の表紙」設定（カラー・テーマ・タイトル）を更新する。
 */
export async function PATCH(
  request: NextRequest,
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

  const coverCheck = validateRoomCoverInput(body);
  if (!coverCheck.ok) {
    return jsonApiError(
      coverCheck.tooLarge ? 413 : 400,
      coverCheck.tooLarge ? "PAYLOAD_TOO_LARGE" : "VALIDATION_ERROR",
      coverCheck.message,
    );
  }

  try {
    const sql = getSql();
    await ensureSchema();

    const updatedRows = (
      coverCheck.value.hasStrokesField
        ? await sql`
            UPDATE rooms
            SET
              cover_color = ${coverCheck.value.color},
              cover_title = ${coverCheck.value.title},
              cover_style = ${coverCheck.value.style},
              cover_strokes = ${
                coverCheck.value.strokes &&
                coverCheck.value.strokes.length > 0
                  ? JSON.stringify(coverCheck.value.strokes)
                  : null
              }::jsonb,
              cover_updated_at = NOW(),
              updated_at = NOW()
            WHERE code = ${code}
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
              updated_at
          `
        : await sql`
            UPDATE rooms
            SET
              cover_color = ${coverCheck.value.color},
              cover_title = ${coverCheck.value.title},
              cover_style = ${coverCheck.value.style},
              cover_updated_at = NOW(),
              updated_at = NOW()
            WHERE code = ${code}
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
              updated_at
          `
    ) as RoomRow[];

    if (updatedRows.length === 0) {
      return jsonApiError(
        404,
        "NOT_FOUND",
        "ルームコードが見つかりませんでした。コードを確認してください。",
      );
    }

    const roomRow = updatedRows[0];
    const aggregateRows = (await sql`
      SELECT
        COUNT(*)::int AS total_count,
        MAX(created_at) AS latest_page_at
      FROM drawing_pages
      WHERE room_id = ${roomRow.id}
    `) as Array<{ total_count: number; latest_page_at: string | Date | null }>;

    const room = mapRoomRow({
      ...roomRow,
      active_page_count: Number(aggregateRows[0]?.total_count ?? 0) || 0,
      latest_page_at: aggregateRows[0]?.latest_page_at ?? null,
    });

    return NextResponse.json(
      { room },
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
