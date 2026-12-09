import {
  DEFAULT_PART_TRANSFORM,
  MAX_PAGE_PARTS,
  MAX_PART_SCALE,
  MIN_PART_SCALE,
} from "@/constants/drawing";
import type {
  PageDrawingPart,
  PagePartTransform,
  Stroke,
} from "@/types/drawing";

export const CANONICAL_STAGE_WIDTH = 3;
export const CANONICAL_STAGE_HEIGHT = 4;
export const MIN_PART_PLAYBACK_MS = 250;
export const INK_CENTER_MARGIN = 0.06;

const MIN_LOCAL_BOX_WIDTH = 0.18;
const MIN_LOCAL_BOX_HEIGHT = 0.14;
const SNAP_THRESHOLD_RAD = (4 * Math.PI) / 180;
const SNAP_ANGLES = [
  -Math.PI,
  -Math.PI / 2,
  0,
  Math.PI / 2,
  Math.PI,
];

export interface StagePoint {
  x: number;
  y: number;
}

export interface StrokeTimeBounds {
  hasPoints: boolean;
  firstStrokeTimeMs: number;
  lastStrokeTimeMs: number;
  activeDurationMs: number;
}

export interface PartLocalBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  centerX: number;
  centerY: number;
  width: number;
  height: number;
}

export interface PartOverlayGeometry {
  inkCenter: StagePoint;
  halfWidth: number;
  halfHeight: number;
  rotation: number;
  deleteHandle: StagePoint;
  scaleHandle: StagePoint;
  rotateHandle: StagePoint;
}

export interface PartPlaybackEntry {
  part: PageDrawingPart;
  hasPoints: boolean;
  firstStrokeTimeMs: number;
  lastStrokeTimeMs: number;
  durationMs: number;
  timelineStartMs: number;
  timelineEndMs: number;
}

