import { getStroke } from "perfect-freehand";
import { buildPartPlaybackTimeline, resolvePartMaxTimeMs } from "@/lib/pageParts";
import type {
  CanvasViewport,
  PageDrawingPart,
  Stroke,
  StrokePoint,
} from "@/types/drawing";

export const DEFAULT_VIEWPORT: CanvasViewport = {
  scale: 1,
  panX: 0,
  panY: 0,
};

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/**
 * ポインター座標をキャンバス矩形・ビューポート変換に対する割合 (0.0 〜 1.0) に逆変換する。
 */
export function getNormalizedPoint(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  elapsedMs: number,
  viewport: CanvasViewport = DEFAULT_VIEWPORT,
): StrokePoint {
  const safeWidth = rect.width > 0 ? rect.width : 1;
  const safeHeight = rect.height > 0 ? rect.height : 1;
  const safeScale =
    Number.isFinite(viewport.scale) && viewport.scale > 0 ? viewport.scale : 1;
  const panX = Number.isFinite(viewport.panX) ? viewport.panX : 0;
  const panY = Number.isFinite(viewport.panY) ? viewport.panY : 0;

  const canvasX = (clientX - rect.left - panX) / safeScale;
  const canvasY = (clientY - rect.top - panY) / safeScale;

  return {
    x: clamp01(canvasX / safeWidth),
    y: clamp01(canvasY / safeHeight),
    t: Math.max(0, Math.round(elapsedMs)),
  };
}

/**
 * perfect-freehand が生成した輪郭座標列から滑らかな SVG パス文字列を生成する。
 */
