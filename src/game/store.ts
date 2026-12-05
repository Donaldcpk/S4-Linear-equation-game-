import { create } from "zustand";
import { playHit, playMiss, playSlash, setMuted, unlockAudio } from "./audio";
import { DUELS, ROUND_NAME, guardSet, isFinale, type Duel, type Round } from "./campaign";
import { generateBossRounds, generateDuelRounds, generateGuardPool, generatePractice, type Tier } from "./generate";
import {
  bossReady,
  chargeToSlope,
  detectQuality,
  snapStroke,
  unlockedBlades,
  wrongBladeGrade,
  type BladeSkill,
} from "./skills";
import { parseIdentity, studentKey, type StudentIdentity } from "./identity";
import { clearAttempts, commitAttempt, loadAttempts, makeAttempt, type Attempt } from "./ledger";
import { dodgeOk, formatLine, grade, gradeVertical, parseFormula, parseNum, SKILL_LABEL, toInput, type Grade, type SkillName, type StrokeLine } from "./math";
import { runSlash } from "./slashBus";

export type Phase = "title" | "codex" | "ledger" | "brief" | "aim" | "slash" | "omen" | "exchange" | "guard" | "victory" | "defeat";
export type Mode = "campaign" | "practice" | "boss";
export type Quality = "fine" | "lite";

export type HistoryRow = {
  yours: string;
  answer: string;
  band: Grade["band"];
  score: number;
};

type Save = {
  version: 1;
  stars: Record<string, number>;
  mute: boolean;
  quality?: Quality;
};

const KEY = "renshi-save-v1";
const STUDENT_KEY = "renshi-student-v1";
const PROGRESS_KEY = "renshi-progress-v1";

export type ProgressMap = Record<string, Record<string, number>>;

const defaultSave = (): Save => ({ version: 1, stars: {}, mute: false });

function loadSave(): Save {
  if (typeof window === "undefined") return defaultSave();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultSave();
    const parsed = JSON.parse(raw) as Partial<Save>;
    if (parsed.version !== 1 || !parsed.stars || typeof parsed.stars !== "object") return defaultSave();
    return {
      version: 1,
      stars: parsed.stars,
      mute: Boolean(parsed.mute),
      quality: parsed.quality === "lite" ? "lite" : parsed.quality === "fine" ? "fine" : undefined,
    };
  } catch {
    return defaultSave();
  }
}

function persist(save: Save) {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    /* private mode */
  }
}

function loadIdentity(): StudentIdentity | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(STUDENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { classForm?: string; classNo?: number };
    if (typeof parsed.classForm !== "string" || typeof parsed.classNo !== "number") return null;
    return parseIdentity(parsed.classForm, String(parsed.classNo));
  } catch {
    return null;
  }
}

function persistIdentity(id: StudentIdentity | null) {
  if (typeof localStorage === "undefined") return;
  try {
    if (!id) localStorage.removeItem(STUDENT_KEY);
    else localStorage.setItem(STUDENT_KEY, JSON.stringify(id));
  } catch {
    /* private mode */
  }
}

function loadProgress(): ProgressMap {
  if (typeof localStorage === "undefined") return {};
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: ProgressMap = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (!value || typeof value !== "object" || Array.isArray(value)) continue;
      const stars: Record<string, number> = {};
      for (const [duelId, n] of Object.entries(value)) {
        if (typeof n === "number" && Number.isFinite(n)) stars[duelId] = n;
      }
      out[key] = stars;
    }
    return out;
  } catch {
    return {};
  }
}

function persistProgress(progress: ProgressMap) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    /* private mode */
  }
}

function awardStars(s: GameState, duelId: string, stars: number): ProgressMap {
  if (!s.identity) return s.progress;
  const key = studentKey(s.identity);
  const prevMap = s.progress[key] ?? {};
  const progress = {
    ...s.progress,
    [key]: { ...prevMap, [duelId]: Math.max(prevMap[duelId] ?? 0, stars) },
  };
  persistProgress(progress);
  return progress;
}