export interface PagePlaybackTimeline {
  hasPoints: boolean;
  totalDurationMs: number;
  entries: PartPlaybackEntry[];
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

/**
 * パーツ用のユニーク ID を生成する。
 */
export function createPartId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `part-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * ラジアン角を [-π, π] に正規化する。
 */
export function normalizeRotation(rad: number): number {
  if (!Number.isFinite(rad)) return 0;
  let angle = rad % (Math.PI * 2);
  if (angle > Math.PI) angle -= Math.PI * 2;
  if (angle <= -Math.PI) angle += Math.PI * 2;
  return angle;
}

/**
 * 0° / ±90° / 180° 付近で軽くスナップした角度を返す（回転ハンドル操作用）。
 */
export function snapRotation(
  rad: number,
  thresholdRad = SNAP_THRESHOLD_RAD,
): number {
  const normalized = normalizeRotation(rad);
  for (const target of SNAP_ANGLES) {
    if (Math.abs(normalized - target) <= thresholdRad) {
      return target === -Math.PI ? Math.PI : target;
    }
  }
  return normalized;
}

/**
 * ストローク配列全体から最初・最後の有効ポイント時刻と実描画時間を算出する。
 * 元の strokes データは書き換えない。
 */
export function getStrokeTimeBounds(strokes: Stroke[]): StrokeTimeBounds {
  let minT = Number.POSITIVE_INFINITY;
  let maxT = Number.NEGATIVE_INFINITY;

  for (const stroke of strokes) {
    for (const pt of stroke.points) {
      if (!Number.isFinite(pt.t)) continue;
      if (pt.t < minT) minT = pt.t;
      if (pt.t > maxT) maxT = pt.t;
    }
  }

  if (!Number.isFinite(minT) || !Number.isFinite(maxT)) {
    return {
      hasPoints: false,
      firstStrokeTimeMs: 0,
      lastStrokeTimeMs: 0,
      activeDurationMs: 0,
    };
  }

  const firstStrokeTimeMs = Math.max(0, minT);
  const lastStrokeTimeMs = Math.max(firstStrokeTimeMs, maxT);

  return {
    hasPoints: true,
    firstStrokeTimeMs,
    lastStrokeTimeMs,
    activeDurationMs: lastStrokeTimeMs - firstStrokeTimeMs,
  };
}

/**
 * パーツ内のストローク群から正規化ローカル座標 [0, 1] の外接矩形を算出する。
 */
export function getPartLocalBounds(strokes: Stroke[]): PartLocalBounds {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const stroke of strokes) {
    const padX = Math.max(stroke.sizeRatio / 2, 0.04);
    const padY = Math.max(
      (stroke.sizeRatio * CANONICAL_STAGE_WIDTH) / (CANONICAL_STAGE_HEIGHT * 2),
      0.03,
    );

    for (const pt of stroke.points) {
      if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) continue;
      minX = Math.min(minX, pt.x - padX);
      minY = Math.min(minY, pt.y - padY);
      maxX = Math.max(maxX, pt.x + padX);
      maxY = Math.max(maxY, pt.y + padY);
    }
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
    const halfW = MIN_LOCAL_BOX_WIDTH / 2;
    const halfH = MIN_LOCAL_BOX_HEIGHT / 2;
    return {
      minX: 0.5 - halfW,
      minY: 0.5 - halfH,
      maxX: 0.5 + halfW,
      maxY: 0.5 + halfH,
      centerX: 0.5,
      centerY: 0.5,
      width: MIN_LOCAL_BOX_WIDTH,
      height: MIN_LOCAL_BOX_HEIGHT,
    };
  }

  let safeMinX = clamp(minX, 0, 1);
  let safeMaxX = clamp(maxX, 0, 1);
  let safeMinY = clamp(minY, 0, 1);
  let safeMaxY = clamp(maxY, 0, 1);

  const rawWidth = safeMaxX - safeMinX;
  const rawHeight = safeMaxY - safeMinY;
  const rawCenterX = (safeMinX + safeMaxX) / 2;
  const rawCenterY = (safeMinY + safeMaxY) / 2;

  if (rawWidth < MIN_LOCAL_BOX_WIDTH) {
    const half = MIN_LOCAL_BOX_WIDTH / 2;
    safeMinX = clamp(rawCenterX - half, 0, 1 - MIN_LOCAL_BOX_WIDTH);
    safeMaxX = safeMinX + MIN_LOCAL_BOX_WIDTH;
  }

  if (rawHeight < MIN_LOCAL_BOX_HEIGHT) {
    const half = MIN_LOCAL_BOX_HEIGHT / 2;
    safeMinY = clamp(rawCenterY - half, 0, 1 - MIN_LOCAL_BOX_HEIGHT);
    safeMaxY = safeMinY + MIN_LOCAL_BOX_HEIGHT;
  }

  return {
    minX: safeMinX,
    minY: safeMinY,
    maxX: safeMaxX,
    maxY: safeMaxY,
    centerX: (safeMinX + safeMaxX) / 2,
    centerY: (safeMinY + safeMaxY) / 2,
    width: safeMaxX - safeMinX,
    height: safeMaxY - safeMinY,
  };
}

/**
 * パーツ内の正規化座標 (nx, ny) をステージ上のピクセル座標へ変換する。
 */
export function localToStagePoint(
  nx: number,
  ny: number,
  transform: PagePartTransform,
  width: number,
  height: number,
): StagePoint {
  const lx = (nx - 0.5) * width;
  const ly = (ny - 0.5) * height;
  const cos = Math.cos(transform.rotation);
  const sin = Math.sin(transform.rotation);

  const rx = (lx * cos - ly * sin) * transform.scale;
  const ry = (lx * sin + ly * cos) * transform.scale;

  return {
    x: transform.x * width + rx,
    y: transform.y * height + ry,
  };
}

/**
 * パーツのインク中心が台紙内（[0.06, 0.94]）に収まるよう位置とスケール・角度をクランプする。
 */
export function clampPartTransform(
  transform: PagePartTransform,
  localBounds: PartLocalBounds,
): PagePartTransform {
  const safeScale = Number.isFinite(transform.scale)
    ? clamp(transform.scale, MIN_PART_SCALE, MAX_PART_SCALE)
    : DEFAULT_PART_TRANSFORM.scale;
  const safeRotation = normalizeRotation(transform.rotation);
  const safeX = Number.isFinite(transform.x)
    ? transform.x
    : DEFAULT_PART_TRANSFORM.x;
  const safeY = Number.isFinite(transform.y)
    ? transform.y
    : DEFAULT_PART_TRANSFORM.y;

  const inkStage = localToStagePoint(
    localBounds.centerX,
    localBounds.centerY,
    { x: safeX, y: safeY, scale: safeScale, rotation: safeRotation },
    CANONICAL_STAGE_WIDTH,
    CANONICAL_STAGE_HEIGHT,
  );

  const inkNormX = inkStage.x / CANONICAL_STAGE_WIDTH;
  const inkNormY = inkStage.y / CANONICAL_STAGE_HEIGHT;

  const clampedInkX = clamp(
    inkNormX,
    INK_CENTER_MARGIN,
    1 - INK_CENTER_MARGIN,
  );
  const clampedInkY = clamp(
    inkNormY,
    INK_CENTER_MARGIN,
    1 - INK_CENTER_MARGIN,
  );

  return {
    x: round4(safeX + (clampedInkX - inkNormX)),
    y: round4(safeY + (clampedInkY - inkNormY)),
    scale: round4(safeScale),
    rotation: round4(safeRotation),
  };
}

/**
 * 指定したアンカー座標（ステージ px）を中心に拡大縮小・回転・平行移動した変換値を算出する。
 */
export function applyTransformAroundAnchor(
  current: PagePartTransform,
  anchorPrev: StagePoint,
  anchorCurr: StagePoint,
  scaleFactor: number,
  rotationDelta: number,
  width: number,
  height: number,
  localBounds: PartLocalBounds,
): PagePartTransform {
  const safeWidth = width > 0 ? width : 1;
  const safeHeight = height > 0 ? height : 1;
  const safeCurrentScale =
    Number.isFinite(current.scale) && current.scale > 0 ? current.scale : 1;
  const safeScaleFactor =
    Number.isFinite(scaleFactor) && scaleFactor > 0 ? scaleFactor : 1;
  const nextScale = clamp(
    safeCurrentScale * safeScaleFactor,
    MIN_PART_SCALE,
    MAX_PART_SCALE,
  );
  const actualFactor = nextScale / safeCurrentScale;
  const safeDeltaRot = Number.isFinite(rotationDelta) ? rotationDelta : 0;

  const originX = current.x * safeWidth;
  const originY = current.y * safeHeight;
  const dx = originX - anchorPrev.x;
  const dy = originY - anchorPrev.y;

  const cos = Math.cos(safeDeltaRot);
  const sin = Math.sin(safeDeltaRot);

  const nextOriginX = anchorCurr.x + (dx * cos - dy * sin) * actualFactor;
  const nextOriginY = anchorCurr.y + (dx * sin + dy * cos) * actualFactor;

  return clampPartTransform(
    {
      x: nextOriginX / safeWidth,
      y: nextOriginY / safeHeight,
      scale: nextScale,
      rotation: normalizeRotation(current.rotation + safeDeltaRot),
    },
    localBounds,
  );
}

const EXTRA_PART_TARGETS: StagePoint[] = [
  { x: 0.56, y: 0.54 },
  { x: 0.44, y: 0.54 },
  { x: 0.56, y: 0.44 },
  { x: 0.44, y: 0.44 },
];

/**
 * 新しく描き終えたパーツの初期配置を算出する。
 * 1枚目は等倍・中央（恒等変換）、2〜5枚目は重なりを見分けやすいよう軽くずらし・縮小して配置する。
 */
export function createInitialPartTransform(
  strokes: Stroke[],
  existingPartCount: number,
): PagePartTransform {
  if (existingPartCount <= 0) {
    return { ...DEFAULT_PART_TRANSFORM };
  }

  const bounds = getPartLocalBounds(strokes);
  const scale = Math.max(bounds.width, bounds.height) > 0.55 ? 0.72 : 1;
  const target =
    EXTRA_PART_TARGETS[(existingPartCount - 1) % EXTRA_PART_TARGETS.length];

  const rawX = target.x - (bounds.centerX - 0.5) * scale;
  const rawY = target.y - (bounds.centerY - 0.5) * scale;

  return clampPartTransform(
    {
      x: rawX,
      y: rawY,
      scale,
      rotation: 0,
    },
    bounds,
  );
}

/**
 * 選択パーツの枠と操作ハンドル（削除・拡大縮小・回転）のステージ座標を算出する。
 */
export function getPartOverlayGeometry(
  part: PageDrawingPart,
  width: number,
  height: number,
): PartOverlayGeometry {
  const safeWidth = width > 0 ? width : 1;
  const safeHeight = height > 0 ? height : 1;
  const bounds = getPartLocalBounds(part.strokes);
  const inkCenter = localToStagePoint(
    bounds.centerX,
    bounds.centerY,
    part.transform,
    safeWidth,
    safeHeight,
  );

  const halfWidth = Math.max(
    32,
    (bounds.width * safeWidth * part.transform.scale) / 2,
  );
  const halfHeight = Math.max(
    32,
    (bounds.height * safeHeight * part.transform.scale) / 2,
  );
  const rotation = part.transform.rotation;
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);

  const minHandleX = 16;
  const maxHandleX = Math.max(16, safeWidth - 16);
  const minHandleY = 16;
  const maxHandleY = Math.max(16, safeHeight - 16);

  const projectCorner = (lx: number, ly: number): StagePoint => {
    const sx = inkCenter.x + (lx * cos - ly * sin);
    const sy = inkCenter.y + (lx * sin + ly * cos);
    return {
      x: clamp(sx, minHandleX, maxHandleX),
      y: clamp(sy, minHandleY, maxHandleY),
    };
  };

  return {
    inkCenter,
    halfWidth,
    halfHeight,
    rotation,
    deleteHandle: projectCorner(halfWidth, -halfHeight),
    scaleHandle: projectCorner(halfWidth, halfHeight),
    rotateHandle: projectCorner(-halfWidth, halfHeight),
  };
}

/**
 * ステージ上のポインター座標にヒットする最前面のパーツ ID を返す。
 */
export function hitTestParts(
  parts: PageDrawingPart[],
  stageX: number,
  stageY: number,
  width: number,
  height: number,
): string | null {
  const safeWidth = width > 0 ? width : 1;
  const safeHeight = height > 0 ? height : 1;

  for (let i = parts.length - 1; i >= 0; i -= 1) {
    const part = parts[i];
    const bounds = getPartLocalBounds(part.strokes);
    const inkCenter = localToStagePoint(
      bounds.centerX,
      bounds.centerY,
      part.transform,
      safeWidth,
      safeHeight,
    );
    const halfWidth = Math.max(
      32,
      (bounds.width * safeWidth * part.transform.scale) / 2,
    );
    const halfHeight = Math.max(
      32,
      (bounds.height * safeHeight * part.transform.scale) / 2,
    );

    const dx = stageX - inkCenter.x;
    const dy = stageY - inkCenter.y;
    const cos = Math.cos(part.transform.rotation);
    const sin = Math.sin(part.transform.rotation);

    const rx = dx * cos + dy * sin;
    const ry = -dx * sin + dy * cos;

    if (Math.abs(rx) <= halfWidth + 14 && Math.abs(ry) <= halfHeight + 14) {
      return part.id;
    }
  }

  return null;
}

/**
 * パーツ配列または後方互換用の strokes 配列から正規化済みパーツ配列を得る。
 */
export function normalizePageParts(
  parts?: PageDrawingPart[] | null,
  fallbackStrokes?: Stroke[] | null,
): PageDrawingPart[] {
  if (parts && parts.length > 0) {
    return parts.slice(0, MAX_PAGE_PARTS);
  }
  if (fallbackStrokes && fallbackStrokes.length > 0) {
    return [
      {
        id: "legacy-part-1",
        strokes: fallbackStrokes,
        transform: { ...DEFAULT_PART_TRANSFORM },
      },
    ];
  }
  return [];
}

/**
 * 全パーツのストロークを順番に連結した配列を返す（画数カウント・互換用）。
 */
export function flattenPagePartStrokes(parts: PageDrawingPart[]): Stroke[] {
  const combined: Stroke[] = [];
  for (const part of parts) {
    for (const stroke of part.strokes) {
      combined.push(stroke);
    }
  }
  return combined;
}

/**
 * 全パーツを同時に軌跡再生するためのタイムラインを構築する。
 * 各パーツの冒頭空白をカットした上で開始時刻を 0 に揃え、最長パーツの終了時刻を全体長とする。
 */
export function buildPartPlaybackTimeline(
  parts: PageDrawingPart[],
): PagePlaybackTimeline {
  const entries: PartPlaybackEntry[] = [];
  let maxDurationMs = 0;
  let hasAnyPoints = false;

  for (const part of parts) {
    const bounds = getStrokeTimeBounds(part.strokes);
    if (!bounds.hasPoints) {
      entries.push({
        part,
        hasPoints: false,
        firstStrokeTimeMs: 0,
        lastStrokeTimeMs: 0,
        durationMs: 0,
        timelineStartMs: 0,
        timelineEndMs: 0,
      });
      continue;
    }

    hasAnyPoints = true;
    const durationMs = Math.max(
      MIN_PART_PLAYBACK_MS,
      bounds.activeDurationMs,
    );
    maxDurationMs = Math.max(maxDurationMs, durationMs);

    entries.push({
      part,
      hasPoints: true,
      firstStrokeTimeMs: bounds.firstStrokeTimeMs,
      lastStrokeTimeMs: bounds.lastStrokeTimeMs,
      durationMs,
      timelineStartMs: 0,
      timelineEndMs: durationMs,
    });
  }

  return {
    hasPoints: hasAnyPoints,
    totalDurationMs: maxDurationMs,
    entries,
  };
}

/**
 * タイムライン上の現在時刻から、該当パーツの描画時刻を解決する。
 * - null: まだ描き始めていないパーツ（非表示）
 * - undefined: 描き終えたパーツ（全ストローク表示）
 * - number: 途中描画中のローカル経過ミリ秒
 */
export function resolvePartMaxTimeMs(
  entry: PartPlaybackEntry,
  timelineTimeMs?: number,
): number | null | undefined {
  if (timelineTimeMs === undefined || !Number.isFinite(timelineTimeMs)) {
    return undefined;
  }
  if (!entry.hasPoints) return null;
  if (timelineTimeMs < entry.timelineStartMs) return null;
  if (timelineTimeMs >= entry.timelineEndMs) return undefined;

  const localElapsed = timelineTimeMs - entry.timelineStartMs;
  return Math.min(
    entry.lastStrokeTimeMs,
    entry.firstStrokeTimeMs + localElapsed,
  );
}
