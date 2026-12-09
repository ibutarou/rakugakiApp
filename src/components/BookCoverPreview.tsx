"use client";

import { useCallback, useEffect, useRef } from "react";
import {
  BOOK_COVER_HEX_PATTERN,
  type BookCoverStyle,
} from "@/constants/bookCover";
import { renderStrokes } from "@/lib/canvasRenderer";
import type { Stroke } from "@/types/drawing";

export interface BookCoverPreviewProps {
  title: string;
  coverColor?: string | null;
  coverStyle?: BookCoverStyle | null;
  coverStrokes?: Stroke[];
  pageCount: number;
  hasUnread?: boolean;
  hasLeaveAction?: boolean;
  hideStatusBadge?: boolean;
  interactive?: boolean;
}

export interface CoverVisualStyle {
  isDark: boolean;
  backgroundColor: string;
  backgroundImage: string;
  borderColor: string;
  spineBackground: string;
  creaseColor: string;
  titleColor: string;
  dividerColor: string;
  badgeBackground: string;
  badgeTextColor: string;
  unreadRingColor: string;
  scrimBackground: string;
  frameBorderColor: string;
  bandBackground: string;
  bandBorderColor: string;
  bandTextColor: string;
  linenOverlay: string;
  plateBackground: string;
}

function parseHexColor(
  raw: string | null | undefined,
): { r: number; g: number; b: number; hex: string } | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!BOOK_COVER_HEX_PATTERN.test(trimmed)) return null;

  const digits = trimmed.slice(1);
  const fullHex =
    digits.length === 3
      ? digits
          .split("")
          .map((ch) => ch + ch)
          .join("")
      : digits;

  const r = Number.parseInt(fullHex.slice(0, 2), 16);
  const g = Number.parseInt(fullHex.slice(2, 4), 16);
  const b = Number.parseInt(fullHex.slice(4, 6), 16);
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) {
    return null;
  }

  return { r, g, b, hex: `#${fullHex.toUpperCase()}` };
}

