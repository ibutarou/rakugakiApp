"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  buildXIntentUrl,
  canNativeShareFile,
  downloadShareFile,
  generateSharePng,
  getVideoRecordingSupport,
  recordStrokeReplayVideo,
  ShareExportError,
  shareFileNatively,
  type GeneratedShareAsset,
} from "@/lib/shareExport";
import type { PageDrawingPart, PlaybackSpeed, Stroke } from "@/types/drawing";

const VIDEO_SPEEDS: PlaybackSpeed[] = [1, 2, 3];

export interface ShareTarget {
  strokes: Stroke[];
  parts?: PageDrawingPart[];
  authorName?: string;
  roomName?: string;
  sourceLabel?: string;
  initialSpeed?: PlaybackSpeed;
}

interface ShareModalProps {
  target: ShareTarget;
  onClose: () => void;
}

type ShareMode = "image" | "video";

export function ShareModal({ target, onClose }: ShareModalProps) {
  const [mode, setMode] = useState<ShareMode>("image");
  const [videoSpeed, setVideoSpeed] = useState<PlaybackSpeed>(
    target.initialSpeed ?? 2,
  );

  const [imageStatus, setImageStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [imageAsset, setImageAsset] = useState<GeneratedShareAsset | null>(
    null,
  );
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);

  const [videoStatus, setVideoStatus] = useState<
    "idle" | "recording" | "ready" | "error"
  >("idle");
  const [videoProgress, setVideoProgress] = useState(0);
  const [videoAsset, setVideoAsset] = useState<GeneratedShareAsset | null>(
    null,
  );
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);

  const [isSharing, setIsSharing] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "info" | "success" | "warning";
    message: string;
    actionUrl?: string;
    actionLabel?: string;
  } | null>(null);

  const isBusyRef = useRef(false);
  const isMountedRef = useRef(true);
  const abortControllerRef = useRef<AbortController | null>(null);

  const videoSupport = useMemo(() => getVideoRecordingSupport(), []);
  const shareMeta = useMemo(
    () => ({
      title: target.roomName
        ? `${target.roomName} | らくがきタイマー`
        : "らくがきタイマー",
      text: target.authorName?.trim()
        ? `${target.authorName.trim()}さんの20秒らくがき`
        : "20秒のらくがきを描いたよ！",
    }),
    [target.authorName, target.roomName],
  );

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      abortControllerRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!imagePreviewUrl) return;
    return () => {
      URL.revokeObjectURL(imagePreviewUrl);
    };
  }, [imagePreviewUrl]);

  useEffect(() => {
    if (!videoPreviewUrl) return;
    return () => {
      URL.revokeObjectURL(videoPreviewUrl);
    };
  }, [videoPreviewUrl]);

  // 初回マウント時に完成画像（PNG）プレビューを非同期生成する
  useEffect(() => {
    let cancelled = false;

    void generateSharePng(
      target.strokes,
      {
        authorName: target.authorName,
        roomName: target.roomName,
      },
      { parts: target.parts },
    )
      .then((asset) => {
        const previewUrl = URL.createObjectURL(asset.blob);
        if (cancelled) {
          URL.revokeObjectURL(previewUrl);
          return;
        }
        setImageAsset(asset);
        setImagePreviewUrl(previewUrl);
        setImageError(null);
        setImageStatus("ready");
      })
      .catch((err) => {
        if (cancelled) return;
        const message =
          err instanceof Error
            ? err.message
            : "完成画像（PNG）の生成に失敗しました。";
        setImageError(message);
        setImageStatus("error");
      });

    return () => {
      cancelled = true;
    };
  }, [target.authorName, target.parts, target.roomName, target.strokes]);

  const isRecordingVideo = videoStatus === "recording";

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isRecordingVideo && !isSharing) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isRecordingVideo, isSharing, onClose]);

  const handleRetryImage = useCallback(async () => {
    if (isBusyRef.current) return;
    isBusyRef.current = true;
    setImageStatus("loading");
    setImageError(null);
    setFeedback(null);

    try {
      const asset = await generateSharePng(
        target.strokes,
        {
          authorName: target.authorName,
          roomName: target.roomName,
        },
        { parts: target.parts },
      );
      const previewUrl = URL.createObjectURL(asset.blob);
      if (!isMountedRef.current) {
        URL.revokeObjectURL(previewUrl);
        return;
      }
      setImageAsset(asset);
      setImagePreviewUrl(previewUrl);
      setImageStatus("ready");
    } catch (err) {
      if (!isMountedRef.current) return;
      const message =
        err instanceof Error
          ? err.message
          : "完成画像（PNG）の生成に失敗しました。";
      setImageError(message);
      setImageStatus("error");
    } finally {
      isBusyRef.current = false;
    }
  }, [target.authorName, target.parts, target.roomName, target.strokes]);

  const handleStartVideoRecording = useCallback(async () => {
    if (isBusyRef.current || !videoSupport.supported) return;

    isBusyRef.current = true;
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setFeedback(null);
    setVideoError(null);
    setVideoProgress(0);
    setVideoAsset(null);
    setVideoPreviewUrl(null);
    setVideoStatus("recording");

    try {
      const asset = await recordStrokeReplayVideo(target.strokes, {
        parts: target.parts,
        meta: {
          authorName: target.authorName,
          roomName: target.roomName,
        },
        speed: videoSpeed,
        signal: controller.signal,
        onProgress: (progress) => {
          if (isMountedRef.current) {
            setVideoProgress(progress);
          }
        },
      });

      const previewUrl = URL.createObjectURL(asset.blob);
      if (!isMountedRef.current) {
        URL.revokeObjectURL(previewUrl);
        return;
      }

      setVideoAsset(asset);
      setVideoPreviewUrl(previewUrl);
      setVideoProgress(1);
      setVideoStatus("ready");
    } catch (err) {
      if (!isMountedRef.current) return;
      if (err instanceof ShareExportError && err.code === "ABORTED") {
        setVideoStatus("idle");
        setVideoProgress(0);
        setFeedback({
          tone: "info",
          message: "軌跡動画の録画をキャンセルしました。",
        });
      } else {
        const message =
          err instanceof Error
            ? err.message
            : "軌跡動画の作成に失敗しました。完成画像（PNG）でのシェアをお試しください。";
        setVideoError(message);
        setVideoStatus("error");
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      isBusyRef.current = false;
    }
  }, [
    target.authorName,
    target.parts,
    target.roomName,
    target.strokes,
    videoSpeed,
    videoSupport.supported,
  ]);

  const handleCancelRecording = () => {
    abortControllerRef.current?.abort();
  };

  const handleChangeSpeed = (nextSpeed: PlaybackSpeed) => {
    if (isRecordingVideo || isSharing || nextSpeed === videoSpeed) return;
    setVideoSpeed(nextSpeed);
    setFeedback(null);
    if (videoStatus === "ready" || videoStatus === "error") {
      setVideoStatus("idle");
      setVideoProgress(0);
      setVideoAsset(null);
      setVideoPreviewUrl(null);
      setVideoError(null);
    }
  };

  const handleNativeShare = async (
    asset: GeneratedShareAsset | null,
    kindLabel: string,
  ) => {
    if (!asset || isBusyRef.current) return;
    isBusyRef.current = true;
    setIsSharing(true);
    setFeedback(null);

    try {
      const outcome = await shareFileNatively(asset.file, shareMeta);
      if (!isMountedRef.current) return;

      if (outcome.status === "shared") {
        setFeedback({
          tone: "success",
          message: `${kindLabel}をシェアしました！`,
        });
      } else if (outcome.status === "unsupported" || outcome.status === "failed") {
        setFeedback({
          tone: "warning",
          message: outcome.message,
        });
      }
    } finally {
      isBusyRef.current = false;
      if (isMountedRef.current) {
        setIsSharing(false);
      }
    }
  };

  const handleDownload = (
    asset: GeneratedShareAsset | null,
    kindLabel: string,
  ) => {
    if (!asset || isRecordingVideo || isSharing) return;
    const saved = downloadShareFile(asset.blob, asset.file.name);
    if (saved) {
      setFeedback({
        tone: "success",
        message: `${kindLabel}（${asset.formatLabel}）を保存しました。`,
      });
    } else {
      setFeedback({
        tone: "warning",
        message: "ファイルの保存を開始できませんでした。",
      });
    }
  };

  const handleShareToX = () => {
    if (isRecordingVideo || isSharing) return;
    const intentUrl = buildXIntentUrl({
      text: shareMeta.text,
      hashtags: ["らくがきタイマー"],
    });
    window.open(intentUrl, "_blank", "noopener,noreferrer");
    setFeedback({
      tone: "info",
      message:
        "Xの投稿画面を開きました。保存した写真・動画を添付して投稿できます。",
    });
  };

  const handleShareToInstagram = async (
    asset: GeneratedShareAsset | null,
    kindLabel: string,
  ) => {
    if (!asset || isRecordingVideo || isSharing) return;
    if (canNativeShareFile(asset.file, shareMeta)) {
      await handleNativeShare(asset, kindLabel);
      return;
    }

    const saved = downloadShareFile(asset.blob, asset.file.name);
    if (saved) {
      setFeedback({
        tone: "info",
        message: `Instagramはブラウザから直接ファイルを添付できないため、${kindLabel}（${asset.formatLabel}）を保存しました。Instagramアプリ等から投稿してください。`,
        actionUrl: "https://www.instagram.com/",
        actionLabel: "Instagramを開く",
      });
    } else {
      setFeedback({
        tone: "warning",
        message: `${kindLabel}の保存を開始できませんでした。`,
      });
    }
  };

  const renderSnsButtons = (
    asset: GeneratedShareAsset,
    kindLabel: string,
  ) => (
    <div className="grid grid-cols-2 gap-2 pt-0.5">
      <button
        type="button"
        disabled={isSharing}
        onClick={handleShareToX}
        className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-[#2D2926] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#1F1C1A] active:scale-[0.99] disabled:opacity-50"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-3.5 w-3.5 shrink-0 fill-current"
          aria-hidden="true"
        >
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
        <span>Xでポスト</span>
      </button>

      <button
        type="button"
        disabled={isSharing}
        onClick={() => void handleShareToInstagram(asset, kindLabel)}
        className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-[#C13584] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#A82B72] active:scale-[0.99] disabled:opacity-50"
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
          <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
          <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
          <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
        </svg>
        <span>Instagram</span>
      </button>
    </div>
  );

  const handleSwitchMode = (nextMode: ShareMode) => {
    if (isRecordingVideo || isSharing || nextMode === mode) return;
    setMode(nextMode);
    setFeedback(null);
  };

  const canShareImageNatively = imageAsset
    ? canNativeShareFile(imageAsset.file, shareMeta)
    : false;
  const canShareVideoNatively = videoAsset
    ? canNativeShareFile(videoAsset.file, shareMeta)
    : false;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#3D352E]/45 p-2 backdrop-blur-[1px] sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isRecordingVideo && !isSharing) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-modal-title"
        className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-[#FFFDF9] text-[#3D352E] shadow-xl"
      >
        {/* ヘッダー */}
        <div className="flex shrink-0 items-start justify-between gap-2 border-b border-[#EAE0D0] px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <h2 id="share-modal-title" className="text-base font-bold">
              SNSへシェア
            </h2>
            <p className="mt-0.5 truncate text-xs text-[#7A6D60]">
              {target.sourceLabel ? `${target.sourceLabel} · ` : ""}
              {target.strokes.length}画の作品を写真または動画で共有できます
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isRecordingVideo || isSharing}
            aria-label="閉じる"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FAF6F0] text-[#6E6256] transition hover:bg-[#EFE7DA] disabled:opacity-45"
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

        {/* スクロール可能な本体 */}
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-3 sm:px-5">
          {/* 形式切り替えタブ */}
          <div
            role="tablist"
            aria-label="シェア形式の選択"
            className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[#EFE7DA]/80 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "image"}
              disabled={isRecordingVideo || isSharing}
              onClick={() => handleSwitchMode("image")}
              className={`min-h-[44px] rounded-xl px-3 py-2 text-xs font-bold transition disabled:opacity-50 sm:text-sm ${
                mode === "image"
                  ? "bg-[#FFFDF9] text-[#3D352E] shadow-sm"
                  : "text-[#6E6256] hover:bg-[#FAF6F0]/60"
              }`}
            >
              写真（PNG）
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={mode === "video"}
              disabled={isRecordingVideo || isSharing}
              onClick={() => handleSwitchMode("video")}
              className={`min-h-[44px] rounded-xl px-3 py-2 text-xs font-bold transition disabled:opacity-50 sm:text-sm ${
                mode === "video"
                  ? "bg-[#FFFDF9] text-[#3D352E] shadow-sm"
                  : "text-[#6E6256] hover:bg-[#FAF6F0]/60"
              }`}
            >
              軌跡動画
            </button>
          </div>

          {/* フィードバックバナー */}
          {feedback && (
            <div
              role="status"
              className={`rounded-xl px-3.5 py-2.5 text-xs font-medium ${
                feedback.tone === "success"
                  ? "bg-[#E9F0E6] text-[#3E5E42]"
                  : feedback.tone === "warning"
                    ? "bg-[#F6E5DD] text-[#A54428]"
                    : "bg-[#EDF3F8] text-[#3F5F7B]"
              }`}
            >
              <p className="font-bold leading-relaxed">{feedback.message}</p>
              {feedback.actionUrl && feedback.actionLabel && (
                <a
                  href={feedback.actionUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-white/80 px-3 py-1 text-[11px] font-bold text-[#C13584] transition hover:bg-white"
                >
                  <span>{feedback.actionLabel}</span>
                </a>
              )}
            </div>
          )}

          {/* 写真（PNG）モード */}
          {mode === "image" && (
            <div role="tabpanel" aria-label="写真（PNG）" className="space-y-3">
              <div className="relative mx-auto aspect-[3/4] w-full max-w-[min(100%,calc(min(44dvh,360px)*3/4))] overflow-hidden rounded-2xl border border-[#EAE0D0] bg-[#FAF6F0]">
                {imageStatus === "loading" && (
                  <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center">
                    <span
                      aria-hidden="true"
                      className="h-6 w-6 animate-spin rounded-full border-2 border-[#D5C9B8] border-t-[#D97757]"
                    />
                    <p className="text-xs font-bold text-[#6E6256]">
                      PNG画像を生成中...
                    </p>
                  </div>
                )}

                {imageStatus === "ready" && imagePreviewUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={imagePreviewUrl}
                    alt="シェア用の完成画像プレビュー"
                    className="h-full w-full object-contain"
                  />
                )}

                {imageStatus === "error" && (
                  <div className="flex h-full flex-col items-center justify-center gap-2.5 p-4 text-center">
                    <p className="text-xs font-bold text-[#A54428]">
                      {imageError ?? "画像の生成に失敗しました。"}
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleRetryImage()}
                      className="min-h-[40px] rounded-full bg-[#D97757] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#C96747]"
                    >
                      もう一度生成する
                    </button>
                  </div>
                )}
              </div>

              {imageStatus === "ready" && imageAsset && (
                <div className="space-y-2">
                  {!canShareImageNatively && (
                    <p className="rounded-xl bg-[#FAF6F0] px-3 py-2 text-[11px] leading-relaxed text-[#6E6256]">
                      このブラウザは直接シェアに非対応です。PNG画像を保存してSNSへ投稿できます。
                    </p>
                  )}

                  {canShareImageNatively ? (
                    <>
                      <button
                        type="button"
                        disabled={isSharing}
                        onClick={() =>
                          void handleNativeShare(imageAsset, "写真（PNG）")
                        }
                        className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full bg-[#D97757] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#C96747] active:scale-[0.99] disabled:opacity-55"
                      >
                        <span>
                          {isSharing
                            ? "共有シートを開いています..."
                            : "写真（PNG）を共有"}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={isSharing}
                        onClick={() => handleDownload(imageAsset, "写真（PNG）")}
                        className="min-h-[44px] w-full rounded-full bg-[#EFE7DA] px-4 py-2 text-xs font-bold text-[#5E5348] transition hover:bg-[#E7DAC7] active:scale-[0.99] disabled:opacity-50 sm:text-sm"
                      >
                        PNGを保存
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleDownload(imageAsset, "写真（PNG）")}
                      className="min-h-[44px] w-full rounded-full bg-[#D97757] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#C96747] active:scale-[0.99] sm:text-sm"
                    >
                      PNG画像を保存
                    </button>
                  )}

                  {renderSnsButtons(imageAsset, "写真（PNG）")}
                </div>
              )}
            </div>
          )}

          {/* 軌跡動画モード */}
          {mode === "video" && (
            <div role="tabpanel" aria-label="軌跡動画" className="space-y-3">
              {!videoSupport.supported ? (
                <div className="space-y-3 rounded-2xl bg-[#F6E5DD]/80 p-4">
                  <p className="text-xs font-bold leading-relaxed text-[#A54428]">
                    {videoSupport.reason ??
                      "お使いのブラウザでは軌跡動画の作成に対応していません。"}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleSwitchMode("image")}
                    className="min-h-[44px] w-full rounded-full bg-[#D97757] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#C96747] sm:text-sm"
                  >
                    写真（PNG）を共有する
                  </button>
                </div>
              ) : (
                <>
                  {/* 倍速設定 */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FAF6F0] px-3 py-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#3D352E]">
                        録画の再生スピード
                      </p>
                      <p className="text-[11px] text-[#7A6D60]">
                        描き始めまでの空白時間をカットして録画します
                      </p>
                    </div>

                    <div
                      role="group"
                      aria-label="録画スピード"
                      className="flex shrink-0 items-center gap-0.5 rounded-full bg-[#EDF3F8] p-0.5"
                    >
                      {VIDEO_SPEEDS.map((spd) => {
                        const selected = videoSpeed === spd;
                        return (
                          <button
                            key={spd}
                            type="button"
                            disabled={isRecordingVideo || isSharing}
                            aria-pressed={selected}
                            onClick={() => handleChangeSpeed(spd)}
                            className={`min-h-[32px] rounded-full px-2.5 text-xs font-bold transition disabled:opacity-50 ${
                              selected
                                ? "bg-[#6A8EAE] text-white"
                                : "text-[#4C6D8A] hover:bg-[#DCE7F1]"
                            }`}
                          >
                            {spd}x
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* プレビュー／録画進行領域 */}
                  <div className="relative mx-auto aspect-[3/4] w-full max-w-[min(100%,calc(min(44dvh,360px)*3/4))] overflow-hidden rounded-2xl border border-[#EAE0D0] bg-[#FAF6F0]">
                    {videoStatus === "idle" && (
                      <div className="relative flex h-full w-full items-center justify-center">
                        {imagePreviewUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={imagePreviewUrl}
                            alt=""
                            aria-hidden="true"
                            className="h-full w-full object-contain opacity-30"
                          />
                        )}
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 p-4 text-center">
                          <p className="rounded-full bg-[#FFFDF9]/90 px-3 py-1 text-xs font-bold text-[#3D352E] shadow-sm">
                            {videoSpeed}x の描き順動画を録画できます
                          </p>
                          <p className="text-[11px] font-medium text-[#6E6256]">
                            下の「軌跡動画を作成」を押してください
                          </p>
                        </div>
                      </div>
                    )}

                    {videoStatus === "recording" && (
                      <div className="flex h-full flex-col items-center justify-center gap-3 p-5 text-center">
                        <span
                          aria-hidden="true"
                          className="h-7 w-7 animate-spin rounded-full border-2 border-[#D5C9B8] border-t-[#6A8EAE]"
                        />
                        <div className="w-full max-w-xs space-y-1.5">
                          <div className="flex items-center justify-between text-xs font-bold text-[#3F5F7B]">
                            <span>軌跡動画を録画中...</span>
                            <span className="tabular-nums">
                              {Math.round(videoProgress * 100)}%
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-[#D8E5F0]">
                            <div
                              className="h-full rounded-full bg-[#6A8EAE] transition-[width] duration-100"
                              style={{
                                width: `${Math.round(videoProgress * 100)}%`,
                              }}
                            />
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={handleCancelRecording}
                          className="min-h-[38px] rounded-full bg-[#EFE7DA] px-4 py-1.5 text-xs font-bold text-[#5E5348] transition hover:bg-[#E7DAC7]"
                        >
                          録画をキャンセル
                        </button>
                      </div>
                    )}

                    {videoStatus === "ready" && videoPreviewUrl && videoAsset && (
                      <>
                        <video
                          src={videoPreviewUrl}
                          controls
                          playsInline
                          muted
                          loop
                          className="h-full w-full object-contain"
                        />
                        <span className="pointer-events-none absolute right-2.5 top-2.5 rounded-full bg-[#3D352E]/75 px-2.5 py-0.5 text-[10px] font-bold text-[#FFFDF9]">
                          {videoAsset.formatLabel} · {videoSpeed}x
                        </span>
                      </>
                    )}

                    {videoStatus === "error" && (
                      <div className="flex h-full flex-col items-center justify-center gap-2.5 p-4 text-center">
                        <p className="text-xs font-bold leading-relaxed text-[#A54428]">
                          {videoError ??
                            "軌跡動画の作成に失敗しました。完成画像（PNG）でのシェアをお試しください。"}
                        </p>
                        <button
                          type="button"
                          onClick={() => handleSwitchMode("image")}
                          className="min-h-[40px] rounded-full bg-[#D97757] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#C96747]"
                        >
                          完成画像（PNG）でシェアする
                        </button>
                      </div>
                    )}
                  </div>

                  {/* 動画操作ボタン */}
                  {(videoStatus === "idle" || videoStatus === "error") && (
                    <button
                      type="button"
                      disabled={isRecordingVideo || isSharing}
                      onClick={() => void handleStartVideoRecording()}
                      className="min-h-[44px] w-full rounded-full bg-[#6A8EAE] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#5B7E9E] active:scale-[0.99] disabled:opacity-50"
                    >
                      {videoStatus === "error"
                        ? "もう一度軌跡動画を作成"
                        : "軌跡動画を作成"}
                    </button>
                  )}

                  {videoStatus === "recording" && (
                    <button
                      type="button"
                      disabled
                      className="min-h-[44px] w-full cursor-not-allowed rounded-full bg-[#6A8EAE]/60 px-4 py-2.5 text-sm font-bold text-white"
                    >
                      録画中... {Math.round(videoProgress * 100)}%
                    </button>
                  )}

                  {videoStatus === "ready" && videoAsset && (
                    <div className="space-y-2">
                      {!canShareVideoNatively && (
                        <p className="rounded-xl bg-[#FAF6F0] px-3 py-2 text-[11px] leading-relaxed text-[#6E6256]">
                          このブラウザでは動画ファイルの直接シェアに非対応です。動画を保存してSNSアプリから投稿するか、写真（PNG）で共有できます。
                        </p>
                      )}

                      {canShareVideoNatively ? (
                        <>
                          <button
                            type="button"
                            disabled={isSharing}
                            onClick={() =>
                              void handleNativeShare(videoAsset, "軌跡動画")
                            }
                            className="min-h-[44px] w-full rounded-full bg-[#D97757] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#C96747] active:scale-[0.99] disabled:opacity-55"
                          >
                            {isSharing
                              ? "共有シートを開いています..."
                              : "軌跡動画を共有"}
                          </button>

                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              disabled={isSharing}
                              onClick={() =>
                                handleDownload(videoAsset, "軌跡動画")
                              }
                              className="min-h-[44px] rounded-full bg-[#EFE7DA] px-3 py-2 text-xs font-bold text-[#5E5348] transition hover:bg-[#E7DAC7] disabled:opacity-50"
                            >
                              動画を保存
                            </button>
                            <button
                              type="button"
                              disabled={isSharing}
                              onClick={() => void handleStartVideoRecording()}
                              className="min-h-[44px] rounded-full bg-[#FAF6F0] px-3 py-2 text-xs font-bold text-[#5E5348] ring-1 ring-[#EAE0D0] transition hover:bg-[#EFE7DA] disabled:opacity-50"
                            >
                              作り直す
                            </button>
                          </div>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              handleDownload(videoAsset, "軌跡動画")
                            }
                            className="min-h-[44px] w-full rounded-full bg-[#D97757] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#C96747] active:scale-[0.99]"
                          >
                            動画を保存（{videoAsset.formatLabel}）
                          </button>

                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => handleSwitchMode("image")}
                              className="min-h-[44px] rounded-full bg-[#E9F0E6] px-3 py-2 text-xs font-bold text-[#3E5E42] transition hover:bg-[#DCE8D8]"
                            >
                              写真で共有
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleStartVideoRecording()}
                              className="min-h-[44px] rounded-full bg-[#FAF6F0] px-3 py-2 text-xs font-bold text-[#5E5348] ring-1 ring-[#EAE0D0] transition hover:bg-[#EFE7DA]"
                            >
                              作り直す
                            </button>
                          </div>
                        </>
                      )}

                      {renderSnsButtons(videoAsset, "軌跡動画")}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* フッター */}
        <div className="shrink-0 border-t border-[#EAE0D0] bg-[#FAF6F0]/80 px-4 py-3 sm:px-5">
          <button
            type="button"
            disabled={isRecordingVideo || isSharing}
            onClick={onClose}
            className="min-h-[42px] w-full rounded-full bg-[#EFE7DA] px-4 py-2 text-xs font-bold text-[#5E5348] transition hover:bg-[#E7DAC7] disabled:opacity-45 sm:text-sm"
          >
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
}
