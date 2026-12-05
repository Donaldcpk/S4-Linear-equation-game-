import type { ItemKind, Round } from "./campaign";
import { bladeForRound, skillForDuel, type BladeSkill } from "./skills";
import {
  clipLine,
  fmt,
  formatEq,
  formatLine,
  X_MAX,
  X_MIN,
  Y_MAX,
  Y_MIN,
  type StrokeLine,
} from "./math";

/**
 * Same-skill generators for the nine duels and for practice tiers.
 * Lines stay inside the class graph (x −4..4, y −3..3). After the first
 * teaching sword of 青竹 and 立柱, a write-prompt does not contain the
 * target equation. Equation→graph items show the equation because that
 * is the question, and the line stays hidden until the strike lands.
 */

export type Rng = () => number;

export type Tier = "basic" | "mid" | "challenge";

export const TIER_LABEL: Record<Tier, string> = {
  basic: "基礎",
  mid: "中等",
  challenge: "挑戰",
};

export type PracticeKind =
  | "vertical"
  | "horizontal"
  | "graph"
  | "plot"
  | "point-slope"
  | "intercepts"
  | "two-points"
  | "flash";

type Q = { n: number; d: number };
type Hint = "plain" | "m1";

const PRACTICE_TABLE: Record<Tier, { kind: PracticeKind; w: number }[]> = {
  basic: [
    { kind: "vertical", w: 18 },
    { kind: "horizontal", w: 18 },
    { kind: "graph", w: 24 },
    { kind: "plot", w: 18 },
    { kind: "point-slope", w: 22 },
  ],
  mid: [
    { kind: "vertical", w: 10 },
    { kind: "graph", w: 22 },
    { kind: "plot", w: 16 },
    { kind: "point-slope", w: 20 },
    { kind: "intercepts", w: 16 },
    { kind: "two-points", w: 16 },
  ],
  challenge: [
    { kind: "vertical", w: 8 },
    { kind: "graph", w: 14 },
    { kind: "plot", w: 14 },
    { kind: "point-slope", w: 16 },
    { kind: "intercepts", w: 14 },
    { kind: "two-points", w: 16 },
    { kind: "flash", w: 18 },
  ],
};

const BASIC_SLOPE = [q(1), q(-1), q(1, 2), q(-1, 2)];
const MID_SLOPE = [...BASIC_SLOPE, q(2, 3), q(-2, 3), q(3, 2), q(-3, 2), q(2), q(-2)];
const HARD_SLOPE = [...MID_SLOPE, q(3), q(-3), q(1, 3), q(-1, 3)];
const POSITIVE = [q(1, 2), q(2, 3), q(3, 2), q(1), q(2), q(3)];
const NEGATIVE = [q(-1, 2), q(-2, 3), q(-3, 2), q(-1), q(-2), q(-3)];
const CUTS = [-2, -1, 0, 1, 2];

export function practiceKinds(tier: Tier): PracticeKind[] {
  return PRACTICE_TABLE[tier].map((row) => row.kind);
}

export function lineKey(r: { m: number; c: number; vertical?: number }): string {
  if (r.vertical != null && Number.isFinite(r.vertical)) return `v:${Math.round(r.vertical * 12)}`;
  return `m:${Math.round(r.m * 12)}:c:${Math.round(r.c * 12)}`;
}

export function showsTargetEquation(round: Round): boolean {
  const eq = norm(formatLine(round.m, round.c, round.vertical));
  return norm(round.prompt).includes(eq);
}

