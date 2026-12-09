"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef } from "react";
import { BookCoverPreview } from "@/components/BookCoverPreview";
import { resolveRoomCoverColor } from "@/constants/bookCover";
import type { RoomSummary } from "@/types/room";

export interface RoomContextMenuTrigger {
  x: number;
  y: number;
  viaTouch: boolean;
}

interface RoomCardProps {
  room: RoomSummary;
  hasUnread?: boolean;
  isMenuOpen?: boolean;
  onOpenContextMenu?: (
    room: RoomSummary,
    trigger: RoomContextMenuTrigger,
  ) => void;
}

const LONG_PRESS_DURATION_MS = 450;
const LONG_PRESS_MOVE_TOLERANCE_PX = 10;

/**
 * 本棚の1冊として表示する共有ルーム（絵本）カード。
 * タップでルーム画面へ遷移し、長押し／右クリックで編集・退室メニューを開く。
 */
export function RoomCard({
  room,
  hasUnread = false,
  isMenuOpen = false,
  onOpenContextMenu,
}: RoomCardProps) {
  const displayTitle = room.cover?.title?.trim() || room.name;
  const hasPages = room.activePageCount > 0;

  const accessibleLabel = `${displayTitle}、${
    hasPages ? `${room.activePageCount}ページ` : "白紙"
  }${hasUnread ? "、未読あり" : ""}`;

  const longPressTimerRef = useRef<number | null>(null);
  const pointerStartRef = useRef<{
    pointerId: number;
    x: number;
    y: number;
    viaTouch: boolean;
  } | null>(null);
  const suppressNextClickRef = useRef(false);
  const suppressResetTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);

  const clearLongPressTimer = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  const clearSuppressTimer = useCallback(() => {
    if (suppressResetTimerRef.current !== null) {
      window.clearTimeout(suppressResetTimerRef.current);
      suppressResetTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearLongPressTimer();
      clearSuppressTimer();
    };
  }, [clearLongPressTimer, clearSuppressTimer]);

  const handlePointerDown = (event: React.PointerEvent<HTMLAnchorElement>) => {
    if (!onOpenContextMenu) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;

    clearLongPressTimer();
    clearSuppressTimer();
    suppressNextClickRef.current = false;
    longPressTriggeredRef.current = false;

    const viaTouch = event.pointerType !== "mouse";
    const startX = event.clientX;
    const startY = event.clientY;
    pointerStartRef.current = {
      pointerId: event.pointerId,
      x: startX,
      y: startY,
      viaTouch,
    };

    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      pointerStartRef.current = null;
      suppressNextClickRef.current = true;
      longPressTriggeredRef.current = viaTouch;

      suppressResetTimerRef.current = window.setTimeout(() => {
        suppressNextClickRef.current = false;
        longPressTriggeredRef.current = false;
        suppressResetTimerRef.current = null;
      }, 600);

      onOpenContextMenu(room, { x: startX, y: startY, viaTouch });
    }, LONG_PRESS_DURATION_MS);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLAnchorElement>) => {
    const start = pointerStartRef.current;
    if (!start || start.pointerId !== event.pointerId) return;

    if (
      Math.hypot(event.clientX - start.x, event.clientY - start.y) >
      LONG_PRESS_MOVE_TOLERANCE_PX
    ) {
      clearLongPressTimer();
      pointerStartRef.current = null;
    }
  };

  const handlePointerFinish = (event: React.PointerEvent<HTMLAnchorElement>) => {
    const start = pointerStartRef.current;
    if (start && start.pointerId === event.pointerId) {
      clearLongPressTimer();
      pointerStartRef.current = null;
    }
  };

  const handleContextMenu = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (!onOpenContextMenu) return;
    event.preventDefault();
    clearLongPressTimer();
    pointerStartRef.current = null;

    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      return;
    }

    onOpenContextMenu(room, {
      x: event.clientX,
      y: event.clientY,
      viaTouch: false,
    });
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLAnchorElement>) => {
    if (!onOpenContextMenu) return;
    if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
      event.preventDefault();
      const rect = event.currentTarget.getBoundingClientRect();
      onOpenContextMenu(room, {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
        viaTouch: false,
      });
    }
  };

  const handleClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (suppressNextClickRef.current) {
      event.preventDefault();
      suppressNextClickRef.current = false;
      clearSuppressTimer();
    }
  };

  return (
    <div
      className={`group relative w-full rounded-r-[11px] rounded-l-[4px] transition-transform duration-150 ${
        isMenuOpen
          ? "scale-[0.97] ring-2 ring-[#D97757] ring-offset-2 ring-offset-[#F3EBDD]"
          : ""
      }`}
    >
      <Link
        href={`/room/${encodeURIComponent(room.code)}`}
        aria-label={accessibleLabel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerFinish}
        onPointerCancel={handlePointerFinish}
        onContextMenu={handleContextMenu}
        onKeyDown={handleKeyDown}
        onClick={handleClick}
        style={{ WebkitTouchCallout: "none" }}
        className="block w-full select-none focus-visible:outline-none"
      >
        <BookCoverPreview
          title={displayTitle}
          coverColor={resolveRoomCoverColor(room.cover?.color, room.code)}
          coverStyle={room.cover?.style}
          coverStrokes={room.cover?.strokes}
          pageCount={room.activePageCount}
          hasUnread={hasUnread}
        />
      </Link>
    </div>
  );
}