function recordStrike(s: GameState, pending: NonNullable<GameState["pending"]>, round: Round, g: Grade): Attempt[] {
  if (!s.identity) return s.attempts;
  const practice = s.mode === "practice";
  const duel = s.mode === "boss" ? { id: "boss", name: "斷界" } : duelOf(s.duelIndex);
  const attempt = makeAttempt({
    identity: s.identity,
    mode: practice ? "practice" : "campaign",
    tier: practice ? s.tier : null,
    duelId: practice ? "practice" : duel.id,
    duelName: practice ? "道場" : duel.name,
    roundLabel: practice ? `第${s.history.length + 1}式` : (ROUND_NAME[s.roundIndex] ?? `第${s.roundIndex + 1}劍`),
    item: round.item,
    prompt: round.prompt,
    studentAnswer: pending.wrongBlade
      ? "招式不對"
      : pending.skill
        ? SKILL_LABEL[pending.skill]
        : formatLine(pending.m, pending.c, pending.vertical),
    correctAnswer: formatLine(round.m, round.c, round.vertical),
    grade: g,
    vertical: round.vertical != null && !pending.skill,
    assessed: !pending.skill,
  });
  return commitAttempt(s.attempts, attempt);
}

export type GameState = {
  phase: Phase;
  mode: Mode;
  duelIndex: number;
  roundIndex: number;
  playerQi: number;
  enemyQi: number;
  mText: string;
  cText: string;
  step: number;
  showTriangle: boolean;
  revealUntil: number;
  hintUsed: boolean;
  lastGrade: Grade | null;
  pending: { m: number; c: number; vertical?: number; grade: Grade; skill?: SkillName; wrongBlade?: boolean } | null;
  skill: SkillName | null;
  blade: BladeSkill | null;
  charge: number;
  finaleSlash: boolean;
  slashT: number;
  slashToken: number;
  practice: Round | null;
  streak: number;
  combo: number;
  guardLines: StrokeLine[];
  guardStep: number;
  guardResult: "dodge" | "cut" | null;
  guardDraw: StrokeLine | null;
  history: HistoryRow[];
  save: Save;
  identity: StudentIdentity | null;
  tier: Tier;
  campaignRounds: Round[];
  guardPool: StrokeLine[];
  attempts: Attempt[];
  progress: ProgressMap;
  leaving: boolean;
  flash: Grade["band"] | null;
  earnedStars: number;
  setSlashT: (v: number) => void;
  setM: (v: string) => void;
  setC: (v: string) => void;
  setTexts: (m: string, c: string) => void;
  setStep: (v: number) => void;
  nudge: (field: "m" | "c", dir: -1 | 1) => void;
  toggleTriangle: () => void;
  toggleMute: () => void;
  openCodex: () => void;
  openLedger: () => void;
  openTitle: () => void;
  setIdentity: (id: StudentIdentity | null) => void;
  setTier: (tier: Tier) => void;
  clearLedger: () => void;
  hydrateSave: () => void;
  askLeave: () => void;
  cancelLeave: () => void;
  startDuel: (index: number) => void;
  startBoss: () => void;
  startPractice: () => void;
  selectBlade: (id: BladeSkill | null) => void;
  setCharge: (n: number) => void;
  castStroke: (line: StrokeLine | null) => void;
  setQuality: (q: Quality) => void;
  beginAim: () => void;
  peek: () => void;
  strike: () => void;
  finishSlash: () => void;
  submitGuard: (drawn: StrokeLine | null) => void;
  ackGuard: () => void;
  continueRound: () => void;
};

function duelOf(index: number): Duel {
  return DUELS[index] ?? DUELS[0];
}

function roundOf(s: {
  mode: Mode;
  roundIndex: number;
  practice: Round | null;
  campaignRounds: Round[];
}): Round | null {
  if (s.mode === "practice") return s.practice;
  return s.campaignRounds[s.roundIndex] ?? null;
}

const initial = defaultSave();

