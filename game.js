import { lineup, team } from "./bowlers.js";
import { NAME_LENGTH, newSeed, readChallenge, tidyName, writeChallenge } from "./challenge.js";
import { KINDS, OVERS, TARGET, WICKETS, delivery, dice, isChristmas, newMatch, outcome, overOf, overs, play } from "./rules.js";
import { createScene as createFlatScene } from "./scene.js";
import { playCheer, playEntrance, playHit, playJingle, playOut, setSound, wakeSound } from "./sound.js";

const $ = (id) => document.getElementById(id);

// The 3D ground needs WebGL 2 and the three.js library. Without either, the flat one is used.
let solid = null;
if (new URLSearchParams(location.search).get("look") !== "flat" && document.createElement("canvas").getContext("webgl2")) {
  try { solid = await import("./scene3d.js"); } catch (error) { console.warn("No 3D ground:", error); }
}
// Add ?season=christmas or ?season=normal to the address to see either one.
const season = new URLSearchParams(location.search).get("season");
const christmasNow = season ? season === "christmas" : isChristmas(new Date());
let christmas, scene, bowlers;
/** Puts out the ground for the season. A challenge brings the season it was set in. */
function setSeason(value) {
  if (christmas === value) return;
  christmas = value;
  scene?.dispose?.();
  scene = (solid?.createScene ?? createFlatScene)($("ground"), christmas);
}

const HOME = "https://element-bendr.github.io/cricket-arcade-game/";
const INTRO = 2800; // how long each new bowler is introduced for
const LATEST = 200; // a swing this late still counts

const saved = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch { /* private window */ } },
};
let best = Number(saved.get("cricket-best")) || 0;
let soundOn = saved.get("cricket-sound") !== "off";

let challenge = null; // the friend's score to beat, if this came from a link
let tries = 0;
let seed = 0; // decides every ball of the match
let sent = 0; // balls bowled this over, wides included
let match = newMatch();
let phase = "menu"; // menu, intro, bowling, result
let clock = 0; // milliseconds in this phase
let over = 0;
let ball = null;
let swing = null;
let ending = null;
const view = { look: "santa", intro: 0, arm: 0, swing: 0, ball: null, broken: 0, party: 0, shake: 0, sparks: [] };

function showScore() {
  $("runs").textContent = `${match.runs}/${match.wickets}`;
  $("need").textContent = match.runs >= match.target ? "You've won" : `${match.target - match.runs} to win`;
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
  sent = 0;
  const { look, name, hint } = bowlers[over];
  Object.assign(view, { look, intro: 0, arm: 0, ball: null, broken: 0 });
  call("");
  say("", "");
  $("over").textContent = `Over ${over + 1} of ${OVERS}`;
  $("name").textContent = name;
  $("hint").textContent = hint;
  $("intro").hidden = false;
  playEntrance(bowlers[over].kind);
}

/** A speech bubble over the bowler. It stays up until the next ball is on its way. */
function say(who, words) {
  $("who-says").textContent = who;
  $("words").textContent = words;
  $("quip").hidden = !words;
}

const used = new Map();
/** A line at random, going through all of them before any comes round again. */
function pick(lines) {
  let left = used.get(lines);
  if (!left?.length) left = lines.filter((line) => lines.length < 2 || line !== used.get(`last ${lines[0]}`));
  const [line] = left.splice(Math.floor(Math.random() * left.length), 1);
  used.set(lines, left); used.set(`last ${lines[0]}`, line);
  return line;
}

function bowl() {
  $("intro").hidden = true;
  view.intro = 0;
  phase = "bowling";
  clock = 0;
  ball = delivery(bowlers[over].kind, dice(seed, over, sent++), match.spells[over].sixes);
  swing = null;
  ending = null;
  Object.assign(view, { arm: 0, ball: null, broken: 0 });
  call("");
}

const whoBowls = (seed) => (challenge?.firstVersion ? team(christmas) : lineup(seed, christmas));

