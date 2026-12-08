"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface UseTraceImageReturn {
  image: HTMLImageElement | null;
  isLoading: boolean;
  error: string | null;
  selectFile: (file: File | null) => void;
  clear: () => void;
}

/**
 * ローカルメモリ（ObjectURL）のみで下絵画像を管理するフック。
 * 差し替え・解除・読み込み失敗・アンマウント時に必ず URL.revokeObjectURL を呼び出して解放する。
 */
export function useTraceImage(): UseTraceImageReturn {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const objectUrlRef = useRef<string | null>(null);
  const loadTokenRef = useRef(0);

  const revokeCurrentUrl = useCallback(() => {
    if (objectUrlRef.current !== null) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  const clear = useCallback(() => {
    loadTokenRef.current += 1;
    revokeCurrentUrl();
    setImage(null);
    setIsLoading(false);
    setError(null);
  }, [revokeCurrentUrl]);

  const selectFile = useCallback(
    (file: File | null) => {
      if (!file) return;

      if (file.type !== "" && !file.type.startsWith("image/")) {
        setError("画像ファイルを選択してください。");
        return;
      }

      loadTokenRef.current += 1;
      const token = loadTokenRef.current;

      revokeCurrentUrl();
      const nextUrl = URL.createObjectURL(file);
      objectUrlRef.current = nextUrl;

      setIsLoading(true);
      setError(null);

      const img = new Image();
      img.onload = () => {
        if (token !== loadTokenRef.current) {
          URL.revokeObjectURL(nextUrl);
          return;
        }
        setImage(img);
        setIsLoading(false);
        setError(null);
      };

      img.onerror = () => {
        if (objectUrlRef.current === nextUrl) {
          objectUrlRef.current = null;
        }
        URL.revokeObjectURL(nextUrl);
        if (token !== loadTokenRef.current) return;
        setImage(null);
        setIsLoading(false);
        setError("画像を読み込めませんでした。別の画像をお試しください。");
      };

      img.src = nextUrl;
    },
    [revokeCurrentUrl],
  );

  useEffect(() => {
    return () => {
      loadTokenRef.current += 1;
      if (objectUrlRef.current !== null) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, []);

  return {
    image,
    isLoading,
    error,
    selectFile,
    clear,
  };
}