export const useGame = create<GameState>((set, get) => ({
  phase: "title",
  mode: "campaign",
  duelIndex: 0,
  roundIndex: 0,
  playerQi: 100,
  enemyQi: 80,
  mText: "",
  cText: "",
  step: 0.5,
  showTriangle: false,
  revealUntil: 0,
  hintUsed: false,
  lastGrade: null,
  pending: null,
  skill: null,
  blade: null,
  charge: 0,
  finaleSlash: false,
  slashT: 0,
  slashToken: 0,
  practice: null,
  streak: 0,
  combo: 0,
  guardLines: [],
  guardStep: 0,
  guardResult: null,
  guardDraw: null,
  history: [],
  save: initial,
  identity: null,
  tier: "basic",
  campaignRounds: [],
  guardPool: [],
  attempts: [],
  progress: {},
  leaving: false,
  flash: null,
  earnedStars: 0,

  setSlashT: (v) => set({ slashT: v }),
  setM: (v) => set({ mText: v }),
  setC: (v) => set({ cText: v }),
  setTexts: (m, c) => set({ mText: m, cText: c }),
  setStep: (v) => set({ step: v }),
  toggleTriangle: () => set((s) => ({ showTriangle: !s.showTriangle })),
  askLeave: () => set({ leaving: true }),
  cancelLeave: () => set({ leaving: false }),

  nudge: (field, dir) => {
    const s = get();
    const cur = parseNum(field === "m" ? s.mText : s.cText) ?? 0;
    const next = Math.round((cur + dir * s.step) * 1000) / 1000;
    const clamped = Math.max(-6, Math.min(6, next));
    const text = toInput(clamped);
    if (field === "m") set({ mText: text });
    else set({ cText: text });
  },

  toggleMute: () => {
    const save = { ...get().save, mute: !get().save.mute };
    setMuted(save.mute);
    persist(save);
    set({ save });
  },

  openCodex: () => set({ phase: "codex", leaving: false }),
  openLedger: () => set({ phase: "ledger", leaving: false }),
  setIdentity: (id) => {
    persistIdentity(id);
    set({ identity: id });
  },
  setTier: (tier) => set({ tier }),
  clearLedger: () => set({ attempts: clearAttempts() }),

  openTitle: () =>
    set((s) => ({
      phase: "title",
      leaving: false,
      slashToken: s.slashToken + 1,
      flash: null,
      pending: null,
    })),

  hydrateSave: () => {
    let save = loadSave();
    if (!save.quality) {
      save = { ...save, quality: detectQuality() };
      persist(save);
    }
    setMuted(save.mute);
    set((s) => ({
      save,
      attempts: loadAttempts(),
      progress: loadProgress(),
      identity: s.identity ?? loadIdentity(),
    }));
  },

  selectBlade: (id) => set({ blade: id, charge: 0 }),
  setCharge: (n) => set({ charge: Math.max(0, Math.min(1, n)) }),
  setQuality: (q) => {
    const save = { ...get().save, quality: q };
    persist(save);
    set({ save });
  },

  startDuel: (index) => {
    const s = get();
    if (!s.identity) return;
    const duel = duelOf(index);
    const stars = s.progress[studentKey(s.identity)] ?? {};
    const campaignRounds = generateDuelRounds(duel.id, Math.random, unlockedBlades(stars));
    const guardPool = generateGuardPool(duel.id, campaignRounds);
    set((prev) => ({
      mode: "campaign",
      phase: "brief",
      duelIndex: index,
      roundIndex: 0,
      playerQi: 100,
      enemyQi: duel.enemyQi,
      mText: "",
      cText: "",
      lastGrade: null,
      pending: null,
      skill: null,
      history: [],
      hintUsed: false,
      revealUntil: 0,
      leaving: false,
      flash: null,
      earnedStars: 0,
      combo: 0,
      guardLines: [],
      guardStep: 0,
      guardResult: null,
      guardDraw: null,
      campaignRounds,
      guardPool,
      blade: null,
      charge: 0,
      finaleSlash: false,
      slashToken: prev.slashToken + 1,
    }));
  },

  startBoss: () => {
    const s = get();
    if (!s.identity) return;
    const stars = s.progress[studentKey(s.identity)] ?? {};
    if (!bossReady(stars)) return;
    const campaignRounds = generateBossRounds();
    const guardPool = generateGuardPool("boss", campaignRounds);
    set((prev) => ({
      mode: "boss",
      phase: "brief",
      roundIndex: 0,
      playerQi: 100,
      enemyQi: 210,
      mText: "",
      cText: "",
      lastGrade: null,
      pending: null,
      skill: null,
      history: [],
      hintUsed: false,
      revealUntil: 0,
      leaving: false,
      flash: null,
      earnedStars: 0,
      combo: 0,
      guardLines: [],
      guardStep: 0,
      guardResult: null,
      guardDraw: null,
      campaignRounds,
      guardPool,
      blade: null,
      charge: 0,
      finaleSlash: false,
      slashToken: prev.slashToken + 1,
    }));
  },

  startPractice: () => {
    const s = get();
    if (!s.identity) return;
    const practice = generatePractice(s.tier, null);
    set((prev) => ({
      mode: "practice",
      phase: "aim",
      practice,
      roundIndex: 0,
      playerQi: 100,
      enemyQi: 100,
      mText: "",
      cText: "",
      lastGrade: null,
      pending: null,
      history: [],
      streak: 0,
      combo: 0,
      guardLines: [],
      guardResult: null,
      hintUsed: false,
      revealUntil: practice.reveal === "flash" ? Date.now() + 2800 : 0,
      leaving: false,
      flash: null,
      slashToken: prev.slashToken + 1,
    }));
  },

  beginAim: () => {
    const round = roundOf(get());
    const flash = round?.reveal === "flash";
    set({
      phase: "aim",
      mText: "",
      cText: "",
      lastGrade: null,
      hintUsed: false,
      blade: null,
      charge: 0,
      finaleSlash: false,
      revealUntil: flash ? Date.now() + 2800 : 0,
    });
  },

  castStroke: (line) => {
    const s = get();
    if (s.phase !== "aim" || !line || s.blade !== "drag") return;
    const snapped = snapStroke(line);
    if (snapped.vertical != null) {
      get().setTexts("0", toInput(snapped.vertical));
    } else {
      get().setTexts(toInput(snapped.m), toInput(snapped.c));
    }
    get().strike();
  },

  peek: () => {
    const s = get();
    if (s.hintUsed || s.phase !== "aim") return;
    const qi = Math.max(1, s.playerQi - 8);
    set({ hintUsed: true, playerQi: qi, revealUntil: Date.now() + 1600 });
  },

  strike: () => {
    const s = get();
    if (s.phase !== "aim") return;
    const round = roundOf(s);
    if (!round) return;
    const duel = s.mode === "boss" ? null : duelOf(s.duelIndex);
    const expected = round.blade;
    const forced = Boolean(round.requiresSkill) || s.mode === "boss";
    const usingBlade = Boolean(s.blade && expected && s.blade === expected);
    if (forced && s.blade !== expected) {
      if (!s.blade) return;
      launchStrike({ m: 0, c: 0, grade: wrongBladeGrade(), wrongBlade: true });
      return;
    }
    const formulaMode = (s.mode === "campaign" && Boolean(duel?.freeform) && !round.requiresSkill) || (usingBlade && s.blade === "zhongshi");
    const c = parseNum(s.cText);
    let m = parseNum(s.mText);
    let vertical: number | undefined;
    let skill: SkillName | undefined;
    let cut = c ?? 0;
    let g: Grade;
    if (usingBlade && s.blade === "heng") {
      if (c === null) return;
      m = 0;
      g = round.vertical != null ? gradeVertical(99, round.vertical) : grade(0, c, round.m, round.c);
    } else if (usingBlade && s.blade === "shu") {
      if (c === null) return;
      vertical = c;
      m = 0;
      g = round.vertical != null ? gradeVertical(c, round.vertical) : grade(9, 9, round.m, round.c);
    } else if (usingBlade && s.blade === "xie") {
      if (c === null) return;
      m = 1;
      g = round.vertical != null ? gradeVertical(99, round.vertical) : grade(1, c, round.m, round.c);
    } else if (usingBlade && s.blade === "charge") {
      if (c === null) return;
      m = chargeToSlope(s.charge);
      g = round.vertical != null ? gradeVertical(99, round.vertical) : grade(m, c, round.m, round.c);
    } else if (usingBlade && s.blade === "fan") {
      if (m === null || c === null) return;
      if (m > 0) m = -m;
      g = round.vertical != null ? gradeVertical(99, round.vertical) : grade(m, c, round.m, round.c);
    } else if (formulaMode) {
      const parsed = parseFormula(s.mText);
      if (!parsed) return;
      if (parsed.kind === "skill") {
        skill = parsed.skill;
        m = 0;
        g = {
          score: 100,
          band: "perfect",
          damage: 999,
          counter: 0,
          dm: 0,
          dc: 0,
          comment: SKILL_LABEL[parsed.skill],
        };
      } else if (parsed.vertical != null) {
        vertical = parsed.vertical;
        m = 0;
        g = round.vertical != null ? gradeVertical(parsed.vertical, round.vertical) : grade(9, 9, round.m, round.c);
      } else if (round.vertical != null) {
        m = parsed.m;
        cut = parsed.c;
        g = gradeVertical(99, round.vertical);
      } else {
        m = parsed.m;
        cut = parsed.c;
        g = grade(parsed.m, parsed.c, round.m, round.c);
      }
    } else if (round.vertical != null) {
      if (c === null) return;
      vertical = c;
      m = 0;
      g = gradeVertical(c, round.vertical);
    } else if (Math.abs(round.m) < 1e-9) {
      if (c === null) return;
      m = 0;
      g = grade(0, c, 0, round.c);
    } else {
      if (m === null || c === null) return;
      g = grade(m, c, round.m, round.c);
    }
    launchStrike({
      m: m ?? 0,
      c: cut,
      vertical,
      grade: g,
      skill,
      finaleCut: Boolean(usingBlade && s.blade === "zhongshi" && !skill),
    });
  },

  finishSlash: () => {
    const s = get();
    const pending = s.pending;
    const round = roundOf(s);
    if (!pending || !round) return;
    const g = pending.grade;
    if (s.mode === "practice") {
      if (g.band === "perfect") playHit(true);
      else if (g.band === "miss") playMiss();
      else playHit(false);
      const attempts = recordStrike(s, pending, round, g);
      set({
        phase: "exchange",
        skill: null,
        lastGrade: g,
        pending: null,
        slashT: 1,
        streak: g.band === "perfect" ? s.streak + 1 : 0,
        flash: g.band,
        attempts,
        history: [
          ...s.history,
          { yours: pending.wrongBlade ? "招式不對" : pending.skill ? SKILL_LABEL[pending.skill] : formatLine(pending.m, pending.c, pending.vertical), answer: formatLine(round.m, round.c, round.vertical), band: g.band, score: g.score },
        ],
      });
      window.setTimeout(() => {
        if (get().flash === g.band) set({ flash: null });
      }, 700);
      return;
    }
    const finale = s.mode === "campaign" && isFinale(s.duelIndex);
    let combo = s.combo;
    let damage = g.damage;
    if (finale) {
      if (g.band === "perfect" || g.band === "hit") {
        combo = Math.min(2, s.combo + 1);
        if (combo >= 2) damage = g.damage * 2;
      } else if (g.band === "miss") combo = 0;
    }
    const applied = { ...g, damage };
    const playerQi = Math.max(0, s.playerQi - g.counter);
    const enemyQi = Math.max(0, s.enemyQi - damage);
    if (g.band === "miss") playMiss();
    else playHit(g.band === "perfect");
    const attempts = recordStrike(s, pending, round, g);
    set({
      phase: "exchange",
      skill: null,
      finaleSlash: false,
      playerQi,
      enemyQi,
      combo,
      lastGrade: applied,
      pending: null,
      slashT: 1,
      flash: g.band,
      attempts,
      history: [
        ...s.history,
        { yours: pending.wrongBlade ? "招式不對" : pending.skill ? SKILL_LABEL[pending.skill] : formatLine(pending.m, pending.c, pending.vertical), answer: formatLine(round.m, round.c, round.vertical), band: g.band, score: g.score },
      ],
    });
    window.setTimeout(() => {
      if (get().flash === g.band) set({ flash: null });
    }, 700);
  },

  continueRound: () => {
    const s = get();
    if (s.mode === "practice") {
      const practice = generatePractice(s.tier, s.practice);
      set({
        phase: "aim",
        practice,
        mText: "",
        cText: "",
        lastGrade: null,
        hintUsed: false,
        revealUntil: practice.reveal === "flash" ? Date.now() + 2800 : 0,
      });
      return;
    }
    if (s.playerQi <= 0) {
      set({ phase: "defeat" });
      return;
    }
    const duelNow = duelOf(s.duelIndex);
    if (s.mode === "campaign" && duelNow.freeform && s.enemyQi <= 0) {
      const stars = s.playerQi >= 80 ? 3 : s.playerQi >= 45 ? 2 : 1;
      const progress = awardStars(s, duelNow.id, stars);
      set({ phase: "victory", progress, earnedStars: stars });
      return;
    }
    const lines = guardSet(s.guardPool, s.duelIndex, s.roundIndex);
    set({
      phase: "guard",
      guardLines: lines,
      guardStep: 0,
      guardResult: null,
      guardDraw: null,
      lastGrade: null,
    });
  },

  submitGuard: (drawn) => {
    const s = get();
    if (s.phase !== "guard" || s.guardResult) return;
    const target = s.guardLines[s.guardStep];
    if (!target) return;
    const ok = dodgeOk(drawn, target);
    const cut = isFinale(s.duelIndex) ? 22 : 16;
    if (ok) playHit(false);
    else playMiss();
    set({
      guardResult: ok ? "dodge" : "cut",
      guardDraw: drawn,
      playerQi: ok ? s.playerQi : Math.max(0, s.playerQi - cut),
    });
  },

  ackGuard: () => {
    const s = get();
    if (s.mode === "practice") return;
    if (s.playerQi <= 0) {
      set({ phase: "defeat", guardResult: null });
      return;
    }
    if (s.phase === "guard" && s.guardStep + 1 < s.guardLines.length) {
      set({ guardStep: s.guardStep + 1, guardResult: null, guardDraw: null });
      return;
    }
    const duelId = s.mode === "boss" ? "boss" : duelOf(s.duelIndex).id;
    const finished = s.roundIndex + 1 >= s.campaignRounds.length;
    if (finished) {
      if (s.enemyQi <= 0) {
        const stars = s.playerQi >= 80 ? 3 : s.playerQi >= 45 ? 2 : 1;
        const progress = awardStars(s, duelId, stars);
        set({ phase: "victory", progress, earnedStars: stars, guardResult: null });
      } else {
        set({ phase: "defeat", guardResult: null });
      }
      return;
    }
    const next = s.roundIndex + 1;
    const upcoming = s.campaignRounds[next];
    set({
      roundIndex: next,
      phase: "aim",
      mText: "",
      cText: "",
      lastGrade: null,
      hintUsed: false,
      blade: null,
      charge: 0,
      finaleSlash: false,
      guardResult: null,
      guardDraw: null,
      revealUntil: upcoming?.reveal === "flash" ? Date.now() + 2800 : 0,
    });
  },
}));