function toLinearChannel(channel: number): number {
  const c = channel / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function getRelativeLuminance(r: number, g: number, b: number): number {
  return (
    0.2126 * toLinearChannel(r) +
    0.7152 * toLinearChannel(g) +
    0.0722 * toLinearChannel(b)
  );
}

function mixRgb(
  r: number,
  g: number,
  b: number,
  targetR: number,
  targetG: number,
  targetB: number,
  ratio: number,
): string {
  const nr = Math.round(r + (targetR - r) * ratio);
  const ng = Math.round(g + (targetG - g) * ratio);
  const nb = Math.round(b + (targetB - b) * ratio);
  return `rgb(${nr}, ${ng}, ${nb})`;
}

export function resolveCoverVisualStyle(
  coverColor: string | null | undefined,
): CoverVisualStyle {
  const parsed = parseHexColor(coverColor);
  if (!parsed) {
    return {
      isDark: false,
      backgroundColor: "#FFFDF8",
      backgroundImage:
        "linear-gradient(145deg, rgba(255,253,249,0.96) 0%, rgba(250,244,234,0.94) 58%, rgba(242,233,218,0.96) 100%)",
      borderColor: "#DFD2BE",
      spineBackground:
        "linear-gradient(90deg, rgba(138,118,96,0.22) 0%, rgba(160,139,116,0.12) 72%, rgba(255,255,255,0) 100%)",
      creaseColor: "rgba(128, 108, 86, 0.16)",
      titleColor: "#3D352E",
      dividerColor: "rgba(122, 109, 96, 0.28)",
      badgeBackground: "rgba(239, 231, 218, 0.88)",
      badgeTextColor: "#6E6256",
      unreadRingColor: "rgba(255, 253, 248, 0.92)",
      scrimBackground:
        "linear-gradient(180deg, rgba(255,253,248,0) 0%, rgba(250,244,234,0.82) 38%, rgba(247,239,226,0.96) 100%)",
      frameBorderColor: "rgba(138, 118, 96, 0.25)",
      bandBackground: "rgba(255, 253, 249, 0.86)",
      bandBorderColor: "rgba(182, 166, 146, 0.45)",
      bandTextColor: "#3D352E",
      linenOverlay:
        "repeating-linear-gradient(0deg, rgba(138,118,96,0.035) 0 1px, transparent 1px 4px), repeating-linear-gradient(90deg, rgba(138,118,96,0.035) 0 1px, transparent 1px 4px)",
      plateBackground: "rgba(255, 253, 249, 0.78)",
    };
  }

  const { r, g, b, hex } = parsed;
  const luminance = getRelativeLuminance(r, g, b);
  const isDark = luminance < 0.36;

  return {
    isDark,
    backgroundColor: hex,
    backgroundImage: isDark
      ? "linear-gradient(145deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0) 48%, rgba(0,0,0,0.18) 100%)"
      : "linear-gradient(145deg, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0) 52%, rgba(61,53,46,0.07) 100%)",
    borderColor: mixRgb(r, g, b, 32, 26, 20, isDark ? 0.35 : 0.24),
    spineBackground: isDark
      ? "linear-gradient(90deg, rgba(0,0,0,0.34) 0%, rgba(0,0,0,0.16) 72%, rgba(255,255,255,0) 100%)"
      : "linear-gradient(90deg, rgba(61,53,46,0.22) 0%, rgba(61,53,46,0.1) 72%, rgba(255,255,255,0) 100%)",
    creaseColor: isDark ? "rgba(255,255,255,0.16)" : "rgba(61,53,46,0.16)",
    titleColor: isDark ? "#FFFDF8" : "#3D352E",
    dividerColor: isDark ? "rgba(255,253,248,0.28)" : "rgba(61,53,46,0.2)",
    badgeBackground: isDark
      ? "rgba(24, 20, 17, 0.42)"
      : "rgba(255, 253, 248, 0.78)",
    badgeTextColor: isDark ? "#F5EFE6" : "#5E5348",
    unreadRingColor: isDark ? "rgba(24, 20, 17, 0.65)" : "rgba(255, 253, 248, 0.9)",
    scrimBackground: isDark
      ? `linear-gradient(180deg, rgba(${r},${g},${b},0) 0%, rgba(${r},${g},${b},0.78) 40%, rgba(${r},${g},${b},0.94) 100%)`
      : `linear-gradient(180deg, rgba(${r},${g},${b},0) 0%, rgba(${r},${g},${b},0.8) 40%, rgba(${r},${g},${b},0.95) 100%)`,
    frameBorderColor: isDark
      ? "rgba(255, 253, 248, 0.28)"
      : "rgba(61, 53, 46, 0.18)",
    bandBackground: isDark
      ? "rgba(255, 253, 248, 0.9)"
      : "rgba(255, 253, 248, 0.78)",
    bandBorderColor: isDark
      ? "rgba(255, 253, 248, 0.35)"
      : "rgba(61, 53, 46, 0.14)",
    bandTextColor: "#3D352E",
    linenOverlay: isDark
      ? "repeating-linear-gradient(0deg, rgba(255,255,255,0.04) 0 1px, transparent 1px 4px), repeating-linear-gradient(90deg, rgba(255,255,255,0.04) 0 1px, transparent 1px 4px)"
      : "repeating-linear-gradient(0deg, rgba(61,53,46,0.035) 0 1px, transparent 1px 4px), repeating-linear-gradient(90deg, rgba(61,53,46,0.035) 0 1px, transparent 1px 4px)",
    plateBackground: isDark
      ? "rgba(255, 253, 248, 0.9)"
      : "rgba(255, 253, 248, 0.72)",
  };
}

interface CoverStrokeCanvasProps {
  strokes: Stroke[];
  isDarkCover: boolean;
}

/**
 * 表紙用に保存された割合座標（0.0〜1.0）と sizeRatio の手描きストロークを
 * 本カード（3:4）全体へ忠実に縮小描画する Canvas レイヤー。
 */
function CoverStrokeCanvas({ strokes, isDarkCover }: CoverStrokeCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sizeRef = useRef<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { width, height } = sizeRef.current;
    if (width <= 0 || height <= 0) return;

    renderStrokes(ctx, strokes, width, height);
  }, [strokes]);

  const drawRef = useRef(draw);
  useEffect(() => {
    drawRef.current = draw;
  }, [draw]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      const width = rect.width > 0 ? rect.width : 1;
      const height = rect.height > 0 ? rect.height : 1;
      const dpr = window.devicePixelRatio || 1;
      const pixelWidth = Math.max(1, Math.round(width * dpr));
      const pixelHeight = Math.max(1, Math.round(height * dpr));

      sizeRef.current = { width, height };
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;

      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0);
      }
      drawRef.current();
    };

    syncSize();

    const observer = new ResizeObserver(() => {
      syncSize();
    });
    observer.observe(container);

    return () => {
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    draw();
  }, [draw]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <canvas
        ref={canvasRef}
        className={`block h-full w-full ${isDarkCover ? "" : "mix-blend-multiply"}`}
      />
    </div>
  );
}

