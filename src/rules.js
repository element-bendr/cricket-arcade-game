// The rules of the match, with no drawing or timing code, so they can be tested.

export const BALLS = 18;
export const WICKETS = 3;
export const TARGET = 45;

/**
 * One bowler for each over. `travel` lists the times a ball can take from hand
 * to bat, in milliseconds. `turns` is how often it spins across to the other side.
 */
export const BOWLERS = [
  { kind: "spin", runUp: 950, travel: [1600, 1700, 1800], wide: 0.08, turns: 0.45, loop: 165 },
  { kind: "pace", runUp: 1300, travel: [860, 920, 980], wide: 0.1, turns: 0, loop: 95 },
  { kind: "tricks", runUp: 1100, travel: [880, 1200, 1650], wide: 0.18, turns: 0.15, loop: 118 },
];

export const overOf = (balls) => Math.min(Math.floor(balls / 6), BOWLERS.length - 1);

/** What comes down for ball number `n`. `random` returns 0 to 1. `side` is where the ball ends up. */
export function delivery(n, random = Math.random) {
  const bowler = BOWLERS[overOf(n)];
  const side = random() < 0.5 ? "left" : "right";
  const wide = random() < bowler.wide;
  const travel = bowler.travel[Math.floor(random() * bowler.travel.length)];
  // Only a slower ball turns, so there is time to see it go.
  const turns = !wide && travel >= 1200 && random() < bowler.turns;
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

export const newMatch = () => ({ runs: 0, balls: 0, wickets: 0, sixes: 0, fours: 0, spells: BOWLERS.map(() => ({ runs: 0, wickets: 0 })), result: null });

/** The match after one more ball. */
export function play(match, ball) {
  const bowling = overOf(match.balls);
  const next = {
    ...match,
    spells: match.spells.map((spell, i) => (i === bowling ? { runs: spell.runs + ball.runs, wickets: spell.wickets + (ball.out ? 1 : 0) } : spell)),
    runs: match.runs + ball.runs,
    balls: match.balls + (ball.extra ? 0 : 1),
    wickets: match.wickets + (ball.out ? 1 : 0),
    sixes: match.sixes + (ball.runs === 6 ? 1 : 0),
    fours: match.fours + (ball.runs === 4 ? 1 : 0),
  };
  // Reaching the target wins, but the batter carries on, so every bowler gets an over.
  if (next.wickets >= WICKETS || next.balls >= BALLS) next.result = next.runs >= TARGET ? "won" : next.runs === TARGET - 1 ? "tied" : "lost";
  return next;
}

export const overs = (balls) => `${Math.floor(balls / 6)}.${balls % 6}`;

/** Santa bowls from 1 December to 6 January. */
export function isChristmas(date) {
  return date.getMonth() === 11 || (date.getMonth() === 0 && date.getDate() <= 6);
}