export function activeRound(
  s: Pick<GameState, "mode" | "roundIndex" | "practice" | "campaignRounds">,
): Round | null {
  return roundOf(s);
}

const BOSS_DUEL: Duel = {
  id: "boss",
  name: "斷界",
  epithet: "總試",
  accent: "#f3e6d0",
  blurb: "八式都在劍上。這一戰什麼都會來。",
  lesson: "認對招，再寫對線。",
  enemyQi: 210,
};

export function activeDuel(s: Pick<GameState, "mode" | "duelIndex">): Duel {
  if (s.mode === "boss") return BOSS_DUEL;
  return duelOf(s.duelIndex);
}

function launchStrike(body: {
  m: number;
  c: number;
  vertical?: number;
  grade: Grade;
  skill?: SkillName;
  wrongBlade?: boolean;
  finaleCut?: boolean;
}) {
  const token = useGame.getState().slashToken + 1;
  unlockAudio();
  playSlash();
  if (body.skill) {
    useGame.setState({
      phase: "omen",
      skill: body.skill,
      finaleSlash: false,
      pending: { m: 0, c: 0, grade: body.grade, skill: body.skill },
      slashToken: token,
      slashT: 1,
      leaving: false,
    });
    window.setTimeout(() => {
      if (useGame.getState().slashToken !== token) return;
      useGame.getState().finishSlash();
    }, 1500);
    return;
  }
  if (body.finaleCut) {
    useGame.setState({
      phase: "omen",
      skill: null,
      finaleSlash: true,
      pending: { m: body.m, c: body.c, vertical: body.vertical, grade: body.grade },
      slashToken: token,
      slashT: 1,
      leaving: false,
    });
    window.setTimeout(() => {
      if (useGame.getState().slashToken !== token) return;
      useGame.getState().finishSlash();
    }, 1200);
    return;
  }
  useGame.setState({
    phase: "slash",
    skill: null,
    finaleSlash: false,
    pending: { m: body.m, c: body.c, vertical: body.vertical, grade: body.grade, wrongBlade: body.wrongBlade },
    slashToken: token,
    slashT: 0,
    leaving: false,
  });
  runSlash(() => {
    if (useGame.getState().slashToken !== token) return;
    useGame.getState().finishSlash();
  });
}

declare global {
  interface Window {
    __blade?: {
      phase: () => string;
      setEq: (m: string, c: string) => void;
      strike: () => void;
      startFirst: () => void;
      beginAim: () => void;
      cont: () => void;
      grade: () => Grade | null;
      qi: () => { p: number; e: number };
      practice: () => void;
    };
  }
}
