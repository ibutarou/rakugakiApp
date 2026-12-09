import {
  COVER_MAX_STROKES,
  COVER_MAX_TOTAL_POINTS,
} from "@/constants/bookCover";
import {
  CANONICAL_STAGE_HEIGHT,
  CANONICAL_STAGE_WIDTH,
  localToStagePoint,
  normalizePageParts,
} from "@/lib/pageParts";
import type {
  PageDrawingPart,
  Stroke,
  StrokePoint,
} from "@/types/drawing";

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function clampSizeRatio(value: number): number {
  if (!Number.isFinite(value)) return 0.018;
  return round4(Math.min(0.2, Math.max(0.002, value)));
}

function downsampleStrokePoints(
  points: StrokePoint[],
  targetCount: number,
): StrokePoint[] {
  if (points.length <= targetCount || targetCount < 2) {
    return points;
  }

  const sampled: StrokePoint[] = [points[0]];
  const innerTarget = targetCount - 2;
  const innerSpan = points.length - 2;

  for (let i = 1; i <= innerTarget; i += 1) {
    const idx = 1 + Math.floor(((i - 0.5) * innerSpan) / innerTarget);
    sampled.push(points[Math.min(points.length - 2, Math.max(1, idx))]);
  }

  sampled.push(points[points.length - 1]);
  return sampled;
}

function fitPointsWithinLimit(
  strokes: Stroke[],
  maxTotalPoints: number,
): Stroke[] {
  let totalPoints = 0;
  let fixedPoints = 0;
  let reduciblePoints = 0;

  for (const stroke of strokes) {
    const len = stroke.points.length;
    totalPoints += len;
    if (len <= 2) {
      fixedPoints += len;
    } else {
      fixedPoints += 2;
      reduciblePoints += len - 2;
    }
  }
  if (totalPoints <= maxTotalPoints || reduciblePoints === 0) {
    return strokes;
  }

  // 各ストロークの始点・終点（最低2点）は保持しつつ余剰ポイントを均等に間引く
  const remainingExtraBudget = Math.max(0, maxTotalPoints - fixedPoints);
  const ratio = remainingExtraBudget / reduciblePoints;

  return strokes.map((stroke) => {
    if (stroke.points.length <= 2) return stroke;
    const extraTarget = Math.floor((stroke.points.length - 2) * ratio);
    const targetCount = 2 + extraTarget;
    return {
      ...stroke,
      points: downsampleStrokePoints(stroke.points, targetCount),
    };
  });
}

/**
 * ページ上の描画パーツ（配置・拡大縮小・回転含む）またはストローク配列を、
 * 表紙プレビュー／DB保存用の正規化（0.0〜1.0）Stroke[] にベイクする。
 */
export function bakePagePartsToCoverStrokes(
  parts?: PageDrawingPart[] | null,
  fallbackStrokes?: Stroke[] | null,
): Stroke[] {
  const normalizedParts = normalizePageParts(parts, fallbackStrokes);
  if (normalizedParts.length === 0) return [];

  const baked: Stroke[] = [];

  for (const part of normalizedParts) {
    const { x, y, scale, rotation } = part.transform;
    const isIdentity =
      x === 0.5 && y === 0.5 && scale === 1 && rotation === 0;

    for (const stroke of part.strokes) {
      if (baked.length >= COVER_MAX_STROKES) break;
      if (!stroke.points || stroke.points.length === 0) continue;

      const points: StrokePoint[] = stroke.points.map((pt) => {
        if (isIdentity) {
          return {
            x: round4(clamp01(pt.x)),
            y: round4(clamp01(pt.y)),
            t: Math.max(0, Math.round(pt.t)),
          };
        }

        const stagePt = localToStagePoint(
          pt.x,
          pt.y,
          part.transform,
          CANONICAL_STAGE_WIDTH,
          CANONICAL_STAGE_HEIGHT,
        );
        return {
          x: round4(clamp01(stagePt.x / CANONICAL_STAGE_WIDTH)),
          y: round4(clamp01(stagePt.y / CANONICAL_STAGE_HEIGHT)),
          t: Math.max(0, Math.round(pt.t)),
        };
      });

      const nextSizeRatio = isIdentity
        ? clampSizeRatio(stroke.sizeRatio)
        : clampSizeRatio(stroke.sizeRatio * scale);

      baked.push({
        id: stroke.id,
        color: stroke.color,
        sizeRatio: nextSizeRatio,
        points,
      });
    }

    if (baked.length >= COVER_MAX_STROKES) break;
  }

  return fitPointsWithinLimit(baked, COVER_MAX_TOTAL_POINTS);
}
