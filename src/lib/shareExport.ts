import { drawPageParts } from "@/lib/canvasRenderer";
import {
  buildPartPlaybackTimeline,
  normalizePageParts,
} from "@/lib/pageParts";
import type { PageDrawingPart, PlaybackSpeed, Stroke } from "@/types/drawing";

export interface ShareCanvasMeta {
  authorName?: string;
  roomName?: string;
}

export interface GeneratedShareAsset {
  file: File;
  blob: Blob;
  mimeType: string;
  extension: "png" | "mp4" | "webm";
  formatLabel: string;
  width: number;
  height: number;
  durationMs?: number;
}

export interface VideoRecordingSupport {
  supported: boolean;
  mimeType: string | null;
  shareMimeType: string;
  extension: "mp4" | "webm";
  formatLabel: string;
  reason?: string;
}

export type NativeShareOutcome =
  | { status: "shared" }
  | { status: "cancelled" }
  | { status: "unsupported"; message: string }
  | { status: "failed"; message: string };

export type ShareExportErrorCode =
  | "EMPTY_STROKES"
  | "CANVAS_UNAVAILABLE"
  | "UNSUPPORTED"
  | "RECORDING_FAILED"
  | "ABORTED";

export class ShareExportError extends Error {
  readonly code: ShareExportErrorCode;

  constructor(code: ShareExportErrorCode, message: string) {
    super(message);
    this.name = "ShareExportError";
    this.code = code;
  }
}

type CaptureStreamCanvas = Omit<HTMLCanvasElement, "captureStream"> & {
  captureStream?: (frameRequestRate?: number) => MediaStream;
};

interface VideoMimeCandidate {
  mimeType: string;
  shareMimeType: string;
  extension: "mp4" | "webm";
  formatLabel: string;
}

const PNG_EXPORT_WIDTH = 900;
const PNG_EXPORT_HEIGHT = 1200;
const VIDEO_EXPORT_WIDTH = 720;
const VIDEO_EXPORT_HEIGHT = 960;
const VIDEO_EXPORT_FPS = 30;
const MIN_VIDEO_TIMELINE_MS = 600;
const VIDEO_END_HOLD_MS = 900;

const VIDEO_MIME_CANDIDATES: VideoMimeCandidate[] = [
  {
    mimeType: "video/mp4;codecs=avc1.42E01E",
    shareMimeType: "video/mp4",
    extension: "mp4",
    formatLabel: "MP4",
  },
  {
    mimeType: "video/mp4;codecs=avc1",
    shareMimeType: "video/mp4",
    extension: "mp4",
    formatLabel: "MP4",
  },
  {
    mimeType: "video/mp4",
    shareMimeType: "video/mp4",
    extension: "mp4",
    formatLabel: "MP4",
  },
  {
    mimeType: "video/webm;codecs=vp9",
    shareMimeType: "video/webm",
    extension: "webm",
    formatLabel: "WebM",
  },
  {
    mimeType: "video/webm;codecs=vp8",
    shareMimeType: "video/webm",
    extension: "webm",
    formatLabel: "WebM",
  },
  {
    mimeType: "video/webm",
    shareMimeType: "video/webm",
    extension: "webm",
    formatLabel: "WebM",
  },
];

function createExportFileName(extension: "png" | "mp4" | "webm"): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const hh = String(now.getHours()).padStart(2, "0");
  const mi = String(now.getMinutes()).padStart(2, "0");
  const ss = String(now.getSeconds()).padStart(2, "0");
  return `rakugaki-${yyyy}${mm}${dd}-${hh}${mi}${ss}.${extension}`;
}

