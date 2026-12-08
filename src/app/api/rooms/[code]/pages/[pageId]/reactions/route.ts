import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  REACTION_MAX_STROKES,
  REACTION_MAX_TOTAL_POINTS,
  isReactionKind,
} from "@/constants/reactions";
import { DEFAULT_AUTHOR_NAME } from "@/constants/rooms";
import {
  ensureSchema,
  getSql,
  isValidRoomCodeFormat,
  jsonApiError,
  mapPageReactionRow,
  normalizeRoomCode,
  toApiErrorResponse,
  type PageReactionRow,
} from "@/lib/db";
import { validateAndSanitizeStrokes } from "@/lib/strokeValidation";

/**
 * 閲覧中の落書きページに手書きリアクションを1件追加する。
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ code: string; pageId: string }> },
) {
  const { code: rawCode, pageId: rawPageId } = await context.params;
  const code = normalizeRoomCode(rawCode);
  const pageId = rawPageId.trim();

  if (!isValidRoomCodeFormat(code) || !pageId) {
    return jsonApiError(
      404,
      "NOT_FOUND",
      "対象のルームまたはページが見つかりませんでした。",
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

  if (!isReactionKind(input.kind)) {
    return jsonApiError(
      400,
      "VALIDATION_ERROR",
      "リアクション種別（kind）の指定が不正です。",
    );
  }

  const rawAuthor =
    typeof input.authorName === "string" ? input.authorName.trim() : "";
  const authorName =
    rawAuthor.length > 0 ? rawAuthor.slice(0, 24) : DEFAULT_AUTHOR_NAME;

  const rawReplaceId =
    typeof input.replaceReactionId === "string"
      ? input.replaceReactionId.trim()
      : "";
  const replaceReactionId =
    rawReplaceId.length > 0 && rawReplaceId.length <= 64 ? rawReplaceId : null;

  const strokeCheck = validateAndSanitizeStrokes(input.strokes, {
    maxStrokes: REACTION_MAX_STROKES,
    maxTotalPoints: REACTION_MAX_TOTAL_POINTS,
    emptyMessage: "1本以上の線を描いてからリアクションを送ってください。",
  });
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

    const pageRows = (await sql`
      SELECT p.id
      FROM drawing_pages p
      INNER JOIN rooms r ON r.id = p.room_id
      WHERE r.code = ${code}
        AND p.id = ${pageId}
        AND p.expires_at > NOW()
      LIMIT 1
    `) as Array<{ id: string }>;

    if (pageRows.length === 0) {
      return jsonApiError(
        404,
        "NOT_FOUND",
        "ページが見つからないか、公開期限が切れています。",
      );
    }

    const strokesJson = JSON.stringify(strokeCheck.strokes);

    if (replaceReactionId) {
      const updated = (await sql`
        UPDATE page_reactions
        SET
          kind = ${input.kind},
          author_name = ${authorName},
          strokes = ${strokesJson}::jsonb,
          created_at = NOW()
        WHERE id = ${replaceReactionId}
          AND page_id = ${pageId}
        RETURNING
          id,
          page_id,
          kind,
          author_name,
          strokes,
          created_at
      `) as PageReactionRow[];

      if (updated.length > 0) {
        return NextResponse.json(
          { reaction: mapPageReactionRow(updated[0]) },
          { status: 200 },
        );
      }
    }

    const reactionId = crypto.randomUUID();

    const inserted = (await sql`
      INSERT INTO page_reactions (
        id,
        page_id,
        kind,
        author_name,
        strokes
      )
      VALUES (
        ${reactionId},
        ${pageId},
        ${input.kind},
        ${authorName},
        ${strokesJson}::jsonb
      )
      RETURNING
        id,
        page_id,
        kind,
        author_name,
        strokes,
        created_at
    `) as PageReactionRow[];

    return NextResponse.json(
      { reaction: mapPageReactionRow(inserted[0]) },
      { status: 201 },
    );
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
