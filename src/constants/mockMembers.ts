import type { Stroke, StrokePoint } from "@/types/drawing";
import type { RoomMember } from "@/types/member";

function buildCirclePoints(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  startMs: number,
  durationMs: number,
  steps = 18,
): StrokePoint[] {
  const points: StrokePoint[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const angle = (i / steps) * Math.PI * 2;
    points.push({
      x: cx + Math.cos(angle) * rx,
      y: cy + Math.sin(angle) * ry,
      t: Math.round(startMs + (i / steps) * durationMs),
    });
  }
  return points;
}

function buildPolylinePoints(
  coords: ReadonlyArray<[number, number]>,
  startMs: number,
  durationMs: number,
): StrokePoint[] {
  const count = Math.max(1, coords.length - 1);
  return coords.map(([x, y], index) => ({
    x,
    y,
    t: Math.round(startMs + (index / count) * durationMs),
  }));
}

const SMILE_STROKES: Stroke[] = [
  {
    id: "mock-smile-face",
    color: "#D97757",
    sizeRatio: 0.02,
    points: buildCirclePoints(0.5, 0.5, 0.26, 0.28, 800, 3200),
  },
  {
    id: "mock-smile-eye-l",
    color: "#3D352E",
    sizeRatio: 0.022,
    points: buildPolylinePoints(
      [
        [0.4, 0.43],
        [0.4, 0.46],
      ],
      4800,
      500,
    ),
  },
  {
    id: "mock-smile-eye-r",
    color: "#3D352E",
    sizeRatio: 0.022,
    points: buildPolylinePoints(
      [
        [0.6, 0.43],
        [0.6, 0.46],
      ],
      5800,
      500,
    ),
  },
  {
    id: "mock-smile-mouth",
    color: "#D97757",
    sizeRatio: 0.018,
    points: buildPolylinePoints(
      [
        [0.39, 0.58],
        [0.45, 0.64],
        [0.5, 0.66],
        [0.55, 0.64],
        [0.61, 0.58],
      ],
      7000,
      2400,
    ),
  },
];

const STAR_HOUSE_STROKES: Stroke[] = [
  {
    id: "mock-house-roof",
    color: "#6B8E6E",
    sizeRatio: 0.02,
    points: buildPolylinePoints(
      [
        [0.24, 0.48],
        [0.5, 0.24],
        [0.76, 0.48],
      ],
      1200,
      3000,
    ),
  },
  {
    id: "mock-house-body",
    color: "#3D352E",
    sizeRatio: 0.018,
    points: buildPolylinePoints(
      [
        [0.3, 0.48],
        [0.3, 0.78],
        [0.7, 0.78],
        [0.7, 0.48],
      ],
      4800,
      3600,
    ),
  },
  {
    id: "mock-house-door",
    color: "#D9A441",
    sizeRatio: 0.018,
    points: buildPolylinePoints(
      [
        [0.45, 0.78],
        [0.45, 0.6],
        [0.55, 0.6],
        [0.55, 0.78],
      ],
      9200,
      2600,
    ),
  },
  {
    id: "mock-house-sun",
    color: "#D97757",
    sizeRatio: 0.016,
    points: buildCirclePoints(0.76, 0.24, 0.07, 0.07, 12600, 2200, 12),
  },
];

const CLOUD_FLOWER_STROKES: Stroke[] = [
  {
    id: "mock-flower-stem",
    color: "#6B8E6E",
    sizeRatio: 0.018,
    points: buildPolylinePoints(
      [
        [0.5, 0.8],
        [0.49, 0.64],
        [0.5, 0.5],
      ],
      1000,
      2400,
    ),
  },
  {
    id: "mock-flower-leaf",
    color: "#6B8E6E",
    sizeRatio: 0.016,
    points: buildPolylinePoints(
      [
        [0.5, 0.68],
        [0.62, 0.62],
        [0.58, 0.72],
        [0.5, 0.68],
      ],
      4000,
      2200,
    ),
  },
  {
    id: "mock-flower-petals",
    color: "#9B7E9E",
    sizeRatio: 0.022,
    points: buildCirclePoints(0.5, 0.4, 0.14, 0.14, 7000, 3800, 16),
  },
  {
    id: "mock-flower-center",
    color: "#D9A441",
    sizeRatio: 0.028,
    points: buildCirclePoints(0.5, 0.4, 0.04, 0.04, 11400, 1800, 10),
  },
];

const MOCK_MEMBER_TEMPLATES: Omit<RoomMember, "isSelf">[] = [
  {
    id: "member-haru",
    name: "はる",
    accentClass: "border-[#C9DBC4] bg-[#E9F0E6] text-[#4E6E52]",
    promptText: "にっこりスマイル",
    postedAgo: "3分前",
    strokes: SMILE_STROKES,
  },
  {
    id: "member-sora",
    name: "そら",
    accentClass: "border-[#C4D6E5] bg-[#E6EEF4] text-[#4C6D8A]",
    promptText: "おひさまとおうち",
    postedAgo: "12分前",
    strokes: STAR_HOUSE_STROKES,
  },
  {
    id: "member-mugi",
    name: "むぎ",
    accentClass: "border-[#D4CBE2] bg-[#EFEAF5] text-[#66557B]",
    promptText: "ひとりんのお花",
    postedAgo: "25分前",
    strokes: CLOUD_FLOWER_STROKES,
  },
];

/**
 * ルーム人数に応じたモックメンバー一覧を生成する（自分以外の最大3人）。
 */
export function getMockRoomMembers(memberCount = 3): RoomMember[] {
  const peerCount = Math.min(
    MOCK_MEMBER_TEMPLATES.length,
    Math.max(1, memberCount - 1),
  );

  return MOCK_MEMBER_TEMPLATES.slice(0, peerCount).map((member) => ({
    ...member,
    isSelf: false,
  }));
}