function drawBookPagePath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  leftRadius: number,
  rightRadius: number,
): void {
  const rl = Math.max(0, Math.min(leftRadius, width / 2, height / 2));
  const rr = Math.max(0, Math.min(rightRadius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + rl, y);
  ctx.lineTo(x + width - rr, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + rr);
  ctx.lineTo(x + width, y + height - rr);
  ctx.quadraticCurveTo(x + width, y + height, x + width - rr, y + height);
  ctx.lineTo(x + rl, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - rl);
  ctx.lineTo(x, y + rl);
  ctx.quadraticCurveTo(x, y, x + rl, y);
  ctx.closePath();
}

function truncateTextToWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (maxWidth <= 0) return "";
  if (ctx.measureText(text).width <= maxWidth) return text;

  const ellipsis = "…";
  let trimmed = text;
  while (trimmed.length > 0) {
    trimmed = trimmed.slice(0, -1);
    const candidate = `${trimmed}${ellipsis}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      return candidate;
    }
  }
  return ellipsis;
}

/**
 * シェア用PNG・軌跡動画の1フレームを開いた本のページ（3:4比率維持）で描画する。
 */
export function drawShareFrame(
  ctx: CanvasRenderingContext2D,
  strokes: Stroke[],
  width: number,
  height: number,
  meta: ShareCanvasMeta,
  maxTimeMs?: number,
  parts?: PageDrawingPart[],
): void {
  // 紙面背景と控えめなドット方眼
  ctx.fillStyle = "#FAF6F0";
  ctx.fillRect(0, 0, width, height);

  const scaleFactor = width / 600;
  const dotSpacing = 20 * scaleFactor;
  const dotRadius = Math.max(0.8, 1 * scaleFactor);
  ctx.fillStyle = "rgba(168, 148, 124, 0.16)";
  for (let y = dotSpacing / 2; y < height; y += dotSpacing) {
    for (let x = dotSpacing / 2; x < width; x += dotSpacing) {
      ctx.beginPath();
      ctx.arc(x, y, dotRadius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 3:4のアスペクト比を維持した開いた本のページ領域
  const artWidth = width * 0.82;
  const artHeight = artWidth * (4 / 3);
  const cardX = (width - artWidth) / 2;
  const cardY = height * 0.05;
  const leftRadius = Math.max(4, width * 0.005);
  const rightRadius = Math.max(14, width * 0.02);

  // 下に重なるページの厚み（2層）
  const stackOffset2 = Math.max(6, width * 0.01);
  drawBookPagePath(
    ctx,
    cardX + stackOffset2,
    cardY + stackOffset2 * 0.65,
    artWidth,
    artHeight,
    leftRadius,
    rightRadius,
  );
  ctx.fillStyle = "#F1E8DA";
  ctx.fill();
  ctx.strokeStyle = "rgba(198, 182, 162, 0.45)";
  ctx.lineWidth = Math.max(1, width * 0.0015);
  ctx.stroke();

  const stackOffset1 = Math.max(3, width * 0.005);
  drawBookPagePath(
    ctx,
    cardX + stackOffset1,
    cardY + stackOffset1 * 0.65,
    artWidth,
    artHeight,
    leftRadius,
    rightRadius,
  );
  ctx.fillStyle = "#F7F1E6";
  ctx.fill();
  ctx.strokeStyle = "rgba(206, 191, 171, 0.6)";
  ctx.lineWidth = Math.max(1, width * 0.0015);
  ctx.stroke();

  // 最前面ページ本体と柔らかな接地影
  ctx.save();
  ctx.shadowColor = "rgba(61, 53, 46, 0.12)";
  ctx.shadowBlur = Math.max(12, width * 0.022);
  ctx.shadowOffsetY = Math.max(4, width * 0.006);
  drawBookPagePath(
    ctx,
    cardX,
    cardY,
    artWidth,
    artHeight,
    leftRadius,
    rightRadius,
  );
  ctx.fillStyle = "#FFFDF8";
  ctx.fill();
  ctx.restore();

  // 左綴じ側の自然な陰影と折り筋ハイライト
  ctx.save();
  drawBookPagePath(
    ctx,
    cardX,
    cardY,
    artWidth,
    artHeight,
    leftRadius,
    rightRadius,
  );
  ctx.clip();

  const gutterGradient = ctx.createLinearGradient(
    cardX,
    cardY,
    cardX + artWidth,
    cardY,
  );
  gutterGradient.addColorStop(0, "rgba(112, 93, 72, 0.12)");
  gutterGradient.addColorStop(0.03, "rgba(132, 111, 88, 0.06)");
  gutterGradient.addColorStop(0.11, "rgba(255, 255, 255, 0)");
  gutterGradient.addColorStop(0.16, "rgba(255, 255, 255, 0.22)");
  gutterGradient.addColorStop(0.32, "rgba(255, 255, 255, 0)");
  gutterGradient.addColorStop(0.95, "rgba(244, 236, 224, 0.14)");
  gutterGradient.addColorStop(1, "rgba(186, 168, 145, 0.1)");
  ctx.fillStyle = gutterGradient;
  ctx.fillRect(cardX, cardY, artWidth, artHeight);

  const creaseX = cardX + Math.max(8, artWidth * 0.014);
  ctx.fillStyle = "rgba(128, 108, 86, 0.065)";
  ctx.fillRect(creaseX, cardY, Math.max(1, width * 0.0015), artHeight);
  ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
  ctx.fillRect(
    creaseX + Math.max(1, width * 0.0015),
    cardY,
    Math.max(1, width * 0.0015),
    artHeight,
  );
  ctx.restore();

  drawBookPagePath(
    ctx,
    cardX,
    cardY,
    artWidth,
    artHeight,
    leftRadius,
    rightRadius,
  );
  ctx.strokeStyle = "rgba(206, 191, 171, 0.8)";
  ctx.lineWidth = Math.max(1.2, width * 0.0018);
  ctx.stroke();

  // ストローク描画（複数パーツ配置または旧1枚データをそのまま使用）
  const effectiveParts = normalizePageParts(parts, strokes);
  ctx.save();
  drawBookPagePath(
    ctx,
    cardX,
    cardY,
    artWidth,
    artHeight,
    leftRadius,
    rightRadius,
  );
  ctx.clip();
  ctx.translate(cardX, cardY);
  drawPageParts(ctx, effectiveParts, artWidth, artHeight, maxTimeMs);
  ctx.restore();

  // 下部余白の控えめなキャプション
  const footerTop = cardY + artHeight;
  const footerY = footerTop + (height - footerTop) / 2;
  const fontSize = Math.max(14, Math.round(width * 0.025));
  const cleanAuthor = meta.authorName?.trim();
  const leftLabel = cleanAuthor ? `by ${cleanAuthor}` : "20秒のらくがき";
  const rightLabel = meta.roomName?.trim() || "らくがきタイマー";

  ctx.save();
  ctx.font = `700 ${fontSize}px "Hiragino Maru Gothic ProN", "Yu Gothic", sans-serif`;
  ctx.fillStyle = "#7A6D60";
  ctx.textBaseline = "middle";

  const leftText = truncateTextToWidth(ctx, leftLabel, artWidth * 0.48);
  const rightText = truncateTextToWidth(ctx, rightLabel, artWidth * 0.46);

  ctx.textAlign = "left";
  ctx.fillText(leftText, cardX + 4, footerY);

  ctx.textAlign = "right";
  ctx.fillText(rightText, cardX + artWidth - 4, footerY);
  ctx.restore();
}

/**
 * ストロークから余白・紙面背景付きの完成画像（PNG）ファイルを生成する。
 */
export async function generateSharePng(
  strokes: Stroke[],
  meta: ShareCanvasMeta = {},
  options?: { parts?: PageDrawingPart[] },
): Promise<GeneratedShareAsset> {
  const effectiveParts = normalizePageParts(options?.parts, strokes);
  if (effectiveParts.length === 0) {
    throw new ShareExportError(
      "EMPTY_STROKES",
      "線がないため画像を生成できません。",
    );
  }
  if (typeof document === "undefined") {
    throw new ShareExportError(
      "CANVAS_UNAVAILABLE",
      "ブラウザ環境でのみ画像を生成できます。",
    );
  }

  const canvas = document.createElement("canvas");
  canvas.width = PNG_EXPORT_WIDTH;
  canvas.height = PNG_EXPORT_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new ShareExportError(
      "CANVAS_UNAVAILABLE",
      "画像描画用キャンバスの初期化に失敗しました。",
    );
  }

  drawShareFrame(
    ctx,
    strokes,
    PNG_EXPORT_WIDTH,
    PNG_EXPORT_HEIGHT,
    meta,
    undefined,
    effectiveParts,
  );

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result && result.size > 0) {
          resolve(result);
        } else {
          reject(
            new ShareExportError(
              "CANVAS_UNAVAILABLE",
              "PNG画像の書き出しに失敗しました。",
            ),
          );
        }
      },
      "image/png",
      1,
    );
  });

  const file = new File([blob], createExportFileName("png"), {
    type: "image/png",
  });

  return {
    file,
    blob,
    mimeType: "image/png",
    extension: "png",
    formatLabel: "PNG",
    width: PNG_EXPORT_WIDTH,
    height: PNG_EXPORT_HEIGHT,
  };
}

/**
 * 現在のブラウザが軌跡動画の録画（captureStream + MediaRecorder）に対応しているかと
 * 優先使用する MIME タイプを段階的に判定する。
 */
export function getVideoRecordingSupport(): VideoRecordingSupport {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return {
      supported: false,
      mimeType: null,
      shareMimeType: "video/webm",
      extension: "webm",
      formatLabel: "動画",
      reason: "ブラウザ環境でのみ軌跡動画を作成できます。",
    };
  }

  if (typeof MediaRecorder === "undefined") {
    return {
      supported: false,
      mimeType: null,
      shareMimeType: "video/webm",
      extension: "webm",
      formatLabel: "動画",
      reason:
        "このブラウザは動画録画機能（MediaRecorder）に対応していません。完成画像（PNG）でのシェアをご利用ください。",
    };
  }

  const hasCaptureStream =
    typeof (HTMLCanvasElement.prototype as CaptureStreamCanvas)
      .captureStream === "function";

  if (!hasCaptureStream) {
    return {
      supported: false,
      mimeType: null,
      shareMimeType: "video/webm",
      extension: "webm",
      formatLabel: "動画",
      reason:
        "このブラウザはキャンバス動画の録画（captureStream）に対応していません。完成画像（PNG）でのシェアをご利用ください。",
    };
  }

  if (typeof MediaRecorder.isTypeSupported === "function") {
    for (const candidate of VIDEO_MIME_CANDIDATES) {
      try {
        if (MediaRecorder.isTypeSupported(candidate.mimeType)) {
          return {
            supported: true,
            mimeType: candidate.mimeType,
            shareMimeType: candidate.shareMimeType,
            extension: candidate.extension,
            formatLabel: candidate.formatLabel,
          };
        }
      } catch {
        // 一部の環境で例外が出る場合は次の候補へ進む
      }
    }
  }

  return {
    supported: true,
    mimeType: null,
    shareMimeType: "video/webm",
    extension: "webm",
    formatLabel: "動画",
  };
}

function normalizeVideoMimeType(rawMime: string, fallbackMime: string): string {
  const base = rawMime.split(";")[0]?.trim().toLowerCase();
  if (base && base.startsWith("video/")) {
    return base;
  }
  return fallbackMime;
}

/**
 * 描き始めまでの冒頭空白時間をカットした軌跡再生をオフスクリーンキャンバスで録画し、
 * 共有・保存可能な動画ファイル（File）を生成する。
 */
export async function recordStrokeReplayVideo(
  strokes: Stroke[],
  options?: {
    parts?: PageDrawingPart[];
    meta?: ShareCanvasMeta;
    speed?: PlaybackSpeed;
    signal?: AbortSignal;
    onProgress?: (progress: number) => void;
  },
): Promise<GeneratedShareAsset> {
  const effectiveParts = normalizePageParts(options?.parts, strokes);
  if (effectiveParts.length === 0) {
    throw new ShareExportError(
      "EMPTY_STROKES",
      "線がないため軌跡動画を生成できません。",
    );
  }

  const timeline = buildPartPlaybackTimeline(effectiveParts);
  if (!timeline.hasPoints) {
    throw new ShareExportError(
      "EMPTY_STROKES",
      "有効な描画データがないため軌跡動画を生成できません。",
    );
  }

  const support = getVideoRecordingSupport();
  if (!support.supported) {
    throw new ShareExportError(
      "UNSUPPORTED",
      support.reason ?? "このブラウザは軌跡動画の録画に対応していません。",
    );
  }

  const signal = options?.signal;
  if (signal?.aborted) {
    throw new ShareExportError("ABORTED", "動画の作成をキャンセルしました。");
  }

  const speed: PlaybackSpeed = options?.speed ?? 2;
  const meta = options?.meta ?? {};
  const activeTimelineMs = Math.max(
    MIN_VIDEO_TIMELINE_MS,
    timeline.totalDurationMs,
  );
  const animationRealMs = activeTimelineMs / speed;
  const totalRealMs = animationRealMs + VIDEO_END_HOLD_MS;

  const canvas = document.createElement("canvas") as CaptureStreamCanvas;
  canvas.width = VIDEO_EXPORT_WIDTH;
  canvas.height = VIDEO_EXPORT_HEIGHT;
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.position = "fixed";
  canvas.style.left = "-9999px";
  canvas.style.top = "-9999px";
  canvas.style.width = "1px";
  canvas.style.height = "1px";
  canvas.style.opacity = "0";
  canvas.style.pointerEvents = "none";
  document.body.appendChild(canvas);

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    canvas.remove();
    throw new ShareExportError(
      "CANVAS_UNAVAILABLE",
      "動画録画用キャンバスの初期化に失敗しました。",
    );
  }

  // 録画開始前に冒頭空白カット後の最初のフレームを描画しておく
  drawShareFrame(
    ctx,
    strokes,
    VIDEO_EXPORT_WIDTH,
    VIDEO_EXPORT_HEIGHT,
    meta,
    0,
    effectiveParts,
  );

  let stream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  let rafId: number | null = null;

  const cleanupResources = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (stream) {
      for (const track of stream.getTracks()) {
        try {
          track.stop();
        } catch {
          // 既に停止済みのトラックは無視する
        }
      }
      stream = null;
    }
    if (canvas.parentNode) {
      canvas.parentNode.removeChild(canvas);
    }
  };

  try {
    if (typeof canvas.captureStream !== "function") {
      throw new ShareExportError(
        "UNSUPPORTED",
        "キャンバスからの動画ストリーム取得に対応していません。",
      );
    }

    stream = canvas.captureStream(VIDEO_EXPORT_FPS);

    try {
      recorder = support.mimeType
        ? new MediaRecorder(stream, {
            mimeType: support.mimeType,
            videoBitsPerSecond: 2_500_000,
          })
        : new MediaRecorder(stream, {
            videoBitsPerSecond: 2_500_000,
          });
    } catch {
      try {
        recorder = support.mimeType
          ? new MediaRecorder(stream, { mimeType: support.mimeType })
          : new MediaRecorder(stream);
      } catch {
        recorder = new MediaRecorder(stream);
      }
    }

    const activeRecorder = recorder;

    return await new Promise<GeneratedShareAsset>((resolve, reject) => {
      const chunks: Blob[] = [];
      let settled = false;
      let startRealMs: number | null = null;

      const handleAbort = () => {
        if (settled) return;
        settled = true;
        signal?.removeEventListener("abort", handleAbort);
        if (activeRecorder.state !== "inactive") {
          try {
            activeRecorder.stop();
          } catch {
            // 停止時の例外は無視する
          }
        }
        cleanupResources();
        reject(
          new ShareExportError("ABORTED", "動画の作成をキャンセルしました。"),
        );
      };

      signal?.addEventListener("abort", handleAbort, { once: true });

      activeRecorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          chunks.push(event.data);
        }
      };

      activeRecorder.onerror = () => {
        if (settled) return;
        settled = true;
        signal?.removeEventListener("abort", handleAbort);
        cleanupResources();
        reject(
          new ShareExportError(
            "RECORDING_FAILED",
            "軌跡動画の録画中にエラーが発生しました。完成画像（PNG）でのシェアをお試しください。",
          ),
        );
      };

      activeRecorder.onstop = () => {
        if (settled) return;
        settled = true;
        signal?.removeEventListener("abort", handleAbort);
        cleanupResources();

        const rawMime =
          activeRecorder.mimeType ||
          chunks.find((chunk) => chunk.type)?.type ||
          support.mimeType ||
          support.shareMimeType;
        const normalizedMime = normalizeVideoMimeType(
          rawMime,
          support.shareMimeType,
        );
        const extension: "mp4" | "webm" = normalizedMime.includes("mp4")
          ? "mp4"
          : "webm";
        const formatLabel = extension === "mp4" ? "MP4" : "WebM";
        const blob = new Blob(chunks, { type: normalizedMime });

        if (blob.size === 0) {
          reject(
            new ShareExportError(
              "RECORDING_FAILED",
              "動画データを生成できませんでした。完成画像（PNG）でのシェアをお試しください。",
            ),
          );
          return;
        }

        const file = new File([blob], createExportFileName(extension), {
          type: normalizedMime,
        });

        resolve({
          file,
          blob,
          mimeType: normalizedMime,
          extension,
          formatLabel,
          width: VIDEO_EXPORT_WIDTH,
          height: VIDEO_EXPORT_HEIGHT,
          durationMs: Math.round(totalRealMs),
        });
      };

      const renderLoop = (now: number) => {
        if (settled) return;
        if (signal?.aborted) {
          handleAbort();
          return;
        }

        if (startRealMs === null) {
          startRealMs = now;
        }

        const elapsedReal = Math.max(0, now - startRealMs);

        if (elapsedReal < animationRealMs) {
          const currentTimelineMs = Math.min(
            timeline.totalDurationMs,
            elapsedReal * speed,
          );
          drawShareFrame(
            ctx,
            strokes,
            VIDEO_EXPORT_WIDTH,
            VIDEO_EXPORT_HEIGHT,
            meta,
            currentTimelineMs,
            effectiveParts,
          );
          options?.onProgress?.(Math.min(0.98, elapsedReal / totalRealMs));
          rafId = requestAnimationFrame(renderLoop);
          return;
        }

        if (elapsedReal < totalRealMs) {
          drawShareFrame(
            ctx,
            strokes,
            VIDEO_EXPORT_WIDTH,
            VIDEO_EXPORT_HEIGHT,
            meta,
            undefined,
            effectiveParts,
          );
          options?.onProgress?.(Math.min(0.99, elapsedReal / totalRealMs));
          rafId = requestAnimationFrame(renderLoop);
          return;
        }

        drawShareFrame(
          ctx,
          strokes,
          VIDEO_EXPORT_WIDTH,
          VIDEO_EXPORT_HEIGHT,
          meta,
          undefined,
          effectiveParts,
        );
        options?.onProgress?.(1);
        rafId = null;

        if (activeRecorder.state !== "inactive") {
          try {
            activeRecorder.requestData();
          } catch {
            // Safari等で requestData が未対応でも stop() でフラッシュされる
          }
          try {
            activeRecorder.stop();
          } catch {
            if (!settled) {
              settled = true;
              signal?.removeEventListener("abort", handleAbort);
              cleanupResources();
              reject(
                new ShareExportError(
                  "RECORDING_FAILED",
                  "動画録画の終了処理に失敗しました。完成画像（PNG）でのシェアをお試しください。",
                ),
              );
            }
          }
        }
      };

      options?.onProgress?.(0);
      activeRecorder.start(200);
      rafId = requestAnimationFrame(renderLoop);
    });
  } catch (err) {
    cleanupResources();
    if (err instanceof ShareExportError) {
      throw err;
    }
    throw new ShareExportError(
      "RECORDING_FAILED",
      "軌跡動画の録画を開始できませんでした。完成画像（PNG）でのシェアをお試しください。",
    );
  }
}

/**
 * 共有用のURLを組み立てる。
 * roomCode と pageId が揃っている場合は対象ページを特定できるURL（?page=...）を返す。
 * 未投稿のフリーキャンバス（roomCode なし）では空文字を返し、絵を含まないURLの誤コピーを防ぐ。
 */
export function buildShareUrl(roomCode?: string, pageId?: string): string {
  if (typeof window === "undefined") return "";
  const cleanRoomCode = roomCode?.trim();
  if (!cleanRoomCode) return "";

  const baseUrl = `${window.location.origin}/room/${encodeURIComponent(cleanRoomCode)}`;
  const cleanPageId = pageId?.trim();
  if (cleanPageId) {
    return `${baseUrl}?page=${encodeURIComponent(cleanPageId)}`;
  }
  return baseUrl;
}

/**
 * X（旧Twitter）の投稿画面（Web Intent）URLを組み立てる。
 */
export function buildXIntentUrl(params: {
  text?: string;
  url?: string;
  hashtags?: string[];
}): string {
  const query = new URLSearchParams();
  if (params.text?.trim()) {
    query.set("text", params.text.trim());
  }
  if (params.url?.trim()) {
    query.set("url", params.url.trim());
  }
  if (params.hashtags && params.hashtags.length > 0) {
    query.set("hashtags", params.hashtags.join(","));
  }
  const qs = query.toString();
  return qs
    ? `https://x.com/intent/tweet?${qs}`
    : "https://x.com/intent/tweet";
}

/**
 * navigator.canShare で受け入れられる最小限の ShareData を段階的に判定して返す。
 */
export function resolveNativeShareData(
  file: File,
  meta?: { title?: string; text?: string; url?: string },
): ShareData | null {
  if (typeof navigator === "undefined") return null;
  if (typeof navigator.share !== "function") return null;
  if (typeof navigator.canShare !== "function") return null;

  const candidates: ShareData[] = [
    {
      files: [file],
      ...(meta?.title ? { title: meta.title } : {}),
      ...(meta?.text ? { text: meta.text } : {}),
      ...(meta?.url ? { url: meta.url } : {}),
    },
    {
      files: [file],
      ...(meta?.title ? { title: meta.title } : {}),
      ...(meta?.text ? { text: meta.text } : {}),
    },
    {
      files: [file],
    },
  ];

  for (const data of candidates) {
    try {
      if (navigator.canShare(data)) {
        return data;
      }
    } catch {
      // 次の最小ペイロード候補を試す
    }
  }

  return null;
}

/**
 * ファイルをネイティブ共有シート（navigator.share）で共有可能か判定する。
 */
export function canNativeShareFile(
  file: File,
  meta?: { title?: string; text?: string; url?: string },
): boolean {
  return resolveNativeShareData(file, meta) !== null;
}

/**
 * Web Share API（navigator.share）でファイルを共有する。
 */
export async function shareFileNatively(
  file: File,
  meta?: { title?: string; text?: string; url?: string },
): Promise<NativeShareOutcome> {
  const shareData = resolveNativeShareData(file, meta);
  if (!shareData) {
    return {
      status: "unsupported",
      message:
        "お使いのブラウザはファイルの直接シェアに対応していません。端末に保存してSNSから投稿してください。",
    };
  }

  try {
    await navigator.share(shareData);
    return { status: "shared" };
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return { status: "cancelled" };
    }
    return {
      status: "failed",
      message:
        "共有シートを開けませんでした。ファイルを保存してSNSへ投稿してお試しください。",
    };
  }
}

/**
 * 生成した画像・動画ファイルを端末へダウンロード保存する。
 */
export function downloadShareFile(blob: Blob, filename: string): boolean {
  if (typeof document === "undefined") return false;
  try {
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename;
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
    }, 1000);
    return true;
  } catch {
    return false;
  }
}

/**
 * 共有用URLをクリップボードへコピーする。
 * Clipboard API が使えない環境（非HTTPS等）では textarea 選択によるフォールバックを試みる。
 */
export async function copyShareUrl(url: string): Promise<boolean> {
  if (!url || typeof navigator === "undefined") {
    return false;
  }

  if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    try {
      await navigator.clipboard.writeText(url);
      return true;
    } catch {
      // Clipboard API 失敗時はフォールバックへ進む
    }
  }

  if (typeof document === "undefined") {
    return false;
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = url;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    textarea.style.top = "-9999px";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, url.length);
    const copied = document.execCommand("copy");
    textarea.remove();
    return copied;
  } catch {
    return false;
  }
}