export function validRound(round: Round): boolean {
  if (!round.prompt.trim()) return false;
  if (round.vertical != null) {
    if (!visibleVertical(round.vertical)) return false;
  } else if (!visibleLine(round.m, round.c)) return false;
  const pts = round.points ?? [];
  for (const p of pts) {
    if (!pointInside(p)) return false;
    if (round.vertical != null) {
      if (Math.abs(p.x - round.vertical) > 1e-4) return false;
    } else if (Math.abs(p.y - (round.m * p.x + round.c)) > 1e-4) return false;
  }
  if ((round.item === "two-points" || round.item === "intercepts") && pts.length < 2) return false;
  if (round.item === "point-slope") {
    if (pts.length < 1 || !round.prompt.includes("斜率")) return false;
  }
  if (pts.length >= 2) {
    const gap = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    if (gap < 0.9) return false;
  }
  if (round.item === "intercepts") {
    const onX = pts.some((p) => Math.abs(p.y) < 1e-6 && Math.abs(p.x) > 1e-6);
    const onY = pts.some((p) => Math.abs(p.x) < 1e-6 && Math.abs(p.y) > 1e-6);
    if (!onX || !onY) return false;
  }
  const shown = showsTargetEquation(round);
  if (round.teach || round.ask === "plot") {
    if (!shown) return false;
  } else if (shown) return false;
  if (round.ask === "plot" && round.item !== "eq-to-graph") return false;
  if (round.teach && round.item !== "teach") return false;
  if (!round.teach && round.item === "teach") return false;
  return true;
}

export function roundFitsTier(tier: Tier, round: Round): boolean {
  if (!validRound(round) || round.teach) return false;
  if (round.item === "flash" && tier !== "challenge") return false;
  if (tier === "basic" && (round.item === "intercepts" || round.item === "two-points")) return false;
  if (round.vertical != null) {
    const abs = Math.abs(round.vertical);
    return tier === "basic" ? abs >= 1 && abs <= 2 : abs >= 1 && abs <= 3;
  }
  const pool = tier === "basic" ? [q(0), ...BASIC_SLOPE] : tier === "mid" ? [q(0), ...MID_SLOPE] : [q(0), ...HARD_SLOPE];
  return pool.some((s) => Math.abs(qNum(s) - round.m) < 1e-6);
}

export function generateDuelRounds(duelId: string, rng: Rng = Math.random, unlocked: BladeSkill[] = []): Round[] {
  const raw = rawDuelRounds(duelId, rng);
  return tagRounds(duelId, mixThird(duelId, raw, rng, unlocked));
}

export function generateBossRounds(rng: Rng = Math.random): Round[] {
  const skills: BladeSkill[] = ["heng", "shu", "xie", "charge", "fan", "drag", "flash", "zhongshi"];
  const picked = shuffled(rng, skills).slice(0, 3);
  const used = new Set<string>();
  return picked.map((skill) => {
    const round = roundForBlade(skill, rng, used);
    used.add(lineKey(round));
    return round;
  });
}

export function roundForBlade(skill: BladeSkill, rng: Rng, avoid: Set<string> = new Set()): Round {
  const bag = optionsForBlade(skill).filter((r) => validRound(r) && !r.teach && r.ask === "write");
  const fresh = bag.filter((r) => !avoid.has(lineKey(r)));
  const pool = fresh.length ? fresh : bag;
  const base = pool.length ? pick(rng, pool) : fallbackPractice();
  return { ...base, blade: skill, requiresSkill: true, teach: false };
}

