import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DUELS } from "./campaign.ts";
import {
  generateBossRounds,
  roundForBlade,
  generateDuelRounds,
  generateGuardPool,
  generatePractice,
  generatePracticeKind,
  isObliqueLine,
  lineKey,
  mulberry32,
  practiceKinds,
  roundFitsTier,
  showsTargetEquation,
  validRound,
  type PracticeKind,
  type Tier,
} from "./generate.ts";
import { normalizeClassForm, normalizeClassNo, parseIdentity, studentKey } from "./identity.ts";
import { attemptsToCsv, commitAttempt, errorFocus, makeAttempt, setAttemptSink } from "./ledger.ts";
import { formatEq, formatLine, grade, gradeVertical, parseFormula } from "./math.ts";

const PLAN: Record<string, string[]> = {
  qingzhu: ["teach", "graph-to-eq", "eq-to-graph"],
  lizhu: ["teach", "graph-to-eq", "eq-to-graph"],
  chisui: ["graph-to-eq", "point-slope", "eq-to-graph"],
  douya: ["graph-to-eq", "point-slope", "eq-to-graph"],
  nifeng: ["graph-to-eq", "point-slope", "eq-to-graph"],
  shuangyin: ["two-points", "two-points", "intercepts"],
  wuyin: ["flash", "flash", "eq-to-graph"],
  wuming: ["point-slope", "two-points", "flash"],
  diyu: ["two-points", "point-slope", "intercepts"],
};

describe("identity", () => {
  it("normalizes Hong Kong class forms", () => {
    assert.equal(normalizeClassForm("4a"), "4A");
    assert.equal(normalizeClassForm(" 4 A "), "4A");
    assert.equal(normalizeClassForm("４ｂ"), "4B");
    assert.equal(normalizeClassForm("6F"), "6F");
    assert.equal(normalizeClassForm("4G"), null);
    assert.equal(normalizeClassForm("7A"), null);
    assert.equal(normalizeClassForm("04A"), null);
    assert.equal(normalizeClassForm("4"), null);
  });

  it("accepts class numbers 1 to 40, including a leading zero", () => {
    assert.equal(normalizeClassNo("1"), 1);
    assert.equal(normalizeClassNo("01"), 1);
    assert.equal(normalizeClassNo("０７"), 7);
    assert.equal(normalizeClassNo("40"), 40);
    assert.equal(normalizeClassNo("0"), null);
    assert.equal(normalizeClassNo("41"), null);
    assert.equal(normalizeClassNo("00"), null);
    assert.equal(normalizeClassNo("1.5"), null);
    assert.deepEqual(parseIdentity("4a", "01"), { classForm: "4A", classNo: 1 });
    assert.equal(studentKey({ classForm: "4A", classNo: 1 }), "4A-1");
  });
});

describe("fractions and parsing", () => {
  it("prints thirds as well as halves", () => {
    assert.equal(formatEq(2 / 3, -1), "y = (2/3)x − 1");
    assert.equal(formatEq(-2 / 3, 1), "y = −(2/3)x + 1");
    assert.equal(formatEq(1 / 2, 0), "y = (1/2)x");
    assert.equal(formatEq(3 / 2, 0), "y = (3/2)x");
    assert.equal(formatEq(0, -1), "y = −1");
  });

  it("still parses fraction formulas and the sin skill", () => {
    const line = parseFormula("y=(2/3)x-1");
    assert.equal(line?.kind, "line");
    if (line?.kind === "line") {
      assert.ok(Math.abs(line.m - 2 / 3) < 1e-9);
      assert.ok(Math.abs(line.c + 1) < 1e-9);
    }
    const neg = parseFormula("y=-(2/3)x+1");
    assert.equal(neg?.kind, "line");
    if (neg?.kind === "line") assert.ok(Math.abs(neg.m + 2 / 3) < 1e-9);
    assert.equal(parseFormula("y=sin(x)")?.kind, "skill");
  });
});

describe("error focus", () => {
  it("names the larger miss", () => {
    const slope = grade(2, 0, 0, 0);
    assert.equal(errorFocus(slope, false), "m");
    const cut = grade(1, 2, 1, 0);
    assert.equal(errorFocus(cut, false), "c");
    const both = grade(2, 2, 0, 0);
    assert.equal(errorFocus(both, false), "both");
    assert.equal(errorFocus(grade(1, 0, 1, 0), false), "none");
    assert.equal(errorFocus(gradeVertical(2, 1), true), "k");
  });
});

