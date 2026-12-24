// The rules of the match, with no drawing or timing code, so they can be tested.

export const BALLS = 18;
export const WICKETS = 3;
export const TARGET = 45;

/** What the bowler sends down for ball number `n`. `random` returns 0 to 1. */
export function delivery(n, random = Math.random) {
  const side = random() < 0.5 ? "left" : "right";
  const wide = random() < 0.12;
  const kind = random();
  const pace = Math.min(n / BALLS, 1);
  // Milliseconds from the bowler's hand to the bat. Faster as the match goes on.
  let travel = 1350 - 450 * pace;
  let name = "";
  if (kind < 0.18) [travel, name] = [travel * 1.35, "Slower ball"];
  else if (kind > 0.85) [travel, name] = [travel * 0.8, "Quick one"];
  return { side, wide, travel: Math.round(travel), name };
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

export const newMatch = () => ({ runs: 0, balls: 0, wickets: 0, sixes: 0, fours: 0, result: null });

/** The match after one more ball. */
export function play(match, ball) {
  const next = {
    ...match,
    runs: match.runs + ball.runs,
    balls: match.balls + (ball.extra ? 0 : 1),
    wickets: match.wickets + (ball.out ? 1 : 0),
    sixes: match.sixes + (ball.runs === 6 ? 1 : 0),
    fours: match.fours + (ball.runs === 4 ? 1 : 0),
  };
  if (next.runs >= TARGET) next.result = "won";
  else if (next.wickets >= WICKETS || next.balls >= BALLS) next.result = next.runs === TARGET - 1 ? "tied" : "lost";
  return next;
}

export const overs = (balls) => `${Math.floor(balls / 6)}.${balls % 6}`;

/** Santa bowls from 1 December to 6 January. */
export function isChristmas(date) {
  return date.getMonth() === 11 || (date.getMonth() === 0 && date.getDate() <= 6);
}