function rawDuelRounds(duelId: string, rng: Rng): Round[] {
  switch (duelId) {
    case "qingzhu":
      return threeCuts(rng).map((c, i) => horizontalRound(c, (["teach", "read", "plot"] as const)[i]));
    case "lizhu":
      return threeK(rng, [-3, -2, -1, 1, 2, 3]).map((k, i) => verticalRound(k, (["teach", "read", "plot"] as const)[i]));
    case "chisui":
      return buildFromSlopes(rng, [q(1), q(1), q(1)], ["graph-to-eq", "point-slope", "eq-to-graph"], "m1");
    case "douya":
      return buildFromSlopes(
        rng,
        pickDistinct(rng, POSITIVE, 3, (s) => s.d !== 1),
        ["graph-to-eq", "point-slope", "eq-to-graph"],
        "plain",
      );
    case "nifeng":
      return buildFromSlopes(
        rng,
        pickDistinct(rng, NEGATIVE, 3, (s) => s.d !== 1),
        ["graph-to-eq", "point-slope", "eq-to-graph"],
        "plain",
      );
    case "shuangyin":
      return buildFromSlopes(rng, pairSlopes(rng, true), ["two-points", "two-points", "intercepts"], "plain");
    case "wuyin":
      return buildFromSlopes(
        rng,
        pickDistinct(rng, HARD_SLOPE.filter((s) => s.n !== 0), 3, (s) => s.d !== 1),
        ["flash", "flash", "eq-to-graph"],
        "plain",
      );
    case "wuming":
      return buildFromSlopes(
        rng,
        pickDistinct(rng, HARD_SLOPE.filter((s) => s.n !== 0), 3, (s) => s.d !== 1),
        ["point-slope", "two-points", "flash"],
        "plain",
      );
    case "diyu":
      return buildFromSlopes(rng, pairSlopes(rng, true), ["two-points", "point-slope", "intercepts"], "plain");
    default:
      return threeCuts(rng).map((c, i) => horizontalRound(c, (["teach", "read", "plot"] as const)[i]));
  }
}

function tagRounds(duelId: string, rounds: Round[]): Round[] {
  const own = skillForDuel(duelId);
  return rounds.map((round) => {
    if (round.requiresSkill && round.blade) return round;
    if (duelId === "diyu") return { ...round, blade: "zhongshi" };
    if (own && duelId !== "wuming") return { ...round, blade: own.id };
    return { ...round, blade: bladeForRound(round) };
  });
}

function mixThird(duelId: string, rounds: Round[], rng: Rng, unlocked: BladeSkill[]): Round[] {
  if (duelId === "qingzhu" || rounds.length < 3) return rounds;
  const own = skillForDuel(duelId)?.id;
  const pool = unlocked.filter((id) => id !== own);
  if (!pool.length) return rounds;
  const skill = pick(rng, pool);
  const avoid = new Set(rounds.map(lineKey));
  const mixed = roundForBlade(skill, rng, avoid);
  const next = [...rounds];
  next[2] = mixed;
  return next;
}

function optionsForBlade(skill: BladeSkill): Round[] {
  if (skill === "heng") return CUTS.map((c) => horizontalRound(c, "read"));
  if (skill === "shu") return [-3, -2, -1, 1, 2, 3].map((k) => verticalRound(k, "read"));
  if (skill === "xie") return graphRounds(q(1), "graph", "m1");
  if (skill === "charge") return [q(1, 2), q(2, 3), q(3, 2), q(2), q(3)].flatMap((m) => graphRounds(m, "graph", "plain"));
  if (skill === "fan") return [q(-1, 2), q(-2, 3), q(-1), q(-3, 2), q(-2)].flatMap((m) => graphRounds(m, "graph", "plain"));
  if (skill === "drag") return [q(1), q(-1), q(1, 2), q(2, 3), q(-3, 2)].flatMap((m) => twoPointRounds(m));
  if (skill === "flash") return [q(2, 3), q(-3, 2), q(2), q(-1)].flatMap((m) => graphRounds(m, "flash", "plain"));
  return [q(1, 2), q(-2, 3), q(3, 2), q(-1)].flatMap((m) => twoPointRounds(m));
}

export function generateGuardPool(duelId: string, rounds: Round[], rng: Rng = Math.random): StrokeLine[] {
  const used = new Set(rounds.map(lineKey));
  const options = guardChoices(duelId).filter((line) => linePlayable(line));
  const pool: StrokeLine[] = [];
  const bag = shuffled(rng, options);
  for (const line of bag) {
    if (pool.length >= 3) break;
    const key = lineKey(line);
    if (used.has(key)) continue;
    used.add(key);
    pool.push(line);
  }
  for (const line of options) {
    if (pool.length >= 3) break;
    pool.push(line);
  }
  while (pool.length < 3) pool.push({ m: 0, c: 0 });
  return pool.slice(0, 3);
}

