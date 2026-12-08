"use client";

import { useCallback, useState } from "react";
import {
  ApiClientError,
  createPageReaction,
  deletePageReaction,
} from "@/lib/apiClient";
import {
  forgetMyPageReactionId,
  getMyPageReactionId,
  rememberMyPageReactionId,
  saveReactionPreset,
  useMyPageReactions,
  useReactionPresets,
} from "@/lib/clientStorage";
import type { Stroke } from "@/types/drawing";
import type {
  PageReactionRecord,
  ReactionKind,
  ReactionPresetId,
  ReactionPresetMap,
} from "@/types/reaction";

export interface UsePageReactionsOptions {
  roomCode?: string;
  authorName: string;
  onReactionCreated?: (pageId: string, reaction: PageReactionRecord) => void;
  onReactionDeleted?: (pageId: string, reactionId: string) => void;
}

export interface UsePageReactionsReturn {
  presets: ReactionPresetMap;
  myPageReactions: Record<string, string>;
  isSubmitting: boolean;
  submittingKey: string | null;
  errorMessage: string | null;
  clearError: () => void;
  savePreset: (presetId: ReactionPresetId, strokes: Stroke[]) => void;
  sendReaction: (
    pageId: string,
    kind: ReactionKind,
    strokes: Stroke[],
  ) => Promise<boolean>;
  saveAndSendPreset: (
    pageId: string,
    presetId: ReactionPresetId,
    strokes: Stroke[],
  ) => Promise<boolean>;
  deleteReaction: (pageId: string, reactionId: string) => Promise<boolean>;
}

/**
 * 6種プリセットのローカル保存と、閲覧ページへのリアクション送信・状態管理を行うフック。
 */
export function usePageReactions({
  roomCode,
  authorName,
  onReactionCreated,
  onReactionDeleted,
}: UsePageReactionsOptions): UsePageReactionsReturn {
  const presets = useReactionPresets();
  const myPageReactions = useMyPageReactions();
  const [submittingKey, setSubmittingKey] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const clearError = useCallback(() => {
    setErrorMessage(null);
  }, []);

  const savePreset = useCallback(
    (presetId: ReactionPresetId, strokes: Stroke[]) => {
      saveReactionPreset(presetId, strokes);
    },
    [],
  );

  const sendReaction = useCallback(
    async (
      pageId: string,
      kind: ReactionKind,
      strokes: Stroke[],
    ): Promise<boolean> => {
      if (!roomCode || strokes.length === 0 || submittingKey !== null) {
        return false;
      }

      const nextKey = `${pageId}:${kind}`;
      setSubmittingKey(nextKey);
      setErrorMessage(null);

      try {
        const existingReactionId = getMyPageReactionId(pageId);
        const { reaction } = await createPageReaction(roomCode, pageId, {
          kind,
          authorName,
          strokes,
          ...(existingReactionId ? { replaceReactionId: existingReactionId } : {}),
        });
        rememberMyPageReactionId(pageId, reaction.id);
        onReactionCreated?.(pageId, reaction);
        setSubmittingKey(null);
        return true;
      } catch (err) {
        if (err instanceof ApiClientError) {
          setErrorMessage(err.message);
        } else {
          setErrorMessage(
            "リアクションの送信に失敗しました。時間をおいてお試しください。",
          );
        }
        setSubmittingKey(null);
        return false;
      }
    },
    [authorName, onReactionCreated, roomCode, submittingKey],
  );

  const saveAndSendPreset = useCallback(
    async (
      pageId: string,
      presetId: ReactionPresetId,
      strokes: Stroke[],
    ): Promise<boolean> => {
      if (strokes.length === 0) return false;
      saveReactionPreset(presetId, strokes);
      return sendReaction(pageId, presetId, strokes);
    },
    [sendReaction],
  );

  const deleteReaction = useCallback(
    async (pageId: string, reactionId: string): Promise<boolean> => {
      if (!roomCode || !reactionId || submittingKey !== null) {
        return false;
      }

      const nextKey = `${pageId}:delete:${reactionId}`;
      setSubmittingKey(nextKey);
      setErrorMessage(null);

      try {
        await deletePageReaction(roomCode, pageId, reactionId);
        forgetMyPageReactionId(pageId);
        onReactionDeleted?.(pageId, reactionId);
        setSubmittingKey(null);
        return true;
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 404) {
          forgetMyPageReactionId(pageId);
          onReactionDeleted?.(pageId, reactionId);
          setSubmittingKey(null);
          return true;
        }
        if (err instanceof ApiClientError) {
          setErrorMessage(err.message);
        } else {
          setErrorMessage(
            "リアクションの削除に失敗しました。時間をおいてお試しください。",
          );
        }
        setSubmittingKey(null);
        return false;
      }
    },
    [onReactionDeleted, roomCode, submittingKey],
  );

  return {
    presets,
    myPageReactions,
    isSubmitting: submittingKey !== null,
    submittingKey,
    errorMessage,
    clearError,
    savePreset,
    sendReaction,
    saveAndSendPreset,
    deleteReaction,
  };
}
