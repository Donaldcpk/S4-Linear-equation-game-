import type { ItemKind } from "./campaign";
import type { Tier } from "./generate";
import type { StudentIdentity } from "./identity";
import type { Band, Grade } from "./math";

/**
 * On-device attempt ledger.
 *
 * Student names and results stay in localStorage on this browser. This module
 * does not call a network API. A later school-controlled build can register
 * setAttemptSink to forward attempts to a server the school owns. Do not point
 * that sink at a world-writable public endpoint, and do not put credentials here.
 */

export type ErrorFocus = "m" | "c" | "both" | "none" | "k" | "na";

export type Attempt = {
  id: string;
  at: string;
  classForm: string;
  classNo: number;
  mode: "campaign" | "practice";
  tier: Tier | null;
  duelId: string;
  duelName: string;
  roundLabel: string;
  item: ItemKind;
  prompt: string;
  studentAnswer: string;
  correctAnswer: string;
  band: Band;
  score: number;
  errorFocus: ErrorFocus;
  /** Slope error. Null for a vertical line or a non-assessed skill. */
  dm: number | null;
  /** Intercept error. Null for a vertical line or a non-assessed skill. */
  dc: number | null;
  /** Horizontal position error for x = k. */
  dk: number | null;
  assessed: boolean;
};

export const ERROR_FOCUS_LABEL: Record<ErrorFocus, string> = {
  m: "斜率",
  c: "截距",
  both: "斜率和截距",
  none: "無",
  k: "垂直位置",
  na: "不適用",
};

export const ITEM_LABEL: Record<ItemKind, string> = {
  teach: "示範",
  "graph-to-eq": "看圖寫式",
  "eq-to-graph": "看式畫圖",
  "point-slope": "點斜",
  intercepts: "截距",
  "two-points": "兩點",
  flash: "一瞬",
};

const LEDGER_KEY = "renshi-ledger-v1";
const LEDGER_MAX = 400;

export type AttemptSink = (attempt: Attempt) => void | Promise<void>;

let sink: AttemptSink | null = null;

/** Register a school-owned receiver. Pass null to clear. Default is on-device only. */
export function setAttemptSink(next: AttemptSink | null) {
  sink = next;
}

export function errorFocus(grade: Grade, vertical: boolean): ErrorFocus {
  if (grade.band === "perfect") return "none";
  if (vertical) return Math.abs(grade.dm) <= 0.05 ? "none" : "k";
  const mErr = Math.abs(grade.dm);
  const cErr = Math.abs(grade.dc);
  const mBad = mErr > 0.05;
  const cBad = cErr > 0.05;
  if (mBad && cBad) {
    const nm = mErr / 0.45;
    const nc = cErr / 0.55;
    if (nm > nc * 1.35) return "m";
    if (nc > nm * 1.35) return "c";
    return "both";
  }
  if (mBad) return "m";
  if (cBad) return "c";
  return "none";
}

export function focusHint(focus: ErrorFocus): string | null {
  if (focus === "m") return "差在斜率。";
  if (focus === "c") return "差在截距。";
  if (focus === "both") return "斜率和截距都要再看。";
  if (focus === "k") return "差在那條直格。";
  return null;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export function makeAttempt(input: {
  identity: StudentIdentity;
  mode: "campaign" | "practice";
  tier: Tier | null;
  duelId: string;
  duelName: string;
  roundLabel: string;
  item: ItemKind;
  prompt: string;
  studentAnswer: string;
  correctAnswer: string;
  grade: Grade;
  vertical: boolean;
  assessed: boolean;
}): Attempt {
  const focus = input.assessed ? errorFocus(input.grade, input.vertical) : "na";
  return {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    at: new Date().toISOString(),
    classForm: input.identity.classForm,
    classNo: input.identity.classNo,
    mode: input.mode,
    tier: input.tier,
    duelId: input.duelId,
    duelName: input.duelName,
    roundLabel: input.roundLabel,
    item: input.item,
    prompt: input.prompt,
    studentAnswer: input.studentAnswer,
    correctAnswer: input.correctAnswer,
    band: input.grade.band,
    score: input.grade.score,
    errorFocus: focus,
    dm: !input.assessed || input.vertical ? null : round3(input.grade.dm),
    dc: !input.assessed || input.vertical ? null : round3(input.grade.dc),
    dk: input.assessed && input.vertical ? round3(input.grade.dm) : null,
    assessed: input.assessed,
  };
}

export function loadAttempts(): Attempt[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(LEDGER_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isAttempt).slice(-LEDGER_MAX);
  } catch {
    return [];
  }
}

function isAttempt(value: unknown): value is Attempt {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<Attempt>;
  return typeof row.id === "string" && typeof row.classForm === "string" && typeof row.classNo === "number";
}

function persistAttempts(list: Attempt[]) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(LEDGER_KEY, JSON.stringify(list));
  } catch {
    /* private mode or a full disk */
  }
}

export function commitAttempt(list: Attempt[], attempt: Attempt): Attempt[] {
  const next = [...list, attempt].slice(-LEDGER_MAX);
  persistAttempts(next);
  if (sink) {
    try {
      void Promise.resolve(sink(attempt)).catch(() => {});
    } catch {
      /* a school sink must not break the duel */
    }
  }
  return next;
}

export function clearAttempts(): Attempt[] {
  persistAttempts([]);
  return [];
}

const CSV_HEADERS = [
  "時間",
  "班別",
  "學號",
  "模式",
  "難度",
  "對決",
  "題號",
  "題型",
  "題目",
  "學生答案",
  "正解",
  "評級",
  "準度",
  "誤差主因",
  "評核",
  "斜率誤差",
  "截距誤差",
  "垂直誤差",
];

function csvCell(value: string | number): string {
  const s = String(value);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function formatWhen(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function attemptsToCsv(rows: Attempt[]): string {
  const lines = [CSV_HEADERS.join(",")];
  for (const row of rows) {
    lines.push(
      [
        formatWhen(row.at),
        row.classForm,
        row.classNo,
        row.mode === "campaign" ? "武帖" : "道場",
        row.tier === "basic" ? "基礎" : row.tier === "mid" ? "中等" : row.tier === "challenge" ? "挑戰" : "",
        row.duelName,
        row.roundLabel,
        ITEM_LABEL[row.item] ?? row.item,
        row.prompt,
        row.studentAnswer,
        row.correctAnswer,
        row.band,
        row.score,
        ERROR_FOCUS_LABEL[row.errorFocus] ?? row.errorFocus,
        row.assessed ? "是" : "否",
        row.dm ?? "",
        row.dc ?? "",
        row.dk ?? "",
      ]
        .map(csvCell)
        .join(","),
    );
  }
  return `\uFEFF${lines.join("\r\n")}`;
}
