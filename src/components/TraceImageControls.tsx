"use client";

import { useRef, type ChangeEvent } from "react";

export interface TraceImageControlsProps {
  hasTraceImage: boolean;
  isLoading?: boolean;
  canSelect: boolean;
  canClear: boolean;
  onSelectFile: (file: File | null) => void;
  onClear: () => void;
}

/**
 * 端末内の画像選択・カメラ撮影および下絵クリアを行うコンパクトなコントロール。
 * 20秒タイマー開始前（waiting）のみ画像選択を許可し、描画中は解除のみ行える。
 */
export function TraceImageControls({
  hasTraceImage,
  isLoading = false,
  canSelect,
  canClear,
  onSelectFile,
  onClear,
}: TraceImageControlsProps) {
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";
    if (file) {
      onSelectFile(file);
    }
  };

  return (
    <div className="flex h-7 min-w-0 flex-nowrap items-center gap-1 overflow-x-auto sm:gap-1.5">
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        onChange={handleChange}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleChange}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
      />

      {canSelect ? (
        <>
          <button
            type="button"
            disabled={isLoading}
            onClick={() => galleryInputRef.current?.click()}
            className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[#EFE7DA]/90 px-2 text-[11px] font-bold text-[#5E5348] transition hover:bg-[#E7DAC7] active:scale-95 disabled:opacity-50 sm:px-2.5"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-3.5 w-3.5 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
              <circle cx="9" cy="9" r="2" />
              <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
            </svg>
            <span>
              {isLoading
                ? "読込中..."
                : hasTraceImage
                  ? "下絵を変更"
                  : "写真で下絵"}
            </span>
          </button>

          <button
            type="button"
            disabled={isLoading}
            onClick={() => cameraInputRef.current?.click()}
            aria-label="カメラで撮影して下絵にする"
            title="カメラで撮影"
            className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[#EFE7DA]/90 px-2 text-[11px] font-bold text-[#5E5348] transition hover:bg-[#E7DAC7] active:scale-95 disabled:opacity-50 sm:px-2.5"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-3.5 w-3.5 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
              <circle cx="12" cy="13" r="3" />
            </svg>
            <span className={hasTraceImage ? "hidden sm:inline" : ""}>
              カメラ
            </span>
          </button>

          {hasTraceImage && canClear && (
            <button
              type="button"
              onClick={onClear}
              className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[#F5E4DC]/90 px-2 text-[11px] font-bold text-[#A55237] transition hover:bg-[#EED5C9] active:scale-95 sm:px-2.5"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-3 w-3 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
              <span>下絵を消す</span>
            </button>
          )}
        </>
      ) : hasTraceImage && canClear ? (
        <button
          type="button"
          onClick={onClear}
          className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[#F5E4DC]/90 px-2 text-[11px] font-bold text-[#A55237] transition hover:bg-[#EED5C9] active:scale-95 sm:px-2.5"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-3 w-3 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M18 6 6 18" />
            <path d="m6 6 12 12" />
          </svg>
          <span>下絵を消す</span>
        </button>
      ) : (
        <span className="inline-flex h-7 items-center truncate text-xs font-bold text-[#6E6256]">
          いまを描こう
        </span>
      )}
    </div>
  );
}