function start() {
  wakeSound();
  if (christmas) playJingle();
  seed = challenge ? challenge.seed : newSeed();
  bowlers = whoBowls(seed);
  tries += 1;
  match = newMatch(challenge ? challenge.runs + 1 : TARGET);
  showScore();
  $("panel").hidden = true;
  $("start").blur();
  introduce();
}

function hit(side) {
  if (phase === "intro" && clock > 600) return bowl(); // tap to skip
  const { runUp } = KINDS[bowlers[over].kind];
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
  const { name, says } = bowlers[over];
  const lines = ending.out ? says.out : ball.wide ? swing && says.wide : { 6: says.six, 4: says.four, 2: says.tame, 1: says.tame }[ending.runs];
  if (lines) say(name, pick(lines));
  if (ending.out) playOut();
  if (before < match.target && match.runs >= match.target) say("Target reached", challenge ? `You've passed ${challenge.name}! Now rub it in.` : "Now bat for your best score.");
  if (ending.runs >= 4) {
    playCheer(ending.runs);
    view.party = 1;
    if (ending.runs === 6) view.shake = 5;
  }
}

function showResult() {
  phase = "menu";
  view.ball = null;
  say("", "");
  call("");
  const record = !challenge && match.runs > best; // a challenge can be replayed, so it does not count
  if (record) { best = match.runs; saved.set("cricket-best", best); }
  const left = WICKETS - match.wickets;
  $("title").textContent = challenge ? {
    won: `You beat ${challenge.name}!`, tied: `Level with ${challenge.name}`, lost: `${challenge.name} still wins`,
  }[match.result] : {
    won: over === OVERS - 1 ? `You beat ${bowlers[over].name} and friends!` : "You won!",
    tied: "It's a tie!",
    lost: match.wickets >= WICKETS ? `${bowlers[over].name} finished you off` : "Out of overs",
  }[match.result];
  const count = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;
  $("summary").textContent = `${count(match.runs, "run")} in ${overs(match.balls)} overs, with ${count(match.sixes, "six", "sixes")} and ${count(match.fours, "four")}. `
    + (challenge ? `${challenge.name} made ${challenge.runs}. ${tries > 1 ? `That was try ${tries}.` : ""}`
      : match.result === "won" ? `${count(left, "wicket")} left.` : match.result === "tied" ? "One more run would have won it." : `You needed ${match.target - match.runs} more.`);
  $("spells").replaceChildren(...match.spells.slice(0, over + 1).map(({ runs, wickets }, i) => {
    const row = document.createElement("li");
    row.textContent = `${bowlers[i].name}: you hit ${runs}, lost ${wickets} wicket${wickets === 1 ? "" : "s"}`;
    return row;
  }));
  $("spells").hidden = false;
  $("rules").hidden = true;
  $("start").textContent = challenge ? "Try again" : "Bat again";
  $("dare").hidden = false;
  $("link").hidden = true;
  $("share").textContent = "Challenge a friend";
  $("normal").hidden = !challenge;
  $("best").textContent = challenge ? "" : record ? "That's your best score yet." : `Your best: ${best}`;
  $("panel").hidden = false;
  $("panel").scrollTop = 0;
  $("start").focus({ preventScroll: true });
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
    view.intro = Math.max(Math.min(clock / 350, (INTRO - clock) / 250, 1), 0.001);
    if (clock > INTRO) bowl();
  } else if (phase === "bowling") {
    const { runUp } = KINDS[bowlers[over].kind];
    view.arm = Math.min(clock / runUp, 1);
    const flown = clock - runUp;
    if (flown < 0) return;
    if (!$("quip").hidden) say("", "");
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
        view.sparks.push(...scene.sparksAt(view.ball, 46));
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
  if (event.target instanceof HTMLInputElement && event.target.type !== "checkbox") return; // typing a name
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
$("dare").addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = tidyName($("who").value);
  $("who").value = name;
  saved.set("cricket-name", name);
  const link = HOME + writeChallenge({ seed, runs: match.runs, name, christmas, firstVersion: challenge?.firstVersion });
  const text = `I made ${match.runs} against ${bowlers[0].name}, ${bowlers[1].name} and ${bowlers[2].name}. Same balls, your turn. Beat it:`;
  // Phones have a share sheet with WhatsApp in it. Elsewhere, copy the message.
  if (navigator.share && matchMedia("(pointer: coarse)").matches) {
    try { return await navigator.share({ text, url: link }); } catch (error) { if (error.name === "AbortError") return; }
  }
  try {
    await navigator.clipboard.writeText(`${text} ${link}`);
    $("share").textContent = "Copied. Now paste it to them";
  } catch {
    $("link").value = link;
    $("link").hidden = false;
    $("link").select();
    $("share").textContent = "Copy the link below";
  }
});
$("normal").addEventListener("click", () => {
  try { history.replaceState(null, "", location.pathname + location.search); } catch { /* the page is in a frame */ }
  challenge = null;
  showMenu();
  $("start").focus();
});
addEventListener("resize", () => scene.resize());
addEventListener("hashchange", () => {
  if (phase !== "menu") return;
  challenge = readChallenge(location.hash);
  showMenu();
});

