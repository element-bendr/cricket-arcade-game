import assert from "node:assert/strict";
import { test } from "node:test";
import { BALLS, TARGET, WICKETS, delivery, isChristmas, newMatch, outcome, overs, play } from "../src/rules.js";

const left = { side: "left", wide: false };
const hit = (offset, side = "left") => outcome(left, { side, offset });

test("better timing scores more", () => {
  assert.deepEqual([0, 50, 51, 95, 96, 140, 141, 190].map((ms) => hit(ms).runs), [6, 6, 4, 4, 2, 2, 1, 1]);
  assert.deepEqual([-50, -95, -140, -190].map((ms) => hit(ms).runs), [6, 4, 2, 1]);
});

test("a straight ball that is missed or left is out", () => {
  assert.equal(hit(191).out, true);
  assert.equal(hit(-191).out, true);
  assert.equal(outcome(left, null).out, true);
});

test("the wrong side is caught unless the timing is perfect", () => {
  assert.equal(hit(60, "right").out, true);
  assert.deepEqual([hit(10, "right").out, hit(10, "right").runs], [false, 1]);
});

test("a wide gives a run and an extra ball, but only if it is left alone", () => {
  const wide = { side: "left", wide: true };
  const after = play(newMatch(), outcome(wide, null));
  assert.deepEqual([after.runs, after.balls, after.wickets], [1, 0, 0]);
  const swung = play(newMatch(), outcome(wide, { side: "left", offset: 0 }));
  assert.deepEqual([swung.runs, swung.balls, swung.wickets], [0, 1, 0]);
});

test("the match ends on the target, the last wicket or the last ball", () => {
  const run = (match, ball, times) => Array.from({ length: times }).reduce((m) => play(m, ball), match);
  const six = { runs: 6, out: false };
  const dot = { runs: 0, out: false };
  assert.equal(run(newMatch(), six, 7).result, null);
  assert.equal(run(newMatch(), six, 8).result, "won");
  assert.equal(run(newMatch(), { runs: 0, out: true }, WICKETS).result, "lost");
  assert.equal(run(newMatch(), dot, BALLS - 1).result, null);
  assert.equal(run(newMatch(), dot, BALLS).result, "lost");
  assert.equal(play({ ...newMatch(), runs: TARGET - 1, balls: BALLS - 1 }, dot).result, "tied");
});

test("every ball can be reached in time, and they get faster", () => {
  for (let n = 0; n < BALLS; n++) for (let i = 0; i <= 10; i++) {
    const ball = delivery(n, () => i / 10.001);
    assert.ok(ball.travel >= 700 && ball.travel <= 1900, `${ball.travel}`);
  }
  assert.ok(delivery(17, () => 0.5).travel < delivery(0, () => 0.5).travel);
});

test("overs and season", () => {
  assert.deepEqual([overs(0), overs(5), overs(6), overs(17)], ["0.0", "0.5", "1.0", "2.5"]);
  assert.deepEqual([[11, 1], [11, 31], [0, 6], [0, 7], [10, 30]].map(([m, d]) => isChristmas(new Date(2026, m, d))),
    [true, true, true, false, false]);
});
