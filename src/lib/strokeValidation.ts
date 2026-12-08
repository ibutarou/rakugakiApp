import {
  DEFAULT_PART_TRANSFORM,
  MAX_PAGE_PARTS,
  MAX_PART_SCALE,
  MIN_PART_SCALE,
} from "@/constants/drawing";
import { normalizeRotation } from "@/lib/pageParts";
import type {
  PageDrawingPart,
  PagePartTransform,
  Stroke,
  StrokePoint,
} from "@/types/drawing";

const MAX_STROKES = 300;
const MAX_TOTAL_POINTS = 25000;
const MAX_PAGE_TOTAL_STROKES = MAX_STROKES * MAX_PAGE_PARTS;
const MAX_PAGE_TOTAL_POINTS = MAX_TOTAL_POINTS * MAX_PAGE_PARTS;
const MIN_TRANSFORM_COORD = -2.5;
const MAX_TRANSFORM_COORD = 3.5;
const MAX_DURATION_MS = 120000;
const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export type StrokeValidationResult =
  | { ok: true; strokes: Stroke[] }
  | { ok: false; message: string; tooLarge?: boolean };

export type PagePartsValidationResult =
  | { ok: true; parts: PageDrawingPart[]; totalStrokeCount: number }
  | { ok: false; message: string; tooLarge?: boolean };

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

export interface StrokeValidationOptions {
  maxStrokes?: number;
  maxTotalPoints?: number;
  emptyMessage?: string;
}

/**
 * クライアントから送信されたストローク配列を検証・正規化する。
 * x, y は 0.0〜1.0 の割合座標、sizeRatio は 0.001〜0.2 に制限する。
 */
export function validateAndSanitizeStrokes(
  input: unknown,
  options?: StrokeValidationOptions,
): StrokeValidationResult {
  const maxStrokes = options?.maxStrokes ?? MAX_STROKES;
  const maxTotalPoints = options?.maxTotalPoints ?? MAX_TOTAL_POINTS;
  const emptyMessage =
    options?.emptyMessage ??
    "1本以上の線が描かれているページのみ投稿できます。";

  if (!Array.isArray(input)) {
    return { ok: false, message: "ストロークデータの形式が不正です。" };
  }

  if (input.length === 0) {
    return {
      ok: false,
      message: emptyMessage,
    };
  }

  if (input.length > maxStrokes) {
    return {
      ok: false,
      tooLarge: true,
      message: `ストローク数が上限（${maxStrokes}本）を超えています。`,
    };
  }

  let totalPoints = 0;
  const sanitizedStrokes: Stroke[] = [];

  for (let i = 0; i < input.length; i += 1) {
    const rawStroke = input[i];
    if (typeof rawStroke !== "object" || rawStroke === null) {
      return { ok: false, message: "ストロークデータに不正な要素があります。" };
    }

    const candidate = rawStroke as Record<string, unknown>;
    const rawId =
      typeof candidate.id === "string" && candidate.id.trim().length > 0
        ? candidate.id.trim().slice(0, 64)
        : `stroke-${i + 1}`;

    if (
      typeof candidate.color !== "string" ||
      !HEX_COLOR_RE.test(candidate.color.trim())
    ) {
      return { ok: false, message: "線の色指定が不正です。" };
    }

    if (
      typeof candidate.sizeRatio !== "number" ||
      !Number.isFinite(candidate.sizeRatio) ||
      candidate.sizeRatio < 0.001 ||
      candidate.sizeRatio > 0.2
    ) {
      return { ok: false, message: "線の太さ割合（sizeRatio）が不正です。" };
    }

    if (!Array.isArray(candidate.points) || candidate.points.length === 0) {
      return { ok: false, message: "空のストロークが含まれています。" };
    }

    totalPoints += candidate.points.length;
    if (totalPoints > maxTotalPoints) {
      return {
        ok: false,
        tooLarge: true,
        message: "描画データが大きすぎます。少し線を減らしてお試しください。",
      };
    }

    const sanitizedPoints: StrokePoint[] = [];
    for (const rawPoint of candidate.points) {
      if (typeof rawPoint !== "object" || rawPoint === null) {
        return { ok: false, message: "描画点の形式が不正です。" };
      }

      const pt = rawPoint as Record<string, unknown>;
      if (
        typeof pt.x !== "number" ||
        !Number.isFinite(pt.x) ||
        typeof pt.y !== "number" ||
        !Number.isFinite(pt.y) ||
        typeof pt.t !== "number" ||
        !Number.isFinite(pt.t)
      ) {
        return { ok: false, message: "描画点に不正な数値が含まれています。" };
      }

      if (pt.x < -0.05 || pt.x > 1.05 || pt.y < -0.05 || pt.y > 1.05) {
        return {
          ok: false,
          message: "描画座標は 0.0〜1.0 の範囲内である必要があります。",
        };
      }

      const safeT = Math.min(MAX_DURATION_MS, Math.max(0, Math.round(pt.t)));
      sanitizedPoints.push({
        x: round4(clamp01(pt.x)),
        y: round4(clamp01(pt.y)),
        t: safeT,
      });
    }

    const nextStroke: Stroke = {
      id: rawId,
      color: candidate.color.trim(),
      sizeRatio: round4(candidate.sizeRatio),
      points: sanitizedPoints,
    };

    if (typeof candidate.authorId === "string" && candidate.authorId.trim()) {
      nextStroke.authorId = candidate.authorId.trim().slice(0, 64);
    }

    sanitizedStrokes.push(nextStroke);
  }

  return { ok: true, strokes: sanitizedStrokes };
}

