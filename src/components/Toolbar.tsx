"use client";

import { BRUSH_COLORS, BRUSH_SIZES } from "@/constants/drawing";

interface ToolbarProps {
  selectedColor: string;
  selectedSizeRatio: number;
  canUndo: boolean;
  onSelectColor: (hex: string) => void;
  onSelectSize: (sizeRatio: number) => void;
  onUndo: () => void;
  onReset: () => void;
}

const SIZE_DOT_PX: Record<"thin" | "medium" | "thick", string> = {
  thin: "h-2 w-2",
  medium: "h-3.5 w-3.5",
  thick: "h-5 w-5",
};

/**
 * 描画フェーズ（drawing）専用のミニマルなツールバー。
 */
export function Toolbar({
  selectedColor,
  selectedSizeRatio,
  canUndo,
  onSelectColor,
  onSelectSize,
  onUndo,
  onReset,
}: ToolbarProps) {
  return (
    <section
      aria-label="お絵描きツールバー"
      className="flex flex-col gap-3 rounded-3xl border-2 border-[#E6DDD0] bg-[#FFFDF9] p-3.5 shadow-[0_6px_20px_-6px_rgba(92,75,56,0.12)] sm:p-4"
    >
      {/* 上段: 色と太さ */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="ペンの色"
          className="flex flex-wrap items-center gap-2"
        >
          {BRUSH_COLORS.map((color) => {
            const isSelected = selectedColor === color.hex;
            return (
              <button
                key={color.id}
                type="button"
                onClick={() => onSelectColor(color.hex)}
                aria-label={color.label}
                aria-pressed={isSelected}
                title={color.label}
                className={`h-8 w-8 rounded-full border-2 transition sm:h-9 sm:w-9 ${
                  isSelected
                    ? "scale-110 border-[#3D352E] ring-2 ring-[#E8DCCB] ring-offset-2"
                    : "border-[#FFFDF9] ring-1 ring-[#D9CEBF] hover:scale-105"
                }`}
                style={{ backgroundColor: color.hex }}
              />
            );
          })}
        </div>

        <div
          role="group"
          aria-label="ペンの太さ"
          className="flex items-center gap-1.5 rounded-2xl border border-[#E6DDD0] bg-[#FAF6F0] p-1"
        >
          {BRUSH_SIZES.map((size) => {
            const isSelected = selectedSizeRatio === size.sizeRatio;
            return (
              <button
                key={size.id}
                type="button"
                onClick={() => onSelectSize(size.sizeRatio)}
                aria-label={`太さ: ${size.label}`}
                aria-pressed={isSelected}
                title={size.label}
                className={`flex h-8 min-w-[2.5rem] items-center justify-center rounded-xl px-2 transition ${
                  isSelected
                    ? "bg-[#FFFDF9] shadow-sm ring-1 ring-[#D5C9B8]"
                    : "hover:bg-[#F1E9DC]"
                }`}
              >
                <span
                  className={`rounded-full ${SIZE_DOT_PX[size.id]}`}
                  style={{ backgroundColor: selectedColor }}
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* 下段: 描画中の操作 (1手戻る・はじめから) */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          className="flex items-center justify-center gap-1.5 rounded-2xl border border-[#E0D5C3] bg-[#FAF6F0] px-3 py-2.5 text-xs font-bold text-[#4D433A] transition hover:bg-[#F1E9DC] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-4 w-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M9 14 4 9l5-5" />
            <path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11" />
          </svg>
          1手戻る
        </button>

        <button
          type="button"
          onClick={onReset}
          className="flex items-center justify-center gap-1.5 rounded-2xl border border-[#EAC8BB] bg-[#FAECE6] px-3 py-2.5 text-xs font-bold text-[#A55237] transition hover:bg-[#F6DFD5] active:scale-95 sm:text-sm"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-4 w-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
            <path d="M3 3v5h5" />
          </svg>
          はじめから
        </button>
      </div>
    </section>
  );
}
