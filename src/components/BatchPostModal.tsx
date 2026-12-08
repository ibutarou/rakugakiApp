"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { FIXED_DURATION_SEC, FREE_DRAWING_PROMPT_TEXT } from "@/constants/drawing";
import {
  ApiClientError,
  createPagesBatch,
  fetchRoomDetail,
  fetchRooms,
} from "@/lib/apiClient";
import {
  getLastPostRoomCodes,
  getLeftRoomCodes,
  markRoomPageAsRead,
  rememberLastPostRoomCodes,
  rememberMyPageId,
  unleaveRoomLocally,
  useLeftRoomCodes,
} from "@/lib/clientStorage";
import { formatShortDate } from "@/lib/timeFormat";
import type { PageDrawingPart, Stroke } from "@/types/drawing";
import type {
  ApiErrorCode,
  DrawingPageRecord,
  RoomSummary,
} from "@/types/room";

export type BatchRoomPostStatus =
  | { status: "idle" }
  | { status: "submitting" }
  | { status: "success"; page: DrawingPageRecord }
  | { status: "error"; message: string; hint?: string };

interface BatchPostModalProps {
  isOpen: boolean;
  strokes: Stroke[];
  parts?: PageDrawingPart[];
  authorName: string;
  resultsByCode: Record<string, BatchRoomPostStatus>;
  onUpdateResults: (
    updater: (
      prev: Record<string, BatchRoomPostStatus>,
    ) => Record<string, BatchRoomPostStatus>,
  ) => void;
  onClose: () => void;
}

function normalizeCodeInput(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 12);
}

/**
 * フリーキャンバスで描いた落書きを複数の共有ルームへ一括投稿するモーダル。
 * ルーム複数選択・0件制御・送信中ロック・部分失敗時の個別表示と失敗分のみ再試行を提供する。
 */
