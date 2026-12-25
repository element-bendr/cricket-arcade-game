import assert from "node:assert/strict";
import { test } from "node:test";
import { readChallenge, tidyName, writeChallenge } from "../src/challenge.js";
import { team } from "../src/bowlers.js";
import { BALLS, BOWLERS, FASTEST, TARGET, WICKETS, delivery, dice, isChristmas, newMatch, outcome, overOf, overs, play } from "../src/rules.js";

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

test("the match ends on the last wicket or the last ball, and the target wins it", () => {
  const run = (match, ball, times) => Array.from({ length: times }).reduce((m) => play(m, ball), match);
  const six = { runs: 6, out: false };
  const dot = { runs: 0, out: false };
  assert.equal(run(newMatch(), six, BALLS - 1).result, null);
  assert.equal(run(newMatch(), six, BALLS).result, "won");
  assert.equal(run(run(newMatch(), six, 10), { runs: 0, out: true }, WICKETS).result, "won");
  assert.equal(run(newMatch(), { runs: 0, out: true }, WICKETS).result, "lost");
  assert.equal(run(newMatch(), dot, BALLS - 1).result, null);
  assert.equal(run(newMatch(), dot, BALLS).result, "lost");
  assert.equal(play({ ...newMatch(), runs: TARGET - 1, balls: BALLS - 1 }, dot).result, "tied");
});

const every = (n, anger = 0) => {
  const balls = [];
  for (const side of [0, 0.9]) for (const wide of [0, 0.9]) for (const pace of [0, 0.5, 0.9]) for (const turn of [0, 0.9]) {
    const rolls = [side, wide, pace, turn];
    balls.push(delivery(n, () => rolls.shift(), anger));
  }
  return balls;
};

test("each over has its own bowler, and every ball leaves time to play it", () => {
  assert.deepEqual([0, 5, 6, 11, 12, 17, 18].map(overOf), [0, 0, 1, 1, 2, 2, 2]);
  assert.equal(BOWLERS.length * 6, BALLS);
  for (let n = 0; n < BALLS; n++) for (const anger of [0, 1, 3, 9]) for (const ball of every(n, anger)) {
    assert.ok(ball.travel >= FASTEST && ball.travel <= 1900, `${ball.travel}`);
    // After the bounce there must be time to see a ball turn.
    if (ball.turns) assert.ok(ball.travel * 0.38 >= 380 && !ball.wide);
  }
  assert.ok(every(0).some((b) => b.turns) && !every(6).some((b) => b.turns));
  assert.ok(Math.max(...every(6).map((b) => b.travel)) < Math.min(...every(0).map((b) => b.travel)));
});

test("sixes make a bowler faster", () => {
  assert.ok(every(6, 2)[4].travel < every(6, 0)[4].travel);
  assert.deepEqual(every(6, 3), every(6, 9));
});

test("runs and wickets go against the bowler of that over", () => {
  let match = newMatch();
  for (let i = 0; i < 6; i++) match = play(match, { runs: 1, out: false });
  match = play(match, { runs: 0, out: true });
  assert.deepEqual(match.spells, [{ runs: 6, wickets: 0, sixes: 0 }, { runs: 0, wickets: 1, sixes: 0 }, { runs: 0, wickets: 0, sixes: 0 }]);
});

test("both teams have a bowler for every over", () => {
  for (const christmas of [true, false]) assert.equal(team(christmas).length, BOWLERS.length);
});

test("overs and season", () => {
  assert.deepEqual([overs(0), overs(5), overs(6), overs(17)], ["0.0", "0.5", "1.0", "2.5"]);
  assert.deepEqual([[11, 1], [11, 31], [0, 6], [0, 7], [10, 30]].map(([m, d]) => isChristmas(new Date(2026, m, d))),
    [true, true, true, false, false]);
});

test("a seed always gives the same balls, and different seeds differ", () => {
  const over = (seed, n) => Array.from({ length: 8 }, (_, i) => delivery(n, dice(seed, overOf(n), i)));
  assert.deepEqual(over(12345, 0), over(12345, 5));
  assert.notDeepEqual(over(1, 0), over(2, 0));
  // Sixes make a ball faster but never change where it goes.
  for (let i = 0; i < 300; i++) {
    const [calm, angry] = [0, 3].map((anger) => delivery(12, dice(99, 2, i), anger));
    assert.deepEqual([calm.side, calm.wide, calm.turns], [angry.side, angry.wide, angry.turns]);
  }
  let left = 0, wide = 0;
  for (let seed = 0; seed < 20000; seed++) { const b = delivery(0, dice(seed, 0, seed % 8)); left += b.side === "left"; wide += b.wide; }
  assert.ok(Math.abs(left / 20000 - 0.5) < 0.015 && Math.abs(wide / 20000 - BOWLERS[0].wide) < 0.01, `${left} ${wide}`);
});

test("a challenge survives the trip through a link", () => {
  for (const name of ["Vijay", "Uncle Ji", "\u0935\u093f\u091c\u092f", "O'Brien-7", "\u{1F3CF} Sam"]) for (const seed of [0, 2 ** 32 - 1, 777]) {
    const challenge = { seed, runs: 41, name, christmas: seed === 777 };
    const link = writeChallenge(challenge);
    assert.match(link, /^#[A-Za-z0-9-]+$/);
    assert.deepEqual(readChallenge(link), challenge);
  }
  assert.equal(readChallenge(writeChallenge({ seed: 1, runs: 0, name: "  ", christmas: true })).name, "A friend");
});

test("damaged links are ignored and names are kept tidy", () => {
  for (const bad of ["", "#", "#rules", "#c1xa-zzzzzzz-41-Vijay", "#c1xa-abc-999-Vijay", "#c1xa-abc-41-", "#c1xh-abc-41-ff", "#c1xh-abc-41-abc", "#c1xa-abc-41-<b>", "#c2xa-abc-41-Vijay"]) assert.equal(readChallenge(bad), null, bad);
  assert.equal(tidyName(" a\u202e  very\nlong name indeed"), "a very long");
});

test("a challenge is won by beating the score, not matching it", () => {
  const all = (runs) => Array.from({ length: BALLS }).reduce((m, _, i) => play(m, { runs: i < runs ? 1 : 0, out: false }), newMatch(11)).result;
  assert.deepEqual([all(9), all(10), all(11)], ["lost", "tied", "won"]);
});
