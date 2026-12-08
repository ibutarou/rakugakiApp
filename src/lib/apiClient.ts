import type {
  CreateReactionInput,
  PageReactionRecord,
} from "@/types/reaction";
import type {
  ApiErrorCode,
  ApiErrorPayload,
  CreatePageInput,
  CreateRoomInput,
  DrawingPageRecord,
  RoomDetailResponse,
  RoomSummary,
} from "@/types/room";

export class ApiClientError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;
  readonly hint?: string;

  constructor(
    code: ApiErrorCode,
    message: string,
    status: number,
    hint?: string,
  ) {
    super(message);
    this.name = "ApiClientError";
    this.code = code;
    this.status = status;
    this.hint = hint;
  }
}

async function requestJson<T>(
  input: string,
  init?: RequestInit,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(input, {
      ...init,
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    throw new ApiClientError(
      "NETWORK_ERROR",
      "サーバーに接続できませんでした。通信環境をご確認のうえ再試行してください。",
      0,
    );
  }

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const errorPayload = (data as Partial<ApiErrorPayload> | null)?.error;
    if (errorPayload && typeof errorPayload.message === "string") {
      throw new ApiClientError(
        errorPayload.code ?? "DB_ERROR",
        errorPayload.message,
        response.status,
        errorPayload.hint,
      );
    }

    throw new ApiClientError(
      response.status === 404 ? "NOT_FOUND" : "DB_ERROR",
      "データの読み込みに失敗しました。しばらく待ってから再試行してください。",
      response.status,
    );
  }

  return data as T;
}

export async function fetchRooms(
  signal?: AbortSignal,
): Promise<{ rooms: RoomSummary[]; serverTime: string }> {
  return requestJson<{ rooms: RoomSummary[]; serverTime: string }>(
    "/api/rooms",
    { method: "GET", signal },
  );
}

export async function createRoom(
  input: CreateRoomInput,
): Promise<{ room: RoomSummary }> {
  return requestJson<{ room: RoomSummary }>("/api/rooms", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function fetchRoomDetail(
  code: string,
  signal?: AbortSignal,
): Promise<RoomDetailResponse> {
  return requestJson<RoomDetailResponse>(
    `/api/rooms/${encodeURIComponent(code)}`,
    { method: "GET", signal },
  );
}

export async function createRoomPage(
  code: string,
  input: CreatePageInput,
): Promise<{ page: DrawingPageRecord }> {
  return requestJson<{ page: DrawingPageRecord }>(
    `/api/rooms/${encodeURIComponent(code)}/pages`,
    {
      method: "POST",
      body: JSON.stringify(input),
    },
  );
}

export async function createPageReaction(
  code: string,
  pageId: string,
  input: CreateReactionInput,
): Promise<{ reaction: PageReactionRecord }> {
  return requestJson<{ reaction: PageReactionRecord }>(
    `/api/rooms/${encodeURIComponent(code)}/pages/${encodeURIComponent(pageId)}/reactions`,
    {
      method: "POST",
      body: JSON.stringify(input),
    },
  );
}
