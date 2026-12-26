// The rules of the match, with no drawing or timing code, so they can be tested.

export const BALLS = 18;
export const WICKETS = 3;
export const TARGET = 60;

/**
 * The three kinds of bowler. `travel` lists the times a ball can take from hand
 * to bat, in milliseconds. `turns` is how often it spins across to the other side.
 */
export const KINDS = {
  spin: { runUp: 950, travel: [1300, 1450, 1650], wide: 0.12, turns: 0.55, loop: 165 },
  pace: { runUp: 1300, travel: [760, 820, 880], wide: 0.12, turns: 0, loop: 95 },
  tricks: { runUp: 1100, travel: [760, 1200, 1700], wide: 0.2, turns: 0.4, loop: 118 },
};
export const OVERS = 3;

/** No ball is quicker than this, in milliseconds. */
export const FASTEST = 680;

export const overOf = (balls) => Math.min(Math.floor(balls / 6), OVERS - 1);

/**
 * The dice for one ball of a match. The same seed, over and place in the over always
 * roll the same, whatever the batter did before, so two people can face the same match.
 */
export function dice(seed, over, place) {
  let state = (seed ^ Math.imul(over * 64 + place + 1, 0x9e3779b1)) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let x = Math.imul(state ^ (state >>> 15), state | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** One ball from a bowler of this kind. `random` returns 0 to 1. `side` is where the ball ends up.
 * `anger` is how many sixes this bowler has gone for: each one makes them bowl 5% faster, up to 15%. */
export function delivery(kind, random = Math.random, anger = 0) {
  const bowler = KINDS[kind];
  const side = random() < 0.5 ? "left" : "right";
  const wide = random() < bowler.wide;
  const usual = bowler.travel[Math.floor(random() * bowler.travel.length)];
  const travel = Math.max(Math.round(usual * (1 - 0.05 * Math.min(anger, 3))), FASTEST);
  // Only a slower ball turns, so there is time to see it go.
  const turns = !wide && usual >= 1200 && random() < bowler.turns;
  return { side, wide, travel, turns, loop: bowler.loop };
}

/**
 * How a ball ends. `swing` is null when the batter leaves it, otherwise
 * { side, offset }, where offset is milliseconds from the perfect moment.
 */
export function outcome(ball, swing) {
  if (ball.wide) return swing ? { runs: 0, out: false, text: "Swing and a miss" } : { runs: 1, out: false, extra: true, text: "Wide" };
  if (!swing) return { runs: 0, out: true, text: "Bowled!" };
  const miss = Math.abs(swing.offset);
  if (miss > 190) return { runs: 0, out: true, text: swing.offset < 0 ? "Too early. Bowled!" : "Too late. Bowled!" };
  if (swing.side !== ball.side) {
    return miss <= 50 ? { runs: 1, out: false, text: "Lucky edge" } : { runs: 0, out: true, text: "Wrong side. Caught!" };
  }
  if (miss <= 50) return { runs: 6, out: false, text: "SIX!" };
  if (miss <= 95) return { runs: 4, out: false, text: "FOUR!" };
  if (miss <= 140) return { runs: 2, out: false, text: "Two runs" };
  return { runs: 1, out: false, text: "Quick single" };
}

export const newMatch = (target = TARGET) => ({ target, runs: 0, balls: 0, wickets: 0, sixes: 0, fours: 0, spells: Array.from({ length: OVERS }, () => ({ runs: 0, wickets: 0, sixes: 0 })), result: null });

/** The match after one more ball. */
export function play(match, ball) {
  const bowling = overOf(match.balls);
  const next = {
    ...match,
    spells: match.spells.map((spell, i) => (i === bowling ? { runs: spell.runs + ball.runs, wickets: spell.wickets + (ball.out ? 1 : 0), sixes: spell.sixes + (ball.runs === 6 ? 1 : 0) } : spell)),
    runs: match.runs + ball.runs,
    balls: match.balls + (ball.extra ? 0 : 1),
    wickets: match.wickets + (ball.out ? 1 : 0),
    sixes: match.sixes + (ball.runs === 6 ? 1 : 0),
    fours: match.fours + (ball.runs === 4 ? 1 : 0),
  };
  // Reaching the target wins, but the batter carries on, so every bowler gets an over.
  if (next.wickets >= WICKETS || next.balls >= BALLS) next.result = next.runs >= match.target ? "won" : next.runs === match.target - 1 ? "tied" : "lost";
  return next;
}

export const overs = (balls) => `${Math.floor(balls / 6)}.${balls % 6}`;

/** Santa bowls from 1 December to 6 January. */
export function isChristmas(date) {
  return date.getMonth() === 11 || (date.getMonth() === 0 && date.getDate() <= 6);
}
