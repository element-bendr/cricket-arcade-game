// Who can bowl: their names and what they say. How each kind bowls is in rules.js.

import { dice } from "./rules.js";

const christmasTeam = [
  { look: "elf", kind: "spin", name: "Twinkle", hint: "Slow spin. Wait for the bounce: it can turn the other way.",
    says: {
      out: ["Dizzy yet?", "It went that way!", "Out to an elf. Tell nobody.", "I wrap presents harder than that.", "Was the bat just for decoration?", "Beaten by someone in curly shoes."],
      six: ["Hey, I'm only little!", "That was my best one!", "Wow. You found the middle. Once.", "Brilliant. Now do it awake.", "Santa will hear about this."],
      four: ["Oi, that was my toe!", "I bowled that for fun.", "Ooh, a four. Somebody call the papers.", "Lovely shot. Shame about the technique.", "I'll allow it. It's Christmas."],
      tame: ["One run. Alert the media.", "I've seen snow move quicker.", "Adorable. Was that on purpose?", "Slow down, you'll pull something."],
      wide: ["You chased that? Bless.", "It was in the next village!", "I could have posted it to you."],
    } },
  { look: "reindeer", kind: "pace", name: "Blitzen", hint: "Pure pace. Pick your side fast.",
    says: {
      out: ["Too quick for you!", "Blink and it's gone!", "I have hooves and I'd have hit that.", "Did you want it gift-wrapped?", "That was my warm-up ball.", "Take your time. Oh. You did."],
      six: ["Lucky swing.", "Right. Faster, then.", "Your eyes were shut. I saw.", "Enjoy it. I'm only getting angrier.", "Even a broken clock, mate."],
      four: ["My gran runs faster than that ball.", "Enjoy it. Last one.", "Edged it. Don't pretend.", "Wow, you were nearly ready.", "I'll slow down when you say please."],
      tame: ["All that swinging for one?", "I've sneezed further than that.", "Thrilling. Truly.", "Did the bat fall asleep?"],
      wide: ["That one was for the crowd.", "You'd swing at a passing bus.", "Brave. Pointless, but brave."],
    } },
  { look: "santa", kind: "tricks", name: "Santa", hint: "Every trick in the sack. Watch the ball, not the arm.",
    says: {
      out: ["Ho ho no!", "Straight on the naughty list!", "I know what you did. You missed.", "You asked for a bat. Ask for lessons.", "Coal is too good for that shot.", "I've seen better footwork on a chimney."],
      six: ["No presents for you.", "Who gave you that bat? Oh. Me.", "Fine. Socks. You're getting socks.", "I'm returning your letter.", "Very nice. The elves are crying."],
      four: ["That one's coming off your list.", "Mind the sleigh!", "Good boy. Still getting socks.", "I'll pretend I was being kind.", "Did you practise? It doesn't show."],
      tame: ["One run. My knees are faster.", "A small gift. Very small.", "I've waited all year for that?", "Leave the big hits to the grown-ups."],
      wide: ["You believe in anything, don't you?", "That was a decoy, dear.", "Swinging at snowflakes now?"],
    } },
];

const usualTeam = [
  { look: "spinner", kind: "spin", name: "Uncle Twirl", hint: "Slow spin. Wait for the bounce: it can turn the other way.",
    says: {
      out: ["Read the ball, beta!", "Forty years I've bowled that!", "In my day we used the bat.", "My tea is still hot. That was quick.", "Even your shadow played that better.", "Sharma-ji's son would have hit it."],
      six: ["Mind my moustache!", "In my day that was out.", "Very good. Now fetch it.", "Beginner's luck. Lifelong beginner.", "I let you. Ask anyone."],
      four: ["Hmph. Slog.", "Your timing is fine. Your manners are not.", "I was adjusting my hat.", "Nice. Who taught you? Not me.", "Four runs, zero elegance."],
      tame: ["One run? I'd have taken a nap.", "Such power. The ant is terrified.", "Beta, the boundary is over there.", "At this rate, we finish on Tuesday."],
      wide: ["That ball was for the tea lady.", "Beta. Glasses. Please.", "You would chase a rickshaw too."],
    } },
  { look: "quick", kind: "pace", name: "Thunder", hint: "Pure pace. Pick your side fast.",
    says: {
      out: ["Too quick for you!", "Next!", "Were you waiting for a bus?", "I've had tougher warm-ups.", "The stumps put up more of a fight.", "Good news: you can sit down now."],
      six: ["Lucky swing.", "Right. Faster, then.", "Your bat did that. Not you.", "Remember it. It won't happen again.", "Did your mum see that? She should."],
      four: ["You didn't even see that!", "Edge. Total edge.", "Cute. Do it with your eyes open.", "The fielder was being polite.", "Oh look, it can bat."],
      tame: ["That's it? That's the shot?", "I've had haircuts with more power.", "Stop, you'll hurt the grass.", "One. Wow. Frame it."],
      wide: ["Swinging at the weather now?", "That was nowhere near you, champ.", "Nice breeze. Thanks."],
    } },
  { look: "fox", kind: "tricks", name: "The Fox", hint: "Every trick in the book. Watch the ball, not the arm.",
    says: {
      out: ["Never trust a fox!", "You fell for that?", "It said ‘trap’ on it in big letters.", "I'd say unlucky, but I'd be lying.", "That's the fun of low expectations.", "Somebody check if he's still awake."],
      six: ["I let you have that.", "All part of the plan.", "Confidence. My favourite weakness.", "Lovely. You'll miss the next one.", "Even I'm surprised, and I know everything."],
      four: ["Just as I planned.", "Go on, get comfortable.", "I do love an optimist.", "Good shot. I've sold you the next one.", "Applause. Slow applause."],
      tame: ["One whole run. Don't spend it all.", "Bold. In a very small way.", "Is this the exciting part?", "I've stolen bigger things than that."],
      wide: ["Works every single time.", "You'd buy a bridge from me.", "There was no ball there, friend."],
    } },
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
