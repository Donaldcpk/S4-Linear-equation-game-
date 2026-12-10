import type { PointMark } from "./math";
import type { BladeSkill } from "./skills";

export type Reveal = "formula" | "graph" | "points" | "flash";

/** write: student types the equation from the graph or givens. plot: student builds the graph from the equation. */
export type Ask = "write" | "plot";

export type ItemKind =
  "teach" | "graph-to-eq" | "eq-to-graph" | "point-slope" | "intercepts" | "two-points" | "flash";

export type Round = {
  m: number;
  c: number;
  /** Set for a vertical line x = vertical. */
  vertical?: number;
  reveal: Reveal;
  prompt: string;
  points?: PointMark[];
  ask: Ask;
  item: ItemKind;
  /** Earliest teaching beat. The prompt may show the target equation. */
  teach?: boolean;
  /** Sword skill this question belongs to. */
  blade?: BladeSkill;
  /** Player must select this blade before the answer counts. */
  requiresSkill?: boolean;
};

export type Duel = {
  id: string;
  name: string;
  epithet: string;
  accent: string;
  blurb: string;
  lesson: string;
  enemyQi: number;
  /** Player types the whole formula. No m / c fields. */
  freeform?: boolean;
};

export const ROUNDS_PER_DUEL = 3;

/**
 * Fixed nine-duel lesson order. The three rounds are generated per attempt
 * (see generate.ts) so the skill stays the same and the numbers change.
 */
export const DUELS: Duel[] = [
  {
    id: "qingzhu",
    name: "青竹",
    epithet: "緩斜之刃",
    accent: "#6ea88a",
    blurb: "剛入門的竹林劍客，劍路只肯緩緩斜出。",
    lesson: "斜線寫成 y = mx + c。這裡的斜率是 1/2 或 −1/2。",
    enemyQi: 96,
  },
  {
    id: "lizhu",
    name: "立柱",
    epithet: "陡斜之刃",
    accent: "#d8d2c8",
    blurb: "劍斜斜劈下，一步升兩格。",
    lesson: "斜線寫成 y = mx + c。這裡的斜率是 2 或 −2。",
    enemyQi: 96,
  },
  {
    id: "chisui",
    name: "赤穗",
    epithet: "等斜",
    accent: "#c4523a",
    blurb: "劍路永遠向右上，一步一格，不快不慢。",
    lesson: "m = 1：向右 1，向上 1。",
    enemyQi: 96,
  },
  {
    id: "douya",
    name: "陡崖",
    epithet: "看斜率",
    accent: "#d08a3a",
    blurb: "劍勢忽陡忽緩，專門考你的眼力。",
    lesson: "|m| 越大越陡。",
    enemyQi: 96,
  },
  {
    id: "nifeng",
    name: "逆風",
    epithet: "負斜率",
    accent: "#8aa4b8",
    blurb: "劍從左上劈到右下。",
    lesson: "m 為負，直線往右下。",
    enemyQi: 96,
  },
  {
    id: "shuangyin",
    name: "雙印",
    epithet: "兩點成線",
    accent: "#e2b15c",
    blurb: "不給你看整條氣脈，只留兩枚氣印。",
    lesson: "兩點定一線。",
    enemyQi: 96,
  },
  {
    id: "wuyin",
    name: "霧隱",
    epithet: "一瞬",
    accent: "#7dcec0",
    blurb: "氣脈只肯亮一瞬間。",
    lesson: "看交點，再看向右一格的升降。",
    enemyQi: 150,
  },
  {
    id: "wuming",
    name: "無銘",
    epithet: "終式",
    accent: "#e23b2b",
    blurb: "不留名的劍客。三劍之內，式子得自己寫。",
    lesson: "自己寫出式子。",
    enemyQi: 180,
  },
  {
    id: "diyu",
    name: "地獄",
    epithet: "無式",
    accent: "#9b1c1c",
    blurb: "沒有格子，也沒有現成的式子。",
    lesson: "自己寫出整條公式。",
    enemyQi: 120,
    freeform: true,
  },
];

export const ROUND_NAME = ["第一劍", "第二劍", "第三劍"];

export function isFinale(index: number) {
  const id = DUELS[index]?.id;
  return id === "wuyin" || id === "wuming";
}

export function guardSet(
  pool: { m: number; c: number; vertical?: number }[],
  duelIndex: number,
  roundIndex: number,
) {
  const source = pool.length > 0 ? pool : [{ m: 1, c: 0 }];
  const first = source[roundIndex % source.length] ?? source[0];
  if (!isFinale(duelIndex)) return [first];
  const swings = DUELS[duelIndex]?.id === "wuming" ? 2 : Math.min(2, roundIndex + 1);
  if (swings < 2) return [first];
  const second = source[(roundIndex + 1) % source.length] ?? first;
  return [first, second];
}