export function getSvgPathFromStroke(outline: number[][]): string {
  if (outline.length === 0) return "";

  const d = outline.reduce<(string | number)[]>(
    (acc, [x0, y0], i, arr) => {
      const [x1, y1] = arr[(i + 1) % arr.length];
      acc.push(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
      return acc;
    },
    ["M", ...outline[0], "Q"],
  );

  d.push("Z");
  return d.join(" ");
}

/**
 * maxTimeMs 時点までに表示すべきストローク点列を返す。
 * maxTimeMs が 2 点間にある場合は、線形補間した点を末尾に追加して滑らかに伸ばす。
 */
export function getVisibleStrokePoints(
  points: StrokePoint[],
  maxTimeMs?: number,
): StrokePoint[] {
  if (maxTimeMs === undefined || !Number.isFinite(maxTimeMs)) return points;
  if (points.length === 0 || points[0].t > maxTimeMs) return [];

  const visible: StrokePoint[] = [];

  for (let i = 0; i < points.length; i += 1) {
    const pt = points[i];
    if (pt.t <= maxTimeMs) {
      visible.push(pt);
      continue;
    }

    const prev = points[i - 1];
    if (prev && prev.t < maxTimeMs && pt.t > prev.t) {
      const ratio = (maxTimeMs - prev.t) / (pt.t - prev.t);
      visible.push({
        x: prev.x + (pt.x - prev.x) * ratio,
        y: prev.y + (pt.y - prev.y) * ratio,
        t: maxTimeMs,
      });
    }
    break;
  }

  return visible;
}

/**
 * 単一ストロークを現在のキャンバスサイズ (CSS px) に変換して描画する。
 * maxTimeMs を指定すると、その時刻以下のポイント（途中点は線形補間）を描画する（軌跡再生用）。
 */
export function renderStroke(
  ctx: CanvasRenderingContext2D,
  stroke: Stroke,
  width: number,
  height: number,
  maxTimeMs?: number,
): void {
  if (width <= 0 || height <= 0) return;

  const visiblePoints = getVisibleStrokePoints(stroke.points, maxTimeMs);

  if (visiblePoints.length === 0) return;

  const size = Math.max(1.5, stroke.sizeRatio * width);
  ctx.fillStyle = stroke.color;

  // タップなど1点のみのストロークは円形のドットとして描画する
  if (visiblePoints.length === 1) {
    const pt = visiblePoints[0];
    ctx.beginPath();
    ctx.arc(pt.x * width, pt.y * height, size / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  const scaledPoints = visiblePoints.map((pt) => [pt.x * width, pt.y * height]);
  const outline = getStroke(scaledPoints, {
    size,
    thinning: 0.45,
    smoothing: 0.55,
    streamline: 0.5,
    simulatePressure: true,
  });

  const pathData = getSvgPathFromStroke(outline);
  if (!pathData) return;

  const path = new Path2D(pathData);
  ctx.fill(path);
}

/**
 * キャンバスをクリアし、ビューポート変換を適用した上でストローク配列を順番にすべて描画する。
 */
export function renderStrokes(
  ctx: CanvasRenderingContext2D,
  strokes: Stroke[],
  width: number,
  height: number,
  maxTimeMs?: number,
  viewport: CanvasViewport = DEFAULT_VIEWPORT,
): void {
  ctx.clearRect(0, 0, width, height);
  ctx.save();
  if (viewport.scale !== 1 || viewport.panX !== 0 || viewport.panY !== 0) {
    ctx.translate(viewport.panX, viewport.panY);
    ctx.scale(viewport.scale, viewport.scale);
  }
  for (const stroke of strokes) {
    renderStroke(ctx, stroke, width, height, maxTimeMs);
  }
  ctx.restore();
}

/**
 * 単一パーツの配置変換（中心位置・回転・拡大縮小）を適用してストロークを描画する。
 */
export function renderPagePart(
  ctx: CanvasRenderingContext2D,
  part: PageDrawingPart,
  width: number,
  height: number,
  maxTimeMs?: number,
): void {
  if (width <= 0 || height <= 0 || part.strokes.length === 0) return;

  const { x, y, scale, rotation } = part.transform;
  ctx.save();
  ctx.translate(x * width, y * height);
  if (rotation !== 0) {
    ctx.rotate(rotation);
  }
  if (scale !== 1) {
    ctx.scale(scale, scale);
  }
  ctx.translate(-width / 2, -height / 2);

  for (const stroke of part.strokes) {
    renderStroke(ctx, stroke, width, height, maxTimeMs);
  }
  ctx.restore();
}

/**
 * 背景クリアを行わずに複数パーツを配置順（背面→前面）に描画する。
 * シェア画像・動画フレームなど既存背景の上へ重ねて描く用途向け。
 */
export function drawPageParts(
  ctx: CanvasRenderingContext2D,
  parts: PageDrawingPart[],
  width: number,
  height: number,
  timelineTimeMs?: number,
): void {
  if (width <= 0 || height <= 0 || parts.length === 0) return;

  if (timelineTimeMs === undefined || !Number.isFinite(timelineTimeMs)) {
    for (const part of parts) {
      renderPagePart(ctx, part, width, height);
    }
    return;
  }

  const timeline = buildPartPlaybackTimeline(parts);
  for (const entry of timeline.entries) {
    const partMaxTimeMs = resolvePartMaxTimeMs(entry, timelineTimeMs);
    if (partMaxTimeMs === null) continue;
    renderPagePart(ctx, entry.part, width, height, partMaxTimeMs);
  }
}

/**
 * キャンバスをクリアした上で、複数パーツを配置順（背面→前面）に描画する。
 */
export function renderPageParts(
  ctx: CanvasRenderingContext2D,
  parts: PageDrawingPart[],
  width: number,
  height: number,
  timelineTimeMs?: number,
): void {
  ctx.clearRect(0, 0, width, height);
  drawPageParts(ctx, parts, width, height, timelineTimeMs);
}

/** 下絵レイヤーの不透明度 */
export const TRACE_IMAGE_OPACITY = 0.25;

/**
 * 下絵用画像をキャンバス領域内にアスペクト比維持・中央配置（object-fit: contain 相当）で薄く描画する。
 * 画像未設定（null）時はレイヤーをクリアする。
 */
export function renderTraceImage(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement | null,
  canvasWidth: number,
  canvasHeight: number,
  opacity = TRACE_IMAGE_OPACITY,
  viewport: CanvasViewport = DEFAULT_VIEWPORT,
): void {
  if (canvasWidth <= 0 || canvasHeight <= 0) return;

  ctx.clearRect(0, 0, canvasWidth, canvasHeight);
  if (!image) return;

  const imgWidth = image.naturalWidth || image.width;
  const imgHeight = image.naturalHeight || image.height;
  if (imgWidth <= 0 || imgHeight <= 0) return;

  const scale = Math.min(canvasWidth / imgWidth, canvasHeight / imgHeight);
  const drawWidth = imgWidth * scale;
  const drawHeight = imgHeight * scale;
  const offsetX = (canvasWidth - drawWidth) / 2;
  const offsetY = (canvasHeight - drawHeight) / 2;

  ctx.save();
  if (viewport.scale !== 1 || viewport.panX !== 0 || viewport.panY !== 0) {
    ctx.translate(viewport.panX, viewport.panY);
    ctx.scale(viewport.scale, viewport.scale);
  }
  ctx.globalAlpha = opacity;
  ctx.drawImage(image, offsetX, offsetY, drawWidth, drawHeight);
  ctx.restore();
}