export function generatePractice(tier: Tier, prev: Round | null, rng: Rng = Math.random): Round {
  const avoid = prev ? lineKey(prev) : null;
  let last: Round | null = null;
  for (let i = 0; i < 24; i++) {
    const kind = weighted(rng, PRACTICE_TABLE[tier]).kind;
    const round = buildPractice(tier, kind, rng, avoid);
    if (!round) continue;
    last = round;
    if (!avoid || lineKey(round) !== avoid) return round;
  }
  return last ?? fallbackPractice();
}

export function generatePracticeKind(
  tier: Tier,
  kind: PracticeKind,
  rng: Rng = Math.random,
  prev: Round | null = null,
): Round {
  return buildPractice(tier, kind, rng, prev ? lineKey(prev) : null) ?? fallbackPractice();
}

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildPractice(tier: Tier, kind: PracticeKind, rng: Rng, avoid: string | null): Round | null {
  if (kind === "vertical") return oneOf(rng, verticalKs(tier).map((k) => verticalRound(k, "read")), avoid);
  if (kind === "horizontal") return oneOf(rng, CUTS.map((c) => horizontalRound(c, "read")), avoid);
  if (kind === "plot") {
    const bag = [
      ...CUTS.map((c) => horizontalRound(c, "plot")),
      ...verticalKs(tier).map((k) => verticalRound(k, "plot")),
      ...tierSlopes(tier).flatMap((m) => plotRounds(m)),
    ];
    return oneOf(rng, bag.filter(validRound), avoid);
  }
  const item = itemOf(kind);
  const slopes = tierSlopes(tier).filter((m) => optionsFor(m, item, "plain").length > 0);
  const bag = shuffled(rng, slopes)
    .slice(0, 5)
    .flatMap((m) => optionsFor(m, item, "plain"));
  return oneOf(rng, bag, avoid);
}

function itemOf(kind: PracticeKind): ItemKind {
  if (kind === "plot") return "eq-to-graph";
  if (kind === "point-slope") return "point-slope";
  if (kind === "intercepts") return "intercepts";
  if (kind === "two-points") return "two-points";
  if (kind === "flash") return "flash";
  return "graph-to-eq";
}

function tierSlopes(tier: Tier): Q[] {
  if (tier === "basic") return BASIC_SLOPE;
  if (tier === "mid") return MID_SLOPE;
  return HARD_SLOPE;
}

function verticalKs(tier: Tier): number[] {
  return tier === "basic" ? [-2, -1, 1, 2] : [-3, -2, -1, 1, 2, 3];
}

function fallbackPractice(): Round {
  return {
    m: 1,
    c: 0,
    reveal: "graph",
    ask: "write",
    item: "graph-to-eq",
    prompt: "上坡。先讀截距，再看向右一格升多少。",
  };
}

function threeCuts(rng: Rng): number[] {
  return shuffled(rng, CUTS).slice(0, 3);
}

function threeK(rng: Rng, ks: number[]): number[] {
  return shuffled(rng, ks).slice(0, 3);
}

function pairSlopes(rng: Rng, wantFraction: boolean): Q[] {
  const pool = HARD_SLOPE.filter((s) => s.n !== 0);
  const two = pool.filter((s) => optionsFor(s, "two-points", "plain").length > 0);
  const cuts = pool.filter((s) => optionsFor(s, "intercepts", "plain").length > 0);
  const fracs = two.filter((s) => s.d !== 1);
  const first = pick(rng, wantFraction && fracs.length ? fracs : two);
  const secondPool = two.filter((s) => !qEq(s, first));
  const second = pick(rng, secondPool.length ? secondPool : two);
  const thirdPool = cuts.filter((s) => !qEq(s, first) && !qEq(s, second));
  const third = pick(rng, thirdPool.length ? thirdPool : cuts);
  return [first, second, third];
}

