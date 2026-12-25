import { team } from "./bowlers.js";
import { BOWLERS, TARGET, WICKETS, delivery, isChristmas, newMatch, outcome, overOf, overs, play } from "./rules.js";
import { createScene } from "./scene.js";
import { playCheer, playEntrance, playHit, playJingle, playOut, setSound, wakeSound } from "./sound.js";

const $ = (id) => document.getElementById(id);
// Add ?season=christmas or ?season=normal to the address to see either one.
const season = new URLSearchParams(location.search).get("season");
const christmas = season ? season === "christmas" : isChristmas(new Date());
const scene = createScene($("ground"), christmas);

const bowlers = team(christmas);
const HOME = "https://element-bendr.github.io/cricket-arcade-game/";
const INTRO = 2800; // how long each new bowler is introduced for
const LATEST = 200; // a swing this late still counts

const saved = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch { /* private window */ } },
};
let best = Number(saved.get("cricket-best")) || 0;
let soundOn = saved.get("cricket-sound") !== "off";

let match = newMatch();
let phase = "menu"; // menu, intro, bowling, result
let clock = 0; // milliseconds in this phase
let over = 0;
let ball = null;
let swing = null;
let ending = null;
const view = { look: bowlers[0].look, intro: 0, arm: 0, swing: 0, ball: null, broken: 0, party: 0, shake: 0, sparks: [] };

function showScore() {
  $("runs").textContent = `${match.runs}/${match.wickets}`;
  $("need").textContent = match.runs >= TARGET ? "You've won" : `${TARGET - match.runs} to win`;
  $("overs").textContent = `${overs(match.balls)} / 3 overs`;
}

function call(text, kind = "") {
  const el = $("call");
  el.className = "";
  el.textContent = text;
  void el.offsetWidth; // restart the animation
  el.className = text ? `pop ${kind}` : "";
}

/** Brings on the bowler for this over. */
function introduce() {
  phase = "intro";
  clock = 0;
  over = overOf(match.balls);
  const { look, name, hint } = bowlers[over];
  Object.assign(view, { look, intro: 0, arm: 0, ball: null, broken: 0 });
  call("");
  $("quip").textContent = "";
  $("over").textContent = `Over ${over + 1} of ${BOWLERS.length}`;
  $("name").textContent = name;
  $("hint").textContent = hint;
  $("intro").hidden = false;
  playEntrance(over);
}

const pick = (lines) => lines[Math.floor(Math.random() * lines.length)];

function bowl() {
  $("intro").hidden = true;
  $("quip").textContent = "";
  view.intro = 0;
  phase = "bowling";
  clock = 0;
  ball = delivery(match.balls, Math.random, match.spells[over].sixes);
  swing = null;
  ending = null;
  Object.assign(view, { arm: 0, ball: null, broken: 0 });
  call("");
}

function start() {
  wakeSound();
  if (christmas) playJingle();
  match = newMatch();
  showScore();
  $("panel").hidden = true;
  $("start").blur();
  introduce();
}

function hit(side) {
  if (phase === "intro" && clock > 600) return bowl(); // tap to skip
  const { runUp } = BOWLERS[over];
  if (phase !== "bowling" || swing || clock < runUp) return;
  swing = { side, offset: clock - runUp - ball.travel, at: clock };
  const reached = outcome(ball, swing);
  // Contact happens now, or when the ball arrives if the swing was a little early.
  if (!reached.out || Math.abs(swing.offset) <= 190) playHit(reached.runs);
}

function finish() {
  ending = outcome(ball, swing);
  const before = match.runs;
  match = play(match, ending);
  phase = "result";
  clock = 0;
  showScore();
  const bowled = ending.text.includes("owled");
  Object.assign(ending, { bowled, side: swing?.side ?? ball.side, time: ending.runs === 6 ? 1.15 : 0.95, struck: swing && !ball.wide && !bowled });
  if (ending.text.startsWith("Lucky")) ending.side = ball.side;
  call(ending.text, ending.out ? "out" : ending.runs >= 4 ? "big" : "");
  if (ending.out || ending.runs === 6) $("quip").textContent = `${bowlers[over].name}: “${pick(ending.out ? bowlers[over].out : bowlers[over].six)}”`;
  if (ending.out) playOut();
  if (before < TARGET && match.runs >= TARGET) $("quip").textContent = "Target reached! Now bat for your best score.";
  if (ending.runs >= 4) {
    playCheer(ending.runs);
    view.party = 1;
    if (ending.runs === 6) view.shake = 5;
  }
}