describe("campaign generators", () => {
  for (const duel of DUELS) {
    it(`${duel.name} stays on its skill and does not leak the answer`, () => {
      for (let seed = 1; seed <= 24; seed++) {
        const rng = mulberry32(seed);
        const rounds = generateDuelRounds(duel.id, rng);
        assert.equal(rounds.length, 3);
        assert.deepEqual(
          rounds.map((r) => r.item),
          PLAN[duel.id],
        );
        const keys = new Set(rounds.map(lineKey));
        assert.equal(keys.size, 3, `${duel.id} seed ${seed} repeated a line`);
        for (const round of rounds) {
          assert.equal(validRound(round), true, `${duel.id} ${round.item} ${round.prompt}`);
          if (round.teach || round.ask === "plot") assert.equal(showsTargetEquation(round), true);
          else assert.equal(showsTargetEquation(round), false, round.prompt);
        }
        if (duel.id === "qingzhu") {
          assert.ok(rounds.every((r) => isObliqueLine(r) && Math.abs(Math.abs(r.m) - 0.5) < 1e-9));
        }
        if (duel.id === "lizhu") {
          assert.ok(rounds.every((r) => isObliqueLine(r) && Math.abs(Math.abs(r.m) - 2) < 1e-9));
        }
        if (duel.id === "chisui")
          assert.ok(rounds.every((r) => isObliqueLine(r) && Math.abs(r.m - 1) < 1e-9));
        if (duel.id === "douya") {
          assert.ok(rounds.every((r) => r.m > 0 && r.vertical == null));
          assert.equal(new Set(rounds.map((r) => Math.round(r.m * 12))).size, 3);
          assert.ok(rounds.some((r) => Math.abs(r.m - Math.round(r.m)) > 1e-6));
        }
        if (duel.id === "nifeng") {
          assert.ok(rounds.every((r) => r.m < 0));
          assert.equal(new Set(rounds.map((r) => Math.round(Math.abs(r.m) * 12))).size, 3);
          assert.ok(rounds.some((r) => Math.abs(r.m - Math.round(r.m)) > 1e-6));
        }
        if (
          duel.id === "shuangyin" ||
          duel.id === "wuyin" ||
          duel.id === "wuming" ||
          duel.id === "diyu"
        ) {
          assert.ok(rounds.some((r) => Math.abs(r.m - Math.round(r.m)) > 1e-6));
        }
        const guards = generateGuardPool(duel.id, rounds, mulberry32(seed + 100));
        assert.equal(guards.length, 3);
        if (duel.id === "qingzhu") {
          assert.ok(guards.every((g) => isObliqueLine(g) && Math.abs(Math.abs(g.m) - 0.5) < 1e-9));
        }
        if (duel.id === "lizhu") {
          assert.ok(guards.every((g) => isObliqueLine(g) && Math.abs(Math.abs(g.m) - 2) < 1e-9));
        }
        if (duel.id === "chisui")
          assert.ok(guards.every((g) => Math.abs(g.m - 1) < 1e-9 && isObliqueLine(g)));
        if (duel.id === "douya") assert.ok(guards.every((g) => g.vertical == null && g.m > 0));
        if (duel.id === "nifeng") assert.ok(guards.every((g) => g.vertical == null && g.m < 0));
      }
    });
  }
});

describe("practice tiers", () => {
  it("keeps flash and intercept items off the easier tiers", () => {
    assert.deepEqual(practiceKinds("basic"), ["graph", "plot", "point-slope"]);
    assert.ok(!practiceKinds("mid").includes("flash"));
    assert.ok(practiceKinds("challenge").includes("flash"));
    assert.ok(practiceKinds("mid").includes("intercepts"));
    assert.ok(practiceKinds("challenge").includes("two-points"));
  });

  const tiers: Tier[] = ["basic", "mid", "challenge"];
  for (const tier of tiers) {
    for (const kind of practiceKinds(tier)) {
      it(`${tier} ${kind} fits the tier`, () => {
        for (let seed = 1; seed <= 12; seed++) {
          const round = generatePracticeKind(
            tier,
            kind as PracticeKind,
            mulberry32(seed * 17 + kind.length),
          );
          assert.equal(
            roundFitsTier(tier, round),
            true,
            `${tier} ${kind} ${round.prompt} m=${round.m}`,
          );
        }
      });
    }
  }

  it("avoids repeating the previous practice line when it can", () => {
    for (const tier of tiers) {
      let prev = generatePractice(tier, null, mulberry32(3));
      for (let i = 0; i < 15; i++) {
        const next = generatePractice(tier, prev, mulberry32(50 + i));
        assert.notEqual(lineKey(next), lineKey(prev));
        assert.equal(roundFitsTier(tier, next), true);
        prev = next;
      }
    }
  });
});

