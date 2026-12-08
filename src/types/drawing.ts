/**
 * 描画キャンバスの表示ビューポート（拡大率とパン位置）。
 * panX, panY はキャンバスコンテナの CSS px 単位。
 */
export interface CanvasViewport {
  scale: number;
  panX: number;
  panY: number;
}

/**
 * ストロークを構成する1点の座標と経過時間。
 * x, y はキャンバス幅・高さに対する割合 (0.0 〜 1.0) で管理する。
 */
export interface StrokePoint {
  x: number;
  y: number;
  /** セッション開始からの経過ミリ秒 */
  t: number;
}

/**
 * 1本の描画ストロークデータ。
 * 将来のリアルタイム同期・永続化を想定し、オプショナルな authorId を保持できる。
 */
export interface Stroke {
  id: string;
  color: string;
  /** キャンバス幅に対する線幅の割合 (例: 0.018) */
  sizeRatio: number;
  points: StrokePoint[];
  authorId?: string;
}

/** ページ台紙上に配置された1パーツの変換パラメータ */
export interface PagePartTransform {
  /** 台紙上の基準中心 X（台紙幅に対する割合。デフォルト 0.5） */
  x: number;
  /** 台紙上の基準中心 Y（台紙高さに対する割合。デフォルト 0.5） */
  y: number;
  /** 拡大率（1.0 = 等倍） */
  scale: number;
  /** 回転角（ラジアン、時計回り正） */
  rotation: number;
}

/** 1ページを構成する1回分（20秒）の描画パーツ */
export interface PageDrawingPart {
  id: string;
  strokes: Stroke[];
  transform: PagePartTransform;
}

/** DB の strokes JSONB カラムに保存する複数パーツ対応フォーマット */
export interface SerializedPageDrawingV2 {
  version: 2;
  parts: PageDrawingPart[];
}

/** お絵描きセッションの進行状態 */
export type SessionPhase = "waiting" | "drawing" | "finished";

/** 軌跡再生の状態 */
export type PlaybackStatus = "idle" | "playing" | "paused" | "completed";

/** 軌跡再生の再生倍率 */
export type PlaybackSpeed = 1 | 2 | 3;

/** いまの気分を表すタグ */
export interface MoodTag {
  id: string;
  label: string;
  emoji: string;
  badgeClass: string;
}

/** 落書きのひとことお題 */
export interface PromptOption {
  id: string;
  text: string;
}

/** 将来のルーム同期・シェア出力でも扱えるセッション文脈 */
export interface SessionContext {
  moodId: string;
  promptId: string;
  promptText: string;
  durationSec: number;
}

export interface BrushColor {
  id: string;
  label: string;
  hex: string;
}

export interface BrushSize {
  id: "thin" | "medium" | "thick";
  label: string;
  sizeRatio: number;
}
