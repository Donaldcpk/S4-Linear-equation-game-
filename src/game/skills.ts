import type { Grade } from "./math";

/** S4 sword skills. Easter-egg sin/cos/tan are not part of this list. */
export type BladeSkill = "heng" | "shu" | "xie" | "charge" | "fan" | "drag" | "flash" | "zhongshi";

export type CastKind = "tap" | "charge" | "drag" | "formula";

export type SkillDef = {
  id: BladeSkill;
  duelId: string;
  name: string;
  wall: string;
  cast: CastKind;
};

/** Two stars on the teaching duel unlocks the skill. One star does not. */
export const MASTERY_STARS = 2;

export const SKILL_ORDER: SkillDef[] = [
  { id: "heng", duelId: "qingzhu", name: "橫斬", wall: "橫牆", cast: "tap" },
  { id: "shu", duelId: "lizhu", name: "立柱", wall: "豎牆", cast: "tap" },
  { id: "xie", duelId: "chisui", name: "斜斬", wall: "對角衝", cast: "tap" },
  { id: "charge", duelId: "douya", name: "蓄力", wall: "陡斬", cast: "charge" },
  { id: "fan", duelId: "nifeng", name: "反向", wall: "反彈", cast: "tap" },
  { id: "drag", duelId: "shuangyin", name: "雙印", wall: "拖線", cast: "drag" },
  { id: "flash", duelId: "wuyin", name: "霧隱", wall: "點放", cast: "tap" },
  { id: "zhongshi", duelId: "diyu", name: "終式", wall: "最強", cast: "formula" },
];

const BY_ID = new Map(SKILL_ORDER.map((s) => [s.id, s]));
const BY_DUEL = new Map(SKILL_ORDER.map((s) => [s.duelId, s]));

export function skillDef(id: BladeSkill): SkillDef {
  return BY_ID.get(id) ?? SKILL_ORDER[0];
}

export function skillForDuel(duelId: string): SkillDef | null {
  return BY_DUEL.get(duelId) ?? null;
}

export function unlockedBlades(stars: Record<string, number> | undefined): BladeSkill[] {
  const book = stars ?? {};
  return SKILL_ORDER.filter((s) => (book[s.duelId] ?? 0) >= MASTERY_STARS).map((s) => s.id);
}

export function bossReady(stars: Record<string, number> | undefined): boolean {
  const book = stars ?? {};
  return SKILL_ORDER.every((s) => (book[s.duelId] ?? 0) >= MASTERY_STARS);
}

export const BOSS_ID = "boss";

/** Geometry and presentation, before a duel forces its own lesson tag. */
export function bladeForRound(round: {
  m: number;
  vertical?: number;
  item?: string;
  reveal?: string;
}): BladeSkill {
  if (round.item === "flash" || round.reveal === "flash") return "flash";
  if (round.item === "two-points" || round.item === "intercepts") return "drag";
  if (round.vertical != null) return "shu";
  if (Math.abs(round.m) < 1e-9) return "heng";
  if (Math.abs(round.m - 1) < 1e-6) return "xie";
  if (round.m < 0) return "fan";
  return "charge";
}

/** Steeper charge, steeper slope. Stops match the slopes the duels already use. */
export function chargeToSlope(charge: number): number {
  const stops = [1 / 2, 2 / 3, 1, 3 / 2, 2, 3];
  const t = Math.min(0.999, Math.max(0, charge));
  return stops[Math.floor(t * stops.length)] ?? stops[0];
}

export function wrongBladeGrade(): Grade {
  return {
    score: 0,
    band: "miss",
    damage: 0,
    counter: 34,
    dm: 0,
    dc: 0,
    comment: "招式不對。",
  };
}

export function snapStroke(line: { m: number; c: number; vertical?: number }): {
  m: number;
  c: number;
  vertical?: number;
} {
  if (line.vertical != null) {
    const k = Math.round(line.vertical);
    const snapped = k === 0 ? (line.vertical >= 0 ? 1 : -1) : Math.max(-3, Math.min(3, k));
    return { m: 0, c: 0, vertical: snapped };
  }
  const slopes = [0, 1 / 2, 2 / 3, 1, 3 / 2, 2, 3, -1 / 2, -2 / 3, -1, -3 / 2, -2, -3, 1 / 3, -1 / 3];
  let m = line.m;
  let best = Infinity;
  for (const slope of slopes) {
    const gap = Math.abs(slope - line.m);
    if (gap < best) {
      best = gap;
      m = slope;
    }
  }
  if (best > 0.35) m = line.m;
  const half = Math.round(line.c * 2) / 2;
  const c = Math.abs(line.c - half) < 0.28 ? half : line.c;
  return { m, c };
}

export function detectQuality(): "fine" | "lite" {
  if (typeof navigator === "undefined") return "fine";
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  if (typeof mem === "number" && mem > 0 && mem <= 2) return "lite";
  if ((navigator.hardwareConcurrency ?? 8) <= 2) return "lite";
  return "fine";
}