/** The first panel: a friend's challenge, or an ordinary match. */
function showMenu() {
  setSeason(challenge ? challenge.christmas : christmasNow);
  tries = 0;
  match = newMatch(challenge ? challenge.runs + 1 : TARGET);
  Object.assign(view, { ball: null, broken: 0, arm: 0 });
  bowlers = whoBowls(challenge ? challenge.seed : newSeed()); // before an ordinary match, just someone to stand there
  view.look = bowlers[0].look;
  const names = `${bowlers[0].name}, ${bowlers[1].name}, then ${bowlers[2].name}`;
  $("title").textContent = challenge ? `${challenge.name} made ${challenge.runs}. Beat it.` : christmas ? "Santa's brought friends" : "Cricket Arcade";
  $("summary").textContent = challenge
    ? `You get the same three overs ${challenge.name} faced: ${names}. Three wickets and you're done.`
    : `Score ${TARGET} from three overs, before you lose three wickets. Three bowlers, a new line-up every match, and they never warn you who's next.`;
  $("start").textContent = challenge ? "Take the challenge" : "Start batting";
  $("best").textContent = best && !challenge ? `Your best: ${best}` : "";
  $("rules").hidden = false;
  $("spells").hidden = true;
  $("dare").hidden = true;
  $("normal").hidden = !challenge;
  showScore();
}

$("who").maxLength = NAME_LENGTH;
$("who").value = saved.get("cricket-name") ?? "";
challenge = readChallenge(location.hash);
showMenu();
showSound();
$("loading").hidden = true;
requestAnimationFrame(frame);

// Switches for the effects, and the frame rate. For testing only: add ?effects=on to the address.
if (solid && new URLSearchParams(location.search).get("effects") === "on") {
  const { effects, stats } = solid, boxes = [...document.querySelectorAll("#effects input")];
  $("effects").hidden = false;
  const flip = (box, on) => { effects[box.name] = box.checked = on; };
  for (const box of boxes) box.addEventListener("change", () => { effects[box.name] = box.checked; scene.apply(); showAll(); });
  const showAll = () => { $("all").textContent = boxes.every((box) => box.checked) ? "Turn all off" : "Turn all on"; };
  $("all").addEventListener("click", () => { const on = !boxes.every((box) => box.checked); boxes.forEach((box) => flip(box, on)); scene.apply(); showAll(); });
  addEventListener("keydown", (event) => {
    const box = boxes[Number(event.key) - 1];
    if (!box || event.repeat || event.ctrlKey || event.metaKey || event.altKey || (event.target instanceof HTMLInputElement && event.target.type !== "checkbox")) return;
    flip(box, !box.checked); scene.apply(); showAll();
  });
  setInterval(() => { if ($("effects").open) $("speed").textContent = `${stats.fps} frames a second. ${effects.instancing ? `${stats.copies.toLocaleString()} copies, ${stats.people.toLocaleString()} of them fans, ` : ""}${stats.calls} draw calls.${stats.scale < 1 ? " Sharpness lowered to keep up." : ""}`; }, 500);
}