function validateAndSanitizeTransform(
  raw: unknown,
): { ok: true; transform: PagePartTransform } | { ok: false; message: string } {
  if (raw === undefined) {
    return { ok: true, transform: { ...DEFAULT_PART_TRANSFORM } };
  }
  if (typeof raw !== "object" || raw === null) {
    return { ok: false, message: "パーツの配置情報（transform）が不正です。" };
  }

  const candidate = raw as Record<string, unknown>;
  if (
    typeof candidate.x !== "number" ||
    !Number.isFinite(candidate.x) ||
    typeof candidate.y !== "number" ||
    !Number.isFinite(candidate.y) ||
    typeof candidate.scale !== "number" ||
    !Number.isFinite(candidate.scale) ||
    typeof candidate.rotation !== "number" ||
    !Number.isFinite(candidate.rotation)
  ) {
    return {
      ok: false,
      message: "パーツの配置座標・拡大率・回転角が不正です。",
    };
  }

  if (
    candidate.x < MIN_TRANSFORM_COORD ||
    candidate.x > MAX_TRANSFORM_COORD ||
    candidate.y < MIN_TRANSFORM_COORD ||
    candidate.y > MAX_TRANSFORM_COORD
  ) {
    return {
      ok: false,
      message: "パーツの配置位置が許容範囲を超えています。",
    };
  }

  if (
    candidate.scale < MIN_PART_SCALE ||
    candidate.scale > MAX_PART_SCALE
  ) {
    return {
      ok: false,
      message: "パーツの拡大率が許容範囲を超えています。",
    };
  }

  return {
    ok: true,
    transform: {
      x: round4(candidate.x),
      y: round4(candidate.y),
      scale: round4(candidate.scale),
      rotation: round4(normalizeRotation(candidate.rotation)),
    },
  };
}

/**
 * 最大5枚までのページパーツ配列を検証・正規化する。
 */
export function validateAndSanitizePageParts(
  input: unknown,
): PagePartsValidationResult {
  if (!Array.isArray(input)) {
    return { ok: false, message: "ページパーツデータの形式が不正です。" };
  }

  if (input.length === 0) {
    return {
      ok: false,
      message: "1枚以上の絵が描かれているページのみ投稿できます。",
    };
  }

  if (input.length > MAX_PAGE_PARTS) {
    return {
      ok: false,
      message: `1ページに配置できる絵は最大${MAX_PAGE_PARTS}枚までです。`,
    };
  }

  const sanitizedParts: PageDrawingPart[] = [];
  let totalStrokeCount = 0;
  let totalPointCount = 0;

  for (let i = 0; i < input.length; i += 1) {
    const rawPart = input[i];
    if (typeof rawPart !== "object" || rawPart === null) {
      return { ok: false, message: "パーツデータに不正な要素があります。" };
    }

    const candidate = rawPart as Record<string, unknown>;
    const id =
      typeof candidate.id === "string" && candidate.id.trim().length > 0
        ? candidate.id.trim().slice(0, 64)
        : `part-${i + 1}`;

    const strokeCheck = validateAndSanitizeStrokes(candidate.strokes, {
      maxStrokes: MAX_STROKES,
      maxTotalPoints: MAX_TOTAL_POINTS,
      emptyMessage: "線のないパーツはページに含められません。",
    });
    if (!strokeCheck.ok) {
      return strokeCheck;
    }

    const transformCheck = validateAndSanitizeTransform(candidate.transform);
    if (!transformCheck.ok) {
      return { ok: false, message: transformCheck.message };
    }

    totalStrokeCount += strokeCheck.strokes.length;
    if (totalStrokeCount > MAX_PAGE_TOTAL_STROKES) {
      return {
        ok: false,
        tooLarge: true,
        message: `ページ全体のストローク数が上限（${MAX_PAGE_TOTAL_STROKES}本）を超えています。`,
      };
    }

    for (const stroke of strokeCheck.strokes) {
      totalPointCount += stroke.points.length;
    }
    if (totalPointCount > MAX_PAGE_TOTAL_POINTS) {
      return {
        ok: false,
        tooLarge: true,
        message: "描画データが大きすぎます。少し線を減らしてお試しください。",
      };
    }

    sanitizedParts.push({
      id,
      strokes: strokeCheck.strokes,
      transform: transformCheck.transform,
    });
  }

  return {
    ok: true,
    parts: sanitizedParts,
    totalStrokeCount,
  };
}