function buildFromSlopes(rng: Rng, slopes: Q[], items: ItemKind[], hint: Hint): Round[] {
  const used = new Set<string>();
  return items.map((item, i) => {
    const options = optionsFor(slopes[i] ?? slopes[0], item, hint).filter((r) => !used.has(lineKey(r)));
    const round = options.length ? pickRound(rng, item, options) : fallbackRound(slopes[i] ?? q(1), item, hint, used);
    used.add(lineKey(round));
    return round;
  });
}

function pickRound(rng: Rng, item: ItemKind, options: Round[]): Round {
  let pool = options;
  if (item === "point-slope") {
    const off = options.filter((r) => (r.points?.[0]?.x ?? 0) !== 0);
    if (off.length) pool = off;
  } else if (item === "two-points" || item === "intercepts") {
    const calm = options.filter(
      (r) => Math.abs(r.c) <= 2 && (r.points ?? []).every((p) => Math.abs(p.y) <= 2 && Math.abs(p.x) <= 3),
    );
    if (calm.length) pool = calm;
  }
  return pick(rng, pool);
}

function fallbackRound(slope: Q, item: ItemKind, hint: Hint, used: Set<string>): Round {
  const fresh = optionsFor(slope, item, hint).filter((r) => !used.has(lineKey(r)));
  if (fresh.length) return fresh[0];
  const any = optionsFor(slope, item, hint);
  if (any.length) return any[0];
  return fallbackPractice();
}

function optionsFor(m: Q, item: ItemKind, hint: Hint): Round[] {
  if (item === "graph-to-eq") return graphRounds(m, "graph", hint);
  if (item === "flash") return graphRounds(m, "flash", hint);
  if (item === "eq-to-graph") return plotRounds(m);
  if (item === "point-slope") return pointSlopeRounds(m);
  if (item === "two-points") return twoPointRounds(m);
  if (item === "intercepts") return interceptRounds(m);
  return [];
}

function graphRounds(m: Q, reveal: "graph" | "flash", hint: Hint): Round[] {
  const mn = qNum(m);
  const out: Round[] = [];
  for (const c of CUTS) {
    if (!visibleLine(mn, c)) continue;
    const round: Round = {
      m: mn,
      c,
      reveal,
      ask: "write",
      item: reveal === "flash" ? "flash" : "graph-to-eq",
      prompt: reveal === "flash" ? flashPrompt(mn) : readPrompt(mn, hint),
    };
    if (validRound(round)) out.push(round);
  }
  return out;
}

function plotRounds(m: Q): Round[] {
  const mn = qNum(m);
  const out: Round[] = [];
  for (const c of CUTS) {
    if (!visibleLine(mn, c)) continue;
    const round: Round = {
      m: mn,
      c,
      reveal: "formula",
      ask: "plot",
      item: "eq-to-graph",
      prompt: `畫上氣幕。${formatEq(mn, c)}`,
    };
    if (validRound(round)) out.push(round);
  }
  return out;
}

function pointSlopeRounds(m: Q): Round[] {
  const mn = qNum(m);
  const out: Round[] = [];
  for (const x of [-3, -2, -1, 0, 1, 2, 3]) {
    for (const y of [-2, -1, 0, 1, 2]) {
      const c = qAdd(q(y), qMul(q(-x), m));
      if (c.d > 4) continue;
      const cn = qNum(c);
      if (Math.abs(cn) > 3.01) continue;
      if (!visibleLine(mn, cn)) continue;
      const round: Round = {
        m: mn,
        c: cn,
        reveal: "points",
        ask: "write",
        item: "point-slope",
        points: [{ x, y, name: "甲" }],
        prompt: `過 (${fmt(x)}, ${fmt(y)})，斜率 ${fmt(mn)}。`,
      };
      if (validRound(round)) out.push(round);
    }
  }
  return out;
}

