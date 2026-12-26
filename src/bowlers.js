// Who can bowl: their names and what they say. How each kind bowls is in rules.js.

import { dice } from "./rules.js";

const christmasTeam = [
  { look: "elf", kind: "spin", name: "Twinkle", hint: "Slow spin. Wait for the bounce: it can turn the other way.",
    out: ["Dizzy yet?", "Wrapped you up!", "It went that way!"], six: ["Hey, I'm only little!", "That was my best one!"], four: ["Oi, that was my toe!", "I bowled that for fun."] },
  { look: "reindeer", kind: "pace", name: "Blitzen", hint: "Pure pace. Pick your side fast.",
    out: ["Too quick for you!", "Blink and it's gone!", "Eat my snow!"], six: ["Lucky swing.", "Right. Faster, then."], four: ["My gran runs faster than that ball.", "Enjoy it. Last one."] },
  { look: "santa", kind: "tricks", name: "Santa", hint: "Every trick in the sack. Watch the ball, not the arm.",
    out: ["Ho ho no!", "Straight on the naughty list!", "Unwrap that one!"], six: ["No presents for you.", "Who gave you that bat? Oh. Me."], four: ["That one's coming off your list.", "Mind the sleigh!"] },
];

const usualTeam = [
  { look: "spinner", kind: "spin", name: "Uncle Twirl", hint: "Slow spin. Wait for the bounce: it can turn the other way.",
    out: ["Read the ball, beta!", "Forty years I've bowled that!", "It went that way!"], six: ["Mind my moustache!", "In my day that was out."], four: ["Hmph. Slog.", "Your timing is fine. Your manners are not."] },
  { look: "quick", kind: "pace", name: "Thunder", hint: "Pure pace. Pick your side fast.",
    out: ["Too quick for you!", "Blink and it's gone!", "Next!"], six: ["Lucky swing.", "Right. Faster, then."], four: ["You didn't even see that!", "Edge. Total edge."] },
  { look: "fox", kind: "tricks", name: "The Fox", hint: "Every trick in the book. Watch the ball, not the arm.",
    out: ["Never trust a fox!", "You fell for that?", "Too easy."], six: ["I let you have that.", "All part of the plan."], four: ["Just as I planned.", "Go on, get comfortable."] },
];

/** The first version of the game always sent the same three, in the same order. Old challenge links still need them. */
export const team = (christmas) => (christmas ? christmasTeam : usualTeam);

/**
 * Three bowlers for a match, drawn from its seed so that a friend's challenge meets the same three.
 * There is always one of each kind, in any order. At Christmas both teams turn up.
 */
export function lineup(seed, christmas) {
  const roll = dice(seed, 40, 0);
  const chosen = usualTeam.map((usual, i) => (christmas && roll() < 0.6 ? christmasTeam[i] : usual));
  for (let i = chosen.length - 1; i > 0; i--) {
    const j = Math.floor(roll() * (i + 1));
    [chosen[i], chosen[j]] = [chosen[j], chosen[i]];
  }
  return chosen;
}
