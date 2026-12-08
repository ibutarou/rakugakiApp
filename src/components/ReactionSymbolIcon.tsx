"use client";

import type { ReactionKind } from "@/types/reaction";

interface ReactionSymbolIconProps {
  kind: ReactionKind;
  className?: string;
}

/**
 * 名称なしで直感的に意味が伝わるリアクション用の線画記号アイコン。
 */
export function ReactionSymbolIcon({
  kind,
  className = "h-5 w-5",
}: ReactionSymbolIconProps) {
  switch (kind) {
    case "like":
      return (
        <svg
          viewBox="0 0 24 24"
          className={className}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M7 10v12" />
          <path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z" />
        </svg>
      );

    case "heart":
      return (
        <svg
          viewBox="0 0 24 24"
          className={className}
          fill="currentColor"
          fillOpacity="0.18"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
        </svg>
      );

    case "laugh":
      return (
        <svg
          viewBox="0 0 24 24"
          className={className}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="10" />
          <path d="m7.5 9.5 2 1-2 1" />
          <path d="m16.5 9.5-2 1 2 1" />
          <path d="M8 14.5a4.5 4.5 0 0 0 8 0Z" />
        </svg>
      );

    case "cry":
      return (
        <svg
          viewBox="0 0 24 24"
          className={className}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="10" />
          <path d="M8 9.5h2" />
          <path d="M14 9.5h2" />
          <path d="M9 16.5c1-1.3 5-1.3 6 0" />
          <path
            d="M17.5 14c0 1.4-1.2 2.4-1.2 3.2a1.2 1.2 0 0 0 2.4 0c0-.8-1.2-1.8-1.2-3.2Z"
            fill="currentColor"
            stroke="none"
          />
        </svg>
      );

    case "question":
      return (
        <svg
          viewBox="0 0 24 24"
          className={className}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3" />
          <circle cx="12" cy="17.5" r="1" fill="currentColor" stroke="none" />
        </svg>
      );

    case "clap":
      return (
        <svg
          viewBox="0 0 24 24"
          className={className}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 3v2" />
          <path d="M7 5l1.5 1.5" />
          <path d="M17 5l-1.5 1.5" />
          <path d="M11 19l-4.5-4.5a1.5 1.5 0 0 1 2.1-2.1L11 14.8V8.5a1.4 1.4 0 0 1 2.8 0v4.2l1.8-1.8a1.4 1.4 0 0 1 2 2L14 19a4 4 0 0 1-3 0Z" />
          <path d="M7.5 11.5 5.8 9.8a1.4 1.4 0 0 1 2-2l2 2" />
        </svg>
      );

    case "free":
      return (
        <svg
          viewBox="0 0 24 24"
          className={className}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4Z" />
        </svg>
      );
  }
}

/**
 * リアクション候補ポップオーバーを開くトリガーボタン用アイコン（スマイル＋）。
 */
export function ReactionTriggerIcon({
  className = "h-5 w-5",
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M22 11v1a10 10 0 1 1-9-10" />
      <path d="M8 14s1.5 2 4 2 4-2 4-2" />
      <line x1="9" y1="9" x2="9.01" y2="9" strokeWidth="2.6" />
      <line x1="15" y1="9" x2="15.01" y2="9" strokeWidth="2.6" />
      <path d="M16 5h6" />
      <path d="M19 2v6" />
    </svg>
  );
}
