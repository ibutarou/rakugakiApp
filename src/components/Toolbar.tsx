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
  thin: "h-1.5 w-1.5",
  medium: "h-3 w-3",
  thick: "h-4 w-4",
};

/**
 * 描画フェーズ専用のコンパクトな紙面下部ツールバー。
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
  const isCustomColorSelected = !BRUSH_COLORS.some(
    (color) => color.hex.toLowerCase() === selectedColor.toLowerCase(),
  );

  return (
    <section aria-label="お絵描きツールバー" className="flex flex-col gap-2">
      {/* 上段: 色と太さ */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="ペンの色"
          className="flex flex-wrap items-center gap-2"
        >
          {BRUSH_COLORS.map((color) => {
            const isSelected =
              selectedColor.toLowerCase() === color.hex.toLowerCase();
            return (
              <button
                key={color.id}
                type="button"
                onClick={() => onSelectColor(color.hex)}
                aria-label={color.label}
                aria-pressed={isSelected}
                title={color.label}
                className={`h-7 w-7 rounded-full transition sm:h-8 sm:w-8 ${
                  isSelected
                    ? "scale-110 ring-2 ring-[#3D352E] ring-offset-2 ring-offset-[#FAF6F0]"
                    : "ring-1 ring-[#D9CEBF] hover:scale-105"
                }`}
                style={{ backgroundColor: color.hex }}
              />
            );
          })}

          <label
            title="好きな色を選ぶ"
            className={`relative flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition sm:h-8 sm:w-8 ${
              isCustomColorSelected
                ? "scale-110 ring-2 ring-[#3D352E] ring-offset-2 ring-offset-[#FAF6F0]"
                : "ring-1 ring-[#D9CEBF] hover:scale-105"
            }`}
            style={{
              background: isCustomColorSelected
                ? selectedColor
                : "conic-gradient(from 0deg, #D97757, #D9A441, #6B8E6E, #6A8EAE, #9B7E9E, #D97757)",
            }}
          >
            <input
              type="color"
              value={selectedColor}
              onChange={(e) => onSelectColor(e.target.value)}
              aria-label="好きな色を自由に選ぶ"
              className="sr-only"
            />
            <span
              aria-hidden="true"
              className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#FAF6F0]/90 text-[10px] font-bold leading-none text-[#3D352E]"
            >
              +
            </span>
          </label>
        </div>

        <div
          role="group"
          aria-label="ペンの太さ"
          className="flex items-center gap-1 rounded-full bg-[#EFE7DA]/85 p-0.5"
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
                className={`flex h-7 min-w-[2.25rem] items-center justify-center rounded-full px-2 transition ${
                  isSelected
                    ? "bg-[#FAF6F0] ring-1 ring-[#D5C9B8]"
                    : "hover:bg-[#E7DAC7]"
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

      {/* 下段: 描画中の操作 (戻す・やり直す) */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          className="flex items-center justify-center gap-1.5 rounded-full bg-[#EFE7DA]/85 px-3 py-1.5 text-xs font-bold text-[#4D433A] transition hover:bg-[#E7DAC7] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-3.5 w-3.5"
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
          <span>戻す</span>
        </button>

        <button
          type="button"
          onClick={onReset}
          className="flex items-center justify-center gap-1.5 rounded-full bg-[#F5E4DC]/90 px-3 py-1.5 text-xs font-bold text-[#A55237] transition hover:bg-[#EED5C9] active:scale-95"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-3.5 w-3.5"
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
          <span>やり直す</span>
        </button>
      </div>
    </section>
  );
}