function twoPointRounds(m: Q): Round[] {
  const mn = qNum(m);
  const out: Round[] = [];
  for (const cInt of CUTS) {
    if (!visibleLine(mn, cInt)) continue;
    const pts: { x: number; y: number }[] = [];
    for (let x = -3; x <= 3; x++) {
      const yq = qAdd(qMul(m, q(x)), q(cInt));
      if (yq.d !== 1 || Math.abs(yq.n) > 3) continue;
      pts.push({ x, y: yq.n });
    }
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const a = pts[i];
        const b = pts[j];
        if (Math.abs(a.x - b.x) < 1) continue;
        const left = a.x <= b.x ? a : b;
        const right = a.x <= b.x ? b : a;
        const round: Round = {
          m: mn,
          c: cInt,
          reveal: "points",
          ask: "write",
          item: "two-points",
          points: [
            { x: left.x, y: left.y, name: "甲" },
            { x: right.x, y: right.y, name: "乙" },
          ],
          prompt: `甲(${fmt(left.x)}, ${fmt(left.y)})，乙(${fmt(right.x)}, ${fmt(right.y)})。`,
        };
        if (validRound(round)) out.push(round);
      }
    }
  }
  return out;
}

function interceptRounds(m: Q): Round[] {
  const mn = qNum(m);
  const out: Round[] = [];
  for (const a of [-3, -2, -1, 1, 2, 3]) {
    for (const b of [-3, -2, -1, 1, 2, 3]) {
      if (!qEq(q(-b, a), m)) continue;
      if (!visibleLine(mn, b)) continue;
      const round: Round = {
        m: mn,
        c: b,
        reveal: "points",
        ask: "write",
        item: "intercepts",
        points: [
          { x: a, y: 0, name: "甲" },
          { x: 0, y: b, name: "乙" },
        ],
        prompt: `x 截距 ${fmt(a)}，y 截距 ${fmt(b)}。`,
      };
      if (validRound(round)) out.push(round);
    }
  }
  return out;
}

function horizontalRound(c: number, kind: "teach" | "read" | "plot"): Round {
  if (kind === "teach") {
    return {
      m: 0,
      c,
      reveal: "formula",
      ask: "write",
      item: "teach",
      teach: true,
      prompt: `水平線。${formatEq(0, c)}`,
    };
  }
  if (kind === "plot") {
    return {
      m: 0,
      c,
      reveal: "formula",
      ask: "plot",
      item: "eq-to-graph",
      prompt: `畫上氣幕。${formatEq(0, c)}`,
    };
  }
  return {
    m: 0,
    c,
    reveal: "graph",
    ask: "write",
    item: "graph-to-eq",
    prompt: "水平線。看它切在哪一格。",
  };
}

function verticalRound(k: number, kind: "teach" | "read" | "plot"): Round {
  if (kind === "teach") {
    return {
      m: 0,
      c: 0,
      vertical: k,
      reveal: "formula",
      ask: "write",
      item: "teach",
      teach: true,
      prompt: `垂直線。${formatLine(0, 0, k)}`,
    };
  }
  if (kind === "plot") {
    return {
      m: 0,
      c: 0,
      vertical: k,
      reveal: "formula",
      ask: "plot",
      item: "eq-to-graph",
      prompt: `畫上氣幕。${formatLine(0, 0, k)}`,
    };
  }
  return {
    m: 0,
    c: 0,
    vertical: k,
    reveal: "graph",
    ask: "write",
    item: "graph-to-eq",
    prompt: "垂直線。看它落在哪條直格。",
  };
}

function readPrompt(m: number, hint: Hint): string {
  if (hint === "m1") return "斜率是 1。讀出截距。";
  if (m > 0) return "上坡。先讀截距，再看向右一格升多少。";
  return "下坡。先讀截距，再看向右一格降多少。";
}

function flashPrompt(m: number): string {
  return Math.abs(m - Math.round(m)) > 1e-6
    ? "只亮一瞬。分數可寫成分子/分母。"
    : "只亮一瞬。看交點，再看向右一格。";
}