describe("oblique questions only", () => {
  const blades = ["heng", "shu", "xie", "charge", "fan", "drag", "flash", "zhongshi"] as const;

  function assertQuestion(
    line: { m: number; c: number; vertical?: number; prompt?: string },
    label: string,
  ) {
    assert.equal(isObliqueLine(line), true, label);
    const eq = formatLine(line.m, line.c, line.vertical);
    assert.match(eq, /^y = /, label);
    assert.match(eq, /x/, `${label} ${eq}`);
    assert.equal(/^x\s*=/.test(eq), false, eq);
    assert.equal(eq.includes("y =") && !eq.includes("x"), false, eq);
    if (line.prompt) {
      assert.equal(line.prompt.includes("水平"), false, line.prompt);
      assert.equal(line.prompt.includes("垂直"), false, line.prompt);
    }
  }

  it("keeps every duel, practice, boss, and guard line oblique", () => {
    for (const duel of DUELS) {
      for (let seed = 1; seed <= 36; seed++) {
        for (const unlocked of [[], blades]) {
          const rounds = generateDuelRounds(duel.id, mulberry32(seed + unlocked.length * 100), [
            ...unlocked,
          ]);
          assert.equal(rounds.length, 3, duel.id);
          for (const round of rounds) {
            assertQuestion(round, `${duel.id} ${round.item}`);
            assert.equal(validRound(round), true, round.prompt);
          }
          const guards = generateGuardPool(duel.id, rounds, mulberry32(seed + 17));
          assert.equal(guards.length, 3);
          for (const guard of guards) assertQuestion(guard, `${duel.id} guard`);
        }
      }
    }
    for (let seed = 1; seed <= 36; seed++) {
      const rounds = generateBossRounds(mulberry32(seed));
      assert.equal(rounds.length, 3);
      for (const round of rounds) {
        assertQuestion(round, `boss ${round.blade ?? ""}`);
        assert.equal(validRound(round), true, round.prompt);
      }
      const guards = generateGuardPool("boss", rounds, mulberry32(seed + 3));
      for (const guard of guards) assertQuestion(guard, "boss guard");
    }
    for (const skill of blades) {
      for (let seed = 1; seed <= 16; seed++) {
        const round = roundForBlade(skill, mulberry32(seed * 23 + skill.length));
        assertQuestion(round, `blade ${skill}`);
        assert.equal(round.blade, skill);
        assert.equal(round.requiresSkill, true);
      }
    }
    const tiers: Tier[] = ["basic", "mid", "challenge"];
    for (const tier of tiers) {
      let prev: ReturnType<typeof generatePractice> | null = null;
      for (let seed = 1; seed <= 24; seed++) {
        const round = generatePractice(tier, prev, mulberry32(seed * 13));
        assertQuestion(round, `${tier} practice`);
        assert.equal(roundFitsTier(tier, round), true, round.prompt);
        prev = round;
      }
      for (const kind of practiceKinds(tier)) {
        for (let seed = 1; seed <= 8; seed++) {
          const round = generatePracticeKind(
            tier,
            kind as PracticeKind,
            mulberry32(seed * 19 + kind.length),
          );
          assertQuestion(round, `${tier} ${kind}`);
          assert.equal(roundFitsTier(tier, round), true, `${tier} ${kind} ${round.prompt}`);
        }
      }
    }
  });
});

describe("ledger csv", () => {
  it("quotes commas and stays on the device path", () => {
    const attempt = makeAttempt({
      identity: { classForm: "4A", classNo: 7 },
      mode: "campaign",
      tier: null,
      duelId: "qingzhu",
      duelName: "青竹",
      roundLabel: "第二劍",
      item: "graph-to-eq",
      prompt: "水平線，看格",
      studentAnswer: "y = 2",
      correctAnswer: "y = 1",
      grade: grade(0, 2, 0, 1),
      vertical: false,
      assessed: true,
    });
    const seen: string[] = [];
    setAttemptSink((row) => {
      seen.push(row.classForm);
    });
    const stored = commitAttempt([], attempt);
    setAttemptSink(null);
    assert.equal(stored.length, 1);
    assert.deepEqual(seen, ["4A"]);
    const csv = attemptsToCsv(stored);
    assert.ok(csv.startsWith("\uFEFF"));
    assert.match(csv, /4A,7,武帖/);
    assert.match(csv, /看圖寫式/);
    assert.match(csv, /截距/);
  });
});