/**
 * 本棚に並ぶ 3:4 比率の「本の表紙」プレビューコンポーネント。
 * 表紙カラー・手描きストローク・タイトル・控えめな状態表示を1冊の本として表現する。
 */
export function BookCoverPreview({
  title,
  coverColor,
  coverStyle,
  coverStrokes = [],
  pageCount,
  hasUnread = false,
  hasLeaveAction = false,
  hideStatusBadge = false,
  interactive = true,
}: BookCoverPreviewProps) {
  const resolvedStyle: BookCoverStyle = coverStyle ?? "plain";
  const visual = resolveCoverVisualStyle(coverColor);
  const hasStrokes = coverStrokes.length > 0;
  const hasPages = pageCount > 0;
  const pageLabel = hasPages ? `${pageCount}p` : "白紙";

  return (
    <article
      style={{
        backgroundColor: visual.backgroundColor,
        backgroundImage: visual.backgroundImage,
        borderColor: visual.borderColor,
      }}
      className={`relative aspect-[3/4] w-full overflow-hidden rounded-r-[11px] rounded-l-[4px] border shadow-[2px_2px_0_#F6EFE4,3px_3px_0_rgba(182,166,146,0.55),5px_4px_0_#EFE6D7,6px_5px_0_rgba(176,158,136,0.4),0_8px_16px_-6px_rgba(61,53,46,0.2)] transition duration-150 ${
        interactive
          ? "group-hover:-translate-y-1 group-hover:shadow-[3px_3px_0_#F6EFE4,4px_4px_0_rgba(182,166,146,0.6),6px_6px_0_#EFE6D7,7px_7px_0_rgba(176,158,136,0.45),0_12px_20px_-6px_rgba(61,53,46,0.24)] group-active:translate-y-0 group-active:scale-[0.98] group-focus-visible:ring-2 group-focus-visible:ring-[#D97757]"
          : ""
      }`}
    >
      {/* クロス（布）テーマの織り目テクスチャ */}
      {resolvedStyle === "linen" && (
        <span
          aria-hidden="true"
          style={{ backgroundImage: visual.linenOverlay }}
          className="pointer-events-none absolute inset-0"
        />
      )}

      {/* 手描き表紙の縮小プレビュー（割合座標 0.0〜1.0 と sizeRatio をそのまま再現） */}
      {hasStrokes && (
        <CoverStrokeCanvas
          strokes={coverStrokes}
          isDarkCover={visual.isDark}
        />
      )}

      {/* 額縁テーマの内側細枠 */}
      {resolvedStyle === "frame" && (
        <span
          aria-hidden="true"
          style={{ borderColor: visual.frameBorderColor }}
          className="pointer-events-none absolute inset-y-2.5 right-2.5 left-5 rounded-[6px] border"
        />
      )}

      {/* 左側の綴じ目・背表紙陰影 */}
      <span
        aria-hidden="true"
        style={{ background: visual.spineBackground }}
        className="pointer-events-none absolute inset-y-0 left-0 w-3.5"
      />
      <span
        aria-hidden="true"
        style={{ backgroundColor: visual.creaseColor }}
        className="pointer-events-none absolute inset-y-0 left-3 w-[1px]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-[13px] w-[1px] bg-white/35"
      />

      {/* 右端の小口（ページ束）ライン */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-1.5 right-0 w-[2.5px] border-l border-[#DFD3C2]/75 bg-[#FAF6EE]/90"
      />

      {/* 右上の控えめな状態表示（未読ドット + ページ数） */}
      {!hideStatusBadge && (
        <div className="pointer-events-none absolute top-2 right-2.5 z-10 flex items-center gap-1.5">
          {hasUnread && (
            <span
              title="未読ページあり"
              style={{ boxShadow: `0 0 0 2px ${visual.unreadRingColor}` }}
              className="h-2 w-2 shrink-0 rounded-full bg-[#D97757]"
            />
          )}
          <span
            style={{
              backgroundColor: visual.badgeBackground,
              color: visual.badgeTextColor,
            }}
            className="rounded-full px-1.5 py-0.5 text-[10px] leading-none font-bold tabular-nums backdrop-blur-[2px]"
          >
            {pageLabel}
          </span>
        </div>
      )}

      {/* 本のタイトル */}
      {hasStrokes ? (
        <div
          style={
            resolvedStyle === "band"
              ? {
                  backgroundColor: visual.bandBackground,
                  borderTopColor: visual.bandBorderColor,
                }
              : { background: visual.scrimBackground }
          }
          className={`pointer-events-none absolute inset-x-0 bottom-0 z-10 pl-4.5 ${
            resolvedStyle === "band" ? "border-t py-2 backdrop-blur-[2px]" : "pt-7 pb-2.5"
          } ${hasLeaveAction ? "pr-10" : "pr-3"}`}
        >
          <h3
            style={{
              color:
                resolvedStyle === "band"
                  ? visual.bandTextColor
                  : visual.titleColor,
            }}
            className="line-clamp-2 break-words text-xs leading-snug font-bold sm:text-[13px]"
          >
            {title}
          </h3>
        </div>
      ) : resolvedStyle === "band" ? (
        <div className="pointer-events-none relative z-10 flex h-full w-full flex-col justify-end pb-4">
          <div
            style={{
              backgroundColor: visual.bandBackground,
              borderColor: visual.bandBorderColor,
            }}
            className={`border-y py-2.5 pl-5 backdrop-blur-[1px] ${
              hasLeaveAction ? "pr-10" : "pr-3.5"
            }`}
          >
            <h3
              style={{ color: visual.bandTextColor }}
              className="line-clamp-2 break-words text-[13px] leading-snug font-bold sm:text-sm"
            >
              {title}
            </h3>
          </div>
        </div>
      ) : resolvedStyle === "linen" ? (
        <div className="pointer-events-none relative z-10 flex h-full w-full flex-col items-center justify-center px-3.5 pr-3 pl-5 text-center">
          <div
            style={{
              backgroundColor: visual.plateBackground,
              borderColor: visual.bandBorderColor,
            }}
            className="w-full rounded-md border px-2.5 py-2 shadow-[0_1px_2px_rgba(61,53,46,0.06)] backdrop-blur-[1px]"
          >
            <h3
              style={{ color: visual.bandTextColor }}
              className="line-clamp-3 break-words text-[12px] leading-snug font-bold sm:text-[13px]"
            >
              {title}
            </h3>
          </div>
        </div>
      ) : (
        <div className="pointer-events-none relative z-10 flex h-full w-full flex-col items-center justify-center px-4 pr-3.5 pl-5 text-center">
          <h3
            style={{ color: visual.titleColor }}
            className="line-clamp-3 break-words text-[13px] leading-snug font-bold sm:text-sm"
          >
            {title}
          </h3>
          <span
            aria-hidden="true"
            style={{ backgroundColor: visual.dividerColor }}
            className="mt-2 h-[1.5px] w-7 rounded-full"
          />
        </div>
      )}
    </article>
  );
}
