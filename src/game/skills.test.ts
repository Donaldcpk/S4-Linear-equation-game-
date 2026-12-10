import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  generateBossRounds,
  generateDuelRounds,
  isObliqueLine,
  lineKey,
  mulberry32,
  validRound,
} from "./generate.ts";
import { bossReady, chargeToSlope, unlockedBlades } from "./skills.ts";

describe("skill mastery", () => {
  it("unlocks a skill at two stars and keeps one star locked", () => {
    assert.deepEqual(unlockedBlades({ qingzhu: 1 }), []);
    assert.deepEqual(unlockedBlades({ qingzhu: 2 }), ["heng"]);
    assert.deepEqual(unlockedBlades({ qingzhu: 3, lizhu: 2 }), ["heng", "shu"]);
    assert.equal(
      bossReady({
        qingzhu: 2,
        lizhu: 2,
        chisui: 2,
        douya: 2,
        nifeng: 2,
        shuangyin: 2,
        wuyin: 2,
        diyu: 1,
      }),
      false,
    );
    assert.equal(
      bossReady({
        qingzhu: 2,
        lizhu: 2,
        chisui: 2,
        douya: 2,
        nifeng: 2,
        shuangyin: 2,
        wuyin: 2,
        diyu: 2,
      }),
      true,
    );
  });

  it("makes a steeper charge a steeper slope", () => {
    const steps = [0, 0.2, 0.4, 0.6, 0.8, 0.99].map(chargeToSlope);
    for (let i = 1; i < steps.length; i++) assert.ok((steps[i] ?? 0) >= (steps[i - 1] ?? 0));
    assert.equal(chargeToSlope(0), 0.5);
    assert.equal(chargeToSlope(0.99), 3);
  });
});

describe("skill questions", () => {
  it("mixes a mastered earlier skill into the third sword", () => {
    const rounds = generateDuelRounds("nifeng", mulberry32(4), ["heng", "shu"]);
    assert.equal(rounds[2]?.requiresSkill, true);
    assert.ok(rounds[2]?.blade === "heng" || rounds[2]?.blade === "shu");
    assert.equal(rounds[0]?.requiresSkill, undefined);
    assert.equal(rounds[1]?.requiresSkill, undefined);
    assert.equal(new Set(rounds.map(lineKey)).size, 3);
    for (const round of rounds) {
      assert.equal(validRound(round), true);
      assert.equal(isObliqueLine(round), true);
    }
  });

  it("does not mix before any skill is mastered", () => {
    const rounds = generateDuelRounds("lizhu", mulberry32(2), []);
    assert.ok(rounds.every((round) => !round.requiresSkill));
    assert.ok(
      rounds.every((round) => isObliqueLine(round) && Math.abs(Math.abs(round.m) - 2) < 1e-9),
    );
  });

  it("builds a boss from three different required skills", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const rounds = generateBossRounds(mulberry32(seed));
      assert.equal(rounds.length, 3);
      assert.equal(new Set(rounds.map((round) => round.blade)).size, 3);
      for (const round of rounds) {
        assert.equal(round.requiresSkill, true);
        assert.equal(round.teach, false);
        assert.equal(validRound(round), true);
        assert.equal(isObliqueLine(round), true);
      }
    }
  });
});
