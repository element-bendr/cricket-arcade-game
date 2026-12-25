// Who bowls each over: their names and what they say. How they bowl is in rules.js.

const christmasTeam = [
  { look: "elf", name: "Twinkle", hint: "Slow spin. Wait for the bounce: it can turn the other way.",
    out: ["Dizzy yet?", "Wrapped you up!", "It went that way!"], six: ["Hey, I'm only little!", "That was my best one!"] },
  { look: "reindeer", name: "Blitzen", hint: "Pure pace. Pick your side fast.",
    out: ["Too quick for you!", "Blink and it's gone!", "Eat my snow!"], six: ["Lucky swing.", "Right. Faster, then."] },
  { look: "santa", name: "Santa", hint: "Every trick in the sack. Watch the ball, not the arm.",
    out: ["Ho ho no!", "Straight on the naughty list!", "Unwrap that one!"], six: ["No presents for you.", "Who gave you that bat? Oh. Me."] },
];

const usualTeam = [
  { look: "spinner", name: "Uncle Twirl", hint: "Slow spin. Wait for the bounce: it can turn the other way.",
    out: ["Read the ball, beta!", "Forty years I've bowled that!", "It went that way!"], six: ["Mind my moustache!", "In my day that was out."] },
  { look: "quick", name: "Thunder", hint: "Pure pace. Pick your side fast.",
    out: ["Too quick for you!", "Blink and it's gone!", "Next!"], six: ["Lucky swing.", "Right. Faster, then."] },
  { look: "fox", name: "The Fox", hint: "Every trick in the book. Watch the ball, not the arm.",
    out: ["Never trust a fox!", "You fell for that?", "Too easy."], six: ["I let you have that.", "All part of the plan."] },
];

export const team = (christmas) => (christmas ? christmasTeam : usualTeam);