function showResult() {
  phase = "menu";
  view.ball = null;
  $("quip").textContent = "";
  call("");
  const record = match.runs > best;
  if (record) { best = match.runs; saved.set("cricket-best", best); }
  const left = WICKETS - match.wickets;
  $("title").textContent = { won: over === BOWLERS.length - 1 ? `You beat ${bowlers[over].name} and friends!` : "You won!", tied: "It's a tie!", lost: match.wickets >= WICKETS ? `${bowlers[over].name} finished you off` : "Out of overs" }[match.result];
  $("summary").textContent = `${match.runs} runs in ${overs(match.balls)} overs, with ${match.sixes} six${match.sixes === 1 ? "" : "es"} and ${match.fours} four${match.fours === 1 ? "" : "s"}. `
    + (match.result === "won" ? `${left} wicket${left === 1 ? "" : "s"} left.` : match.result === "tied" ? "One more run would have won it." : `You needed ${TARGET - match.runs} more.`);
  $("spells").replaceChildren(...match.spells.slice(0, over + 1).map(({ runs, wickets }, i) => {
    const row = document.createElement("li");
    row.textContent = `${bowlers[i].name}: you hit ${runs}, lost ${wickets} wicket${wickets === 1 ? "" : "s"}`;
    return row;
  }));
  $("spells").hidden = false;
  $("rules").hidden = true;
  $("start").textContent = "Bat again";
  $("share").hidden = false;
  $("share").textContent = "Copy my score";
  $("best").textContent = record ? "That's your best score yet." : `Your best: ${best}`;
  $("panel").hidden = false;
  $("start").focus();
  if (match.result === "won") {
    view.party = 1;
    playCheer(6);
    if (christmas) playJingle();
  }
}

function step(ms) {
  clock += ms;
  const seconds = ms / 1000;
  view.party = Math.max(view.party - seconds * 0.6, 0);
  view.shake = Math.max(view.shake - seconds * 12, 0);
  for (const spark of view.sparks) spark.age += seconds;
  view.sparks = view.sparks.filter((spark) => spark.age < spark.life);
  const turn = swing ? Math.min((phase === "bowling" ? clock - swing.at : 200) / 90, 1) : 0;
  view.swing = phase === "menu" ? 0 : turn * (swing?.side === "left" ? -1 : 1);

  if (phase === "intro") {
    view.intro = Math.min(clock / 350, (INTRO - clock) / 250, 1);
    if (clock > INTRO) bowl();
  } else if (phase === "bowling") {
    const { runUp } = BOWLERS[over];
    view.arm = Math.min(clock / runUp, 1);
    const flown = clock - runUp;
    if (flown < 0) return;
    view.ball = scene.ballAt(ball, flown / ball.travel);
    const met = swing && Math.abs(swing.offset) <= 190 && flown >= ball.travel;
    if (met || flown >= ball.travel + LATEST) finish();
  } else if (phase === "result") {
    const t = clock / 1000;
    if (ending.bowled) view.broken = Math.min(t * 5, 1);
    if (ending.struck) {
      view.ball = scene.flight(ending, t);
      if (ending.runs === 6 && !ending.burst && t > ending.time) {
        ending.burst = true;
        view.sparks.push(...scene.sparksAt(view.ball.x, view.ball.y, 46));
      }
      if (t > ending.time) view.ball = null;
    } else view.ball = null;
    if (clock > (ending.runs === 6 ? 2100 : 1500)) {
      if (match.result) showResult();
      else if (overOf(match.balls) !== over) introduce();
      else bowl();
    }
  }
}

let last = 0;
function frame(now) {
  // A long gap means the tab was hidden: do not let the ball jump past the bat.
  const gap = Math.min(now - last, 50);
  last = now;
  step(gap);
  scene.draw(view, now);
  requestAnimationFrame(frame);
}

function showSound() {
  setSound(soundOn);
  $("sound").textContent = soundOn ? "Sound on" : "Sound off";
  $("sound").setAttribute("aria-pressed", soundOn);
}

addEventListener("keydown", (event) => {
  const side = { ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right" }[event.code];
  if (!side || event.repeat) return;
  event.preventDefault();
  hit(side);
});
$("ground").addEventListener("pointerdown", (event) => hit(event.clientX < innerWidth / 2 ? "left" : "right"));
$("start").addEventListener("click", start);
$("sound").addEventListener("click", () => {
  soundOn = !soundOn;
  saved.set("cricket-sound", soundOn ? "on" : "off");
  showSound();
});
$("share").addEventListener("click", async () => {
  const text = `I scored ${match.runs} in ${overs(match.balls)} overs against ${bowlers.map((b) => b.name).join(", ")}. Can you beat it? ${HOME}`;
  try {
    await navigator.clipboard.writeText(text);
    $("share").textContent = "Copied";
  } catch {
    prompt("Copy your score:", text);
  }
});
addEventListener("resize", scene.resize);

if (christmas) $("title").textContent = "Santa's brought friends";
$("summary").textContent = `Score ${TARGET} from three overs, before you lose three wickets. Each over brings a new bowler: ${bowlers[0].name}, ${bowlers[1].name}, then ${bowlers[2].name}.`;
$("best").textContent = best ? `Your best: ${best}` : "";
showScore();
showSound();
requestAnimationFrame(frame);