function guardChoices(duelId: string): StrokeLine[] {
  if (duelId === "qingzhu") return CUTS.map((c) => ({ m: 0, c }));
  if (duelId === "lizhu") return [-3, -2, -1, 1, 2, 3].map((k) => ({ m: 0, c: 0, vertical: k }));
  if (duelId === "chisui") return CUTS.map((c) => ({ m: 1, c }));
  if (duelId === "douya") return slopeLines(POSITIVE);
  if (duelId === "nifeng") return slopeLines(NEGATIVE);
  return [
    ...slopeLines(HARD_SLOPE.filter((s) => s.n !== 0)),
    ...[-2, -1, 1, 2].map((k) => ({ m: 0, c: 0, vertical: k })),
  ];
}

function slopeLines(slopes: Q[]): StrokeLine[] {
  const out: StrokeLine[] = [];
  for (const m of slopes) {
    for (const c of CUTS) {
      const mn = qNum(m);
      if (!visibleLine(mn, c)) continue;
      out.push({ m: mn, c });
    }
  }
  return out;
}

function linePlayable(line: StrokeLine): boolean {
  if (line.vertical != null) return visibleVertical(line.vertical);
  return visibleLine(line.m, line.c);
}

function visibleLine(m: number, c: number): boolean {
  if (!Number.isFinite(m) || !Number.isFinite(c)) return false;
  const seg = clipLine(m, c);
  if (!seg) return false;
  return Math.hypot(seg.x2 - seg.x1, seg.y2 - seg.y1) >= 1.5;
}

function visibleVertical(k: number): boolean {
  return Number.isFinite(k) && Math.abs(k) >= 1 && Math.abs(k) <= 3 && k >= X_MIN && k <= X_MAX;
}

function pointInside(p: { x: number; y: number }): boolean {
  return p.x >= X_MIN - 1e-6 && p.x <= X_MAX + 1e-6 && p.y >= Y_MIN - 1e-6 && p.y <= Y_MAX + 1e-6;
}

function norm(s: string): string {
  return s.replace(/−/g, "-").replace(/\s+/g, "");
}

function pickDistinct(rng: Rng, pool: Q[], n: number, required?: (s: Q) => boolean): Q[] {
  const must = required ? pool.filter(required) : [];
  const first = pick(rng, must.length ? must : pool);
  const rest = shuffled(
    rng,
    pool.filter((s) => !qEq(s, first)),
  ).slice(0, n - 1);
  return [first, ...rest];
}

function oneOf(rng: Rng, rounds: Round[], avoid: string | null): Round | null {
  if (!rounds.length) return null;
  const fresh = avoid ? rounds.filter((r) => lineKey(r) !== avoid) : rounds;
  return pick(rng, fresh.length ? fresh : rounds);
}

function weighted<T extends { w: number }>(rng: Rng, rows: T[]): T {
  const total = rows.reduce((sum, row) => sum + row.w, 0);
  let x = rng() * total;
  for (const row of rows) {
    x -= row.w;
    if (x < 0) return row;
  }
  return rows[rows.length - 1];
}

function pick<T>(rng: Rng, arr: T[]): T {
  return arr[Math.floor(rng() * arr.length)] as T;
}

function shuffled<T>(rng: Rng, arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i] as T;
    copy[i] = copy[j] as T;
    copy[j] = tmp;
  }
  return copy;
}

function igcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

function q(n: number, d = 1): Q {
  let nn = Math.round(n);
  let dd = Math.round(d);
  if (dd < 0) {
    nn = -nn;
    dd = -dd;
  }
  const g = igcd(Math.abs(nn), Math.abs(dd));
  return { n: nn / g, d: dd / g };
}

function qAdd(a: Q, b: Q): Q {
  return q(a.n * b.d + b.n * a.d, a.d * b.d);
}

function qMul(a: Q, b: Q): Q {
  return q(a.n * b.n, a.d * b.d);
}

function qNum(a: Q): number {
  return a.n / a.d;
}

function qEq(a: Q, b: Q): boolean {
  return a.n === b.n && a.d === b.d;
}