export function BatchPostModal({
  isOpen,
  strokes,
  parts,
  authorName,
  resultsByCode,
  onUpdateResults,
  onClose,
}: BatchPostModalProps) {
  const hasArtwork = (parts?.length ?? 0) > 0 || strokes.length > 0;
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [extraRooms, setExtraRooms] = useState<RoomSummary[]>([]);
  const [isLoadingRooms, setIsLoadingRooms] = useState(false);
  const [loadError, setLoadError] = useState<{
    code: ApiErrorCode;
    message: string;
    hint?: string;
  } | null>(null);

  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);
  const hasInitializedSelectionRef = useRef(false);

  const [isAddByCodeOpen, setIsAddByCodeOpen] = useState(false);
  const [addCodeInput, setAddCodeInput] = useState("");
  const [isAddingCode, setIsAddingCode] = useState(false);
  const [addCodeError, setAddCodeError] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [globalError, setGlobalError] = useState<{
    message: string;
    hint?: string;
  } | null>(null);

  const leftRoomCodes = useLeftRoomCodes();
  const leftRoomCodeSet = useMemo(
    () => new Set(leftRoomCodes),
    [leftRoomCodes],
  );

  const mergedRooms = useMemo(() => {
    const map = new Map<string, RoomSummary>();
    for (const room of extraRooms) {
      map.set(room.code, room);
    }
    for (const room of rooms) {
      map.set(room.code, room);
    }
    return Array.from(map.values()).filter(
      (room) => !leftRoomCodeSet.has(room.code),
    );
  }, [extraRooms, leftRoomCodeSet, rooms]);

  const selectedSet = useMemo(() => new Set(selectedCodes), [selectedCodes]);

  const loadAvailableRooms = useCallback(async (signal?: AbortSignal) => {
    setIsLoadingRooms(true);
    setLoadError(null);

    try {
      const data = await fetchRooms(signal, 50);
      if (signal?.aborted) return;

      setRooms(data.rooms);
      setIsLoadingRooms(false);

      if (!hasInitializedSelectionRef.current) {
        hasInitializedSelectionRef.current = true;
        const leftSet = new Set(getLeftRoomCodes());
        const availableSet = new Set(
          data.rooms.filter((r) => !leftSet.has(r.code)).map((r) => r.code),
        );
        const recentCodes = getLastPostRoomCodes().filter((code) =>
          availableSet.has(code),
        );
        if (recentCodes.length > 0) {
          setSelectedCodes(recentCodes);
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      if (signal?.aborted) return;

      if (err instanceof ApiClientError) {
        setLoadError({
          code: err.code,
          message: err.message,
          hint: err.hint,
        });
      } else {
        setLoadError({
          code: "NETWORK_ERROR",
          message: "利用可能なルーム一覧の取得に失敗しました。",
        });
      }
      setIsLoadingRooms(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void loadAvailableRooms(controller.signal);
    }, 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [isOpen, loadAvailableRooms]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, isSubmitting, onClose]);

  const selectableCodes = useMemo(
    () =>
      mergedRooms
        .filter((room) => resultsByCode[room.code]?.status !== "success")
        .map((room) => room.code),
    [mergedRooms, resultsByCode],
  );

  const pendingSelectedCodes = useMemo(
    () =>
      selectedCodes.filter(
        (code) =>
          mergedRooms.some((room) => room.code === code) &&
          resultsByCode[code]?.status !== "success",
      ),
    [mergedRooms, resultsByCode, selectedCodes],
  );

  const failedPendingCodes = useMemo(
    () =>
      pendingSelectedCodes.filter(
        (code) => resultsByCode[code]?.status === "error",
      ),
    [pendingSelectedCodes, resultsByCode],
  );

  const successCount = useMemo(
    () =>
      Object.values(resultsByCode).filter((item) => item.status === "success")
        .length,
    [resultsByCode],
  );

  const errorCount = useMemo(
    () =>
      Object.values(resultsByCode).filter((item) => item.status === "error")
        .length,
    [resultsByCode],
  );

  const allSelectableChecked =
    selectableCodes.length > 0 &&
    selectableCodes.every((code) => selectedSet.has(code));

  const handleToggleRoom = (code: string) => {
    if (isSubmitting) return;
    if (resultsByCode[code]?.status === "success") return;

    setGlobalError(null);
    setSelectedCodes((prev) =>
      prev.includes(code)
        ? prev.filter((item) => item !== code)
        : [...prev, code],
    );
  };

  const handleToggleAll = () => {
    if (isSubmitting || selectableCodes.length === 0) return;
    setGlobalError(null);

    if (allSelectableChecked) {
      setSelectedCodes((prev) =>
        prev.filter((code) => resultsByCode[code]?.status === "success"),
      );
    } else {
      setSelectedCodes((prev) => {
        const next = new Set(prev);
        for (const code of selectableCodes) {
          next.add(code);
        }
        return Array.from(next);
      });
    }
  };

  const handleAddRoomByCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting || isAddingCode) return;

    const normalized = normalizeCodeInput(addCodeInput);
    if (normalized.length < 4) {
      setAddCodeError("4〜12桁のルームコードを入力してください。");
      return;
    }
    if (normalized === "FREE") {
      setAddCodeError("共有ルームのコードを入力してください。");
      return;
    }

    const existing = mergedRooms.find((room) => room.code === normalized);
    if (existing) {
      if (resultsByCode[existing.code]?.status !== "success") {
        setSelectedCodes((prev) =>
          prev.includes(existing.code) ? prev : [...prev, existing.code],
        );
      }
      setAddCodeInput("");
      setAddCodeError(null);
      setIsAddByCodeOpen(false);
      return;
    }

    setIsAddingCode(true);
    setAddCodeError(null);

    try {
      const detail = await fetchRoomDetail(normalized);
      unleaveRoomLocally(detail.room.code);
      setExtraRooms((prev) => [
        detail.room,
        ...prev.filter((item) => item.code !== detail.room.code),
      ]);
      setSelectedCodes((prev) =>
        prev.includes(detail.room.code) ? prev : [...prev, detail.room.code],
      );
      setAddCodeInput("");
      setAddCodeError(null);
      setIsAddByCodeOpen(false);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setAddCodeError(err.message);
      } else {
        setAddCodeError("ルームの確認に失敗しました。");
      }
    } finally {
      setIsAddingCode(false);
    }
  };

  const executeBatchSubmit = async (targetCodes: string[]) => {
    if (isSubmitting || !hasArtwork || targetCodes.length === 0) {
      return;
    }

    setIsSubmitting(true);
    setGlobalError(null);

    onUpdateResults((prev) => {
      const next = { ...prev };
      for (const code of targetCodes) {
        if (next[code]?.status !== "success") {
          next[code] = { status: "submitting" };
        }
      }
      return next;
    });

    try {
      const response = await createPagesBatch({
        roomCodes: targetCodes,
        authorName,
        promptText: FREE_DRAWING_PROMPT_TEXT,
        strokes,
        parts: parts && parts.length > 0 ? parts : undefined,
        durationSec: FIXED_DURATION_SEC,
      });

      const succeededCodes: string[] = [];
      const succeededPageIds: string[] = [];
      for (const item of response.results) {
        if (item.ok) {
          succeededCodes.push(item.code);
          succeededPageIds.push(item.page.id);
          markRoomPageAsRead(item.code, item.page.id, item.page.createdAt);
        }
      }

      onUpdateResults((prev) => {
        const next = { ...prev };
        for (const item of response.results) {
          if (item.ok) {
            next[item.code] = { status: "success", page: item.page };
          } else {
            next[item.code] = {
              status: "error",
              message: item.error.message,
              hint: item.error.hint,
            };
          }
        }
        return next;
      });

      for (const pageId of succeededPageIds) {
        rememberMyPageId(pageId);
      }

      if (succeededCodes.length > 0) {
        const previouslySucceeded = Object.entries(resultsByCode)
          .filter(([, val]) => val.status === "success")
          .map(([code]) => code);
        rememberLastPostRoomCodes([...succeededCodes, ...previouslySucceeded]);
      }
    } catch (err) {
      const message =
        err instanceof ApiClientError
          ? err.message
          : "一括投稿中に通信エラーが発生しました。失敗したルームのみ再試行できます。";
      const hint = err instanceof ApiClientError ? err.hint : undefined;

      setGlobalError({ message, hint });
      onUpdateResults((prev) => {
        const next = { ...prev };
        for (const code of targetCodes) {
          if (next[code]?.status !== "success") {
            next[code] = { status: "error", message, hint };
          }
        }
        return next;
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const isRetryOnly =
    pendingSelectedCodes.length > 0 &&
    failedPendingCodes.length === pendingSelectedCodes.length;

  let submitButtonLabel = `選択した${pendingSelectedCodes.length}ルームへ一括投稿`;
  if (isSubmitting) {
    submitButtonLabel = `${pendingSelectedCodes.length}ルームへ保存中...`;
  } else if (pendingSelectedCodes.length === 0) {
    submitButtonLabel = "投稿先ルームを選択してください";
  } else if (isRetryOnly) {
    submitButtonLabel = `失敗した${failedPendingCodes.length}件のみ再試行`;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#3D352E]/40 p-2 backdrop-blur-[1px] sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="batch-post-modal-title"
        className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-[#FFFDF9] text-[#3D352E]"
      >
        {/* ヘッダー（固定） */}
        <div className="flex shrink-0 items-start justify-between gap-2 border-b border-[#EAE0D0] px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <h2 id="batch-post-modal-title" className="text-base font-bold">
              共有ルームへまとめて投稿
            </h2>
          </div>
          <button
            type="button"
            onClick={() => !isSubmitting && onClose()}
            disabled={isSubmitting}
            aria-label="閉じる"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FAF6F0] text-[#6E6256] transition hover:bg-[#EFE7DA] disabled:opacity-50"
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
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>

        {/* スクロール可能なメイン領域 */}
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-3 sm:px-5">
          {/* 結果サマリー（1件でも投稿試行後） */}
          {(successCount > 0 || errorCount > 0) && !isSubmitting && (
            <div
              role="status"
              className={`rounded-xl px-3.5 py-2.5 text-xs ${
                errorCount > 0
                  ? "bg-[#F6E5DD] text-[#A54428]"
                  : "bg-[#E9F0E6] text-[#3E5E42]"
              }`}
            >
              <p className="font-bold">
                {errorCount === 0
                  ? `${successCount}件のルームに投稿しました！`
                  : successCount > 0
                    ? `${successCount}件のルームに投稿し、${errorCount}件が失敗しました。`
                    : `${errorCount}件のルームへの投稿に失敗しました。`}
              </p>
              {errorCount > 0 && (
                <p className="mt-0.5 text-[11px] opacity-90">
                  成功済みのルームには二重送信されません。失敗したルームのみ再試行できます。
                </p>
              )}
            </div>
          )}

          {globalError && (
            <div
              role="alert"
              className="rounded-xl bg-[#F6E5DD] px-3.5 py-2.5 text-xs text-[#A54428]"
            >
              <p className="font-bold">{globalError.message}</p>
              {globalError.hint && (
                <p className="mt-0.5 text-[11px] text-[#8E4934]">
                  {globalError.hint}
                </p>
              )}
            </div>
          )}

          {/* ルーム一覧ヘッダーと操作 */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-bold text-[#6E6256]">
                  投稿先のルーム
                </h3>
                {mergedRooms.length > 0 && (
                  <span className="rounded-full bg-[#EFE7DA] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#5E5348]">
                    {pendingSelectedCodes.length}件選択中
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {selectableCodes.length > 0 && (
                  <button
                    type="button"
                    onClick={handleToggleAll}
                    disabled={isSubmitting}
                    className="rounded-full bg-[#FAF6F0] px-2.5 py-1 text-[11px] font-bold text-[#5E5348] transition hover:bg-[#EFE7DA] disabled:opacity-50"
                  >
                    {allSelectableChecked ? "選択解除" : "すべて選択"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setIsAddByCodeOpen((prev) => !prev);
                    setAddCodeError(null);
                  }}
                  disabled={isSubmitting}
                  className="rounded-full bg-[#FAF6F0] px-2.5 py-1 text-[11px] font-bold text-[#4C6D8A] transition hover:bg-[#E6EEF4] disabled:opacity-50"
                >
                  {isAddByCodeOpen ? "コード入力を閉じる" : "+ コードで追加"}
                </button>
                <button
                  type="button"
                  onClick={() => void loadAvailableRooms()}
                  disabled={isSubmitting || isLoadingRooms}
                  className="rounded-full bg-[#FAF6F0] px-2.5 py-1 text-[11px] font-bold text-[#6E6256] transition hover:bg-[#EFE7DA] disabled:opacity-50"
                >
                  {isLoadingRooms ? "更新中..." : "更新"}
                </button>
              </div>
            </div>

            {/* コードでルームを追加する補助フォーム */}
            {isAddByCodeOpen && (
              <form
                onSubmit={handleAddRoomByCode}
                className="space-y-1.5 rounded-xl bg-[#FAF6F0] p-2.5"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    inputMode="text"
                    autoCapitalize="characters"
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={12}
                    value={addCodeInput}
                    onChange={(e) => {
                      setAddCodeInput(normalizeCodeInput(e.target.value));
                      if (addCodeError) setAddCodeError(null);
                    }}
                    disabled={isSubmitting || isAddingCode}
                    placeholder="ルームコード（例: AB3K7Q）"
                    className="min-w-0 flex-1 rounded-lg bg-[#FFFDF9] px-3 py-1.5 text-xs font-bold tracking-wider text-[#3D352E] uppercase placeholder:font-medium placeholder:tracking-normal placeholder:text-[#A89A8B] focus:outline-none focus:ring-2 focus:ring-[#6A8EAE]/60"
                  />
                  <button
                    type="submit"
                    disabled={isSubmitting || isAddingCode}
                    className="shrink-0 rounded-full bg-[#6A8EAE] px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#5B7E9E] disabled:opacity-60"
                  >
                    {isAddingCode ? "確認中..." : "追加"}
                  </button>
                </div>
                {addCodeError && (
                  <p role="alert" className="text-[11px] font-bold text-[#A54428]">
                    {addCodeError}
                  </p>
                )}
              </form>
            )}

            {/* ルーム一覧本体 */}
            {isLoadingRooms && mergedRooms.length === 0 ? (
              <div className="rounded-xl bg-[#FAF6F0]/80 px-4 py-6 text-center text-xs font-medium text-[#7A6D60]">
                利用可能なルームを読み込み中...
              </div>
            ) : loadError && mergedRooms.length === 0 ? (
              <div className="space-y-2 rounded-xl bg-[#F6E5DD]/80 px-4 py-4 text-center">
                <p className="text-xs font-bold text-[#A54428]">
                  {loadError.message}
                </p>
                {loadError.hint && (
                  <p className="text-[11px] text-[#8E4934]">{loadError.hint}</p>
                )}
                <button
                  type="button"
                  onClick={() => void loadAvailableRooms()}
                  className="rounded-full bg-[#D97757] px-4 py-1.5 text-xs font-bold text-white transition hover:bg-[#C96747]"
                >
                  再試行する
                </button>
              </div>
            ) : mergedRooms.length === 0 ? (
              <div className="space-y-2 rounded-xl bg-[#FAF6F0]/80 px-4 py-5 text-center">
                <p className="text-xs font-bold text-[#6E6256]">
                  利用可能な共有ルームが見つかりませんでした
                </p>
                <p className="text-[11px] text-[#8A7B6D]">
                  上の「+ コードで追加」から参加するか、本棚画面から本（ルーム）を作成してください。
                </p>
                <Link
                  href="/"
                  className="inline-flex rounded-full bg-[#EFE7DA] px-4 py-1.5 text-xs font-bold text-[#3D352E] transition hover:bg-[#E7DAC7]"
                >
                  本棚画面へ
                </Link>
              </div>
            ) : (
              <ul className="space-y-1.5">
                {mergedRooms.map((room) => {
                  const state = resultsByCode[room.code];
                  const isSuccess = state?.status === "success";
                  const isError = state?.status === "error";
                  const isRowSubmitting = state?.status === "submitting";
                  const isChecked = isSuccess || selectedSet.has(room.code);

                  return (
                    <li key={room.code}>
                      <div
                        className={`rounded-xl border transition ${
                          isSuccess
                            ? "border-[#B9D1BC] bg-[#E9F0E6]/65"
                            : isError
                              ? "border-[#E3B4A4] bg-[#F6E5DD]/65"
                              : isChecked
                                ? "border-[#D97757]/60 bg-[#F3E5D6]/75"
                                : "border-[#EAE0D0] bg-[#FAF6F0]/65 hover:bg-[#F3ECE1]"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 px-3 py-2.5">
                          <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              disabled={isSubmitting || isSuccess}
                              onChange={() => handleToggleRoom(room.code)}
                              className="h-5 w-5 shrink-0 rounded border-[#C4B7A6] accent-[#D97757] disabled:cursor-default"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex min-w-0 items-center gap-1.5">
                                <span className="min-w-0 truncate text-sm font-bold text-[#3D352E]">
                                  {room.name}
                                </span>
                                <span className="shrink-0 text-[10px] font-bold tracking-wider text-[#8C7148]">
                                  #{room.code}
                                </span>
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-[#7A6D60]">
                                <span className="font-medium text-[#4E6E52]">
                                  {room.activePageCount}ページ
                                </span>
                                <span aria-hidden="true" className="text-[#C4B7A6]">
                                  ·
                                </span>
                                <span>
                                  {room.latestPageAt
                                    ? `最終 ${formatShortDate(room.latestPageAt)}`
                                    : "まだ白紙"}
                                </span>
                              </div>
                            </div>
                          </label>

                          {/* 行右側の状態バッジ／リンク */}
                          {isSuccess && (
                            <div className="flex shrink-0 items-center gap-1.5">
                              <span className="rounded-full bg-[#4E6E52] px-2 py-0.5 text-[10px] font-bold text-white">
                                投稿済み
                              </span>
                              <Link
                                href={`/room/${encodeURIComponent(room.code)}`}
                                className="rounded-full bg-[#FFFDF9] px-2.5 py-1 text-[11px] font-bold text-[#3E5E42] ring-1 ring-[#B9D1BC] transition hover:bg-[#F4F8F4]"
                              >
                                ひらく
                              </Link>
                            </div>
                          )}

                          {isRowSubmitting && (
                            <span className="shrink-0 rounded-full bg-[#EFE7DA] px-2 py-0.5 text-[10px] font-bold text-[#6E6256]">
                              保存中...
                            </span>
                          )}

                          {isError && (
                            <span className="shrink-0 rounded-full bg-[#A54428] px-2 py-0.5 text-[10px] font-bold text-white">
                              失敗
                            </span>
                          )}
                        </div>

                        {isError && (
                          <div className="border-t border-[#E3B4A4]/60 px-3 py-1.5 text-[11px] text-[#A54428]">
                            <p className="font-bold break-words">
                              {state.message}
                            </p>
                            {state.hint && (
                              <p className="mt-0.5 text-[10px] text-[#8E4934] break-words">
                                {state.hint}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* フッター（固定） */}
        <div className="shrink-0 space-y-2 border-t border-[#EAE0D0] bg-[#FAF6F0]/80 px-4 py-3 sm:px-5">
          {pendingSelectedCodes.length === 0 && mergedRooms.length > 0 && (
            <p className="text-center text-[11px] font-medium text-[#7A6D60]">
              {successCount > 0
                ? "別のルームを追加で選ぶと続けて投稿できます"
                : "投稿先のルームを1つ以上選択してください"}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="w-full rounded-full bg-[#EFE7DA] px-4 py-2.5 text-xs font-bold text-[#5E5348] transition hover:bg-[#E7DAC7] disabled:opacity-50 sm:w-auto sm:text-sm"
            >
              {successCount > 0 && pendingSelectedCodes.length === 0
                ? "閉じる"
                : "キャンセル"}
            </button>

            <button
              type="button"
              disabled={
                isSubmitting ||
                !hasArtwork ||
                pendingSelectedCodes.length === 0
              }
              onClick={() => void executeBatchSubmit(pendingSelectedCodes)}
              className="w-full rounded-full bg-[#D97757] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#C96747] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto sm:text-sm"
            >
              {submitButtonLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
