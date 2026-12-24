// Draws the ground. The view is 600 units tall, with x = 0 on the middle stump.

const HORIZON = 190;
const CREASE = 505;
const BULBS = ["#ffd873", "#ff6b5e", "#6fd3a0", "#7db8ff"];

/** Screen scale at distance z: 0 is the batter, 1 is the bowler. */
const near = (z) => 1 / (1 + z * 2.1);
const groundY = (z) => HORIZON + (CREASE - HORIZON) * near(z);
/** Steady "random" numbers, so the crowd does not flicker. */
const steady = (n) => { const x = Math.sin(n * 127.1) * 43758.5; return x - Math.floor(x); };

export function createScene(canvas, christmas) {
  const c = canvas.getContext("2d");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const flakes = Array.from({ length: 110 }, (_, i) => ({ x: steady(i), y: steady(i + 500), size: 1 + steady(i + 900) * 2.2 }));
  let half = 400, scale = 1, backdrop;

  function resize() {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = innerWidth * ratio;
    canvas.height = innerHeight * ratio;
    scale = canvas.height / 600;
    half = canvas.width / scale / 2;
    backdrop = document.createElement("canvas");
    backdrop.width = canvas.width;
    backdrop.height = canvas.height;
    const b = backdrop.getContext("2d");
    b.setTransform(scale, 0, 0, scale, half * scale, 0);
    drawBackdrop(b);
  }

  function disc(ctx, x, y, r, fill) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(r, 0.1), 0, Math.PI * 2);
    ctx.fill();
  }
  function shape(ctx, points, fill) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fill();
  }

  function drawBackdrop(b) {
    const sky = b.createLinearGradient(0, 0, 0, HORIZON);
    sky.addColorStop(0, "#0b1730");
    sky.addColorStop(1, "#27406b");
    b.fillStyle = sky;
    b.fillRect(-half, 0, half * 2, HORIZON);
    for (let i = 0; i < 90; i++) disc(b, (steady(i + 40) * 2 - 1) * half, steady(i + 70) * 100, steady(i) * 1.1 + 0.3, "rgb(255 255 255 / 70%)");
    const moon = half > 300 ? 60 : 20;
    b.fillStyle = "#f7f1da";
    b.beginPath();
    b.arc(moon, 78, 17, -1.9, 1.3);
    b.arc(moon - 9, 74, 17, 0.95, -1.4, true);
    b.fill();

    const grass = b.createLinearGradient(0, HORIZON, 0, 600);
    grass.addColorStop(0, "#2b6b43");
    grass.addColorStop(1, "#174a2d");
    b.fillStyle = grass;
    b.fillRect(-half, HORIZON, half * 2, 600 - HORIZON);
    // Mown stripes run away from the batter.
    for (let i = -14; i < 14; i += 2) {
      shape(b, [[i * 26, HORIZON], [(i + 1) * 26, HORIZON], [(i + 1) * 150, 600], [i * 150, 600]], "rgb(255 255 255 / 4%)");
    }
    b.strokeStyle = "#f4f7fb";
    b.lineWidth = 2.5;
    b.beginPath();
    b.ellipse(0, HORIZON + 170, Math.max(half * 1.05, 420), 158, 0, Math.PI, Math.PI * 2);
    b.stroke();

    // Pitch and creases.
    const w = 62;
    const far = near(1.12), close = 1.32;
    const yFar = HORIZON + (CREASE - HORIZON) * far, yClose = 600;
    shape(b, [[-w * far, yFar], [w * far, yFar], [w * close, yClose], [-w * close, yClose]], "#c9b583");
    shape(b, [[-w * far * 0.45, yFar], [w * far * 0.45, yFar], [w * 0.5, yClose], [-w * 0.5, yClose]], "rgb(120 92 48 / 16%)");
    b.fillStyle = "#fff";
    b.fillRect(-78, CREASE - 26, 156, 3);
    b.fillRect(-78 * near(0.92), groundY(0.92), 156 * near(0.92), 1.5);
  }

  function drawStand(time, party) {
    c.fillStyle = "#1a2947";
    c.fillRect(-half, 128, half * 2, 64);
    const colours = christmas ? ["#c8202f", "#f4f7fb", "#2f8f5b", "#e8b64c", "#8ea3c7"] : ["#2f6fd1", "#f4f7fb", "#f08a3c", "#e8b64c", "#8ea3c7"];
    for (let row = 0; row < 4; row++) {
      for (let x = -Math.ceil(half / 11); x <= half / 11; x++) {
        const id = row * 997 + x + 3000;
        if (steady(id) < 0.12) continue;
        const jump = party && !still ? Math.abs(Math.sin(time / 90 + steady(id + 1) * 6)) * 6 * party : 0;
        const px = x * 11 + (row % 2) * 5, py = 142 + row * 13 - jump;
        disc(c, px, py + 5, 4.6, colours[Math.floor(steady(id + 2) * colours.length)]);
        disc(c, px, py, 2.7, ["#8d5a3b", "#c68c62", "#e8b993"][Math.floor(steady(id + 3) * 3)]);
      }
    }
    c.fillStyle = "#e9eef6";
    c.fillRect(-half, 187, half * 2, 6);
    // Roof, with a line of lights hanging below it.
    c.fillStyle = "#0f1d38";
    c.fillRect(-half, 120, half * 2, 8);
    if (christmas) { c.fillStyle = "#f4f7fb"; c.fillRect(-half, 117, half * 2, 4); }
    for (let x = -Math.ceil(half / 16); x <= half / 16; x++) {
      const lit = still || Math.sin(time / 420 + x * 2.1) > -0.45;
      const y = 131 + Math.abs(Math.sin(x * 0.55)) * 4;
      const colour = christmas ? BULBS[Math.abs(x) % 4] : BULBS[0];
      if (lit) { c.globalAlpha = 0.25; disc(c, x * 16, y, 6, colour); }
      c.globalAlpha = lit ? 1 : 0.35;
      disc(c, x * 16, y, 2.3, colour);
      c.globalAlpha = 1;
    }
    for (const side of [-1, 1]) {
      const x = side * Math.min(half - 26, 290);
      c.fillStyle = "#4a5d82";
      c.fillRect(x - 2, 48, 4, 72);
      c.fillStyle = "#31415f";
      c.fillRect(x - 21, 30, 42, 24);
      for (let i = 0; i < 8; i++) disc(c, x - 15 + (i % 4) * 10, 37 + Math.floor(i / 4) * 10, 3.6, "#fff7d6");
      const glow = c.createRadialGradient(x, 42, 4, x, 42, 90);
      glow.addColorStop(0, "rgb(255 247 214 / 32%)");
      glow.addColorStop(1, "rgb(255 247 214 / 0%)");
      c.fillStyle = glow;
      c.fillRect(x - 90, -48, 180, 180);
    }
  }

  function drawTree(x, y, size, time) {
    c.fillStyle = "#5b3b22";
    c.fillRect(x - size * 0.06, y - size * 0.14, size * 0.12, size * 0.16);
    for (let i = 0; i < 3; i++) {
      const top = y - size * (1 - i * 0.24), base = top + size * 0.42, w = size * (0.2 + i * 0.09);
      shape(c, [[x, top], [x + w, base], [x - w, base]], ["#1f7a49", "#1a6a3f", "#155734"][i]);
      shape(c, [[x, top], [x + w * 0.35, top + size * 0.13], [x, top + size * 0.1], [x - w * 0.35, top + size * 0.13]], "#f4f7fb");
    }
    for (let i = 0; i < 9; i++) {
      const row = i % 3, lit = still || Math.sin(time / 300 + i * 1.7) > -0.3;
      c.globalAlpha = lit ? 1 : 0.4;
      disc(c, x + (steady(i + 11) - 0.5) * size * (0.2 + row * 0.18), y - size * (0.72 - row * 0.23), size * 0.028, BULBS[i % 4]);
    }
    c.globalAlpha = 1;
    disc(c, x, y - size, size * 0.05, BULBS[0]);
  }

  /** `arm` goes from 0 (run-up) to 1 (ball released). */
  function drawBowler(arm) {
    const z = 1.02 + (1 - arm) * 0.16, s = near(z), y = groundY(z);
    const bob = arm < 1 && !still ? Math.abs(Math.sin(arm * 14)) * 9 : 0;
    c.save();
    c.translate(-26 * s, y - bob * s);
    c.scale(s * 1.25, s * 1.25);
    const suit = christmas ? "#c8202f" : "#2f6fd1";
    c.lineCap = "round";
    const limb = (width, colour, ...points) => {
      c.strokeStyle = colour; c.lineWidth = width; c.beginPath();
      points.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py))); c.stroke();
    };
    const step = Math.sin(arm * 14) * 10;
    limb(13, suit, [-6, -42], [-8 - step * 0.6, -10]);
    limb(13, suit, [6, -42], [8 + step * 0.6, -10]);
    limb(13, "#1a1f2b", [-9 - step * 0.6, -5], [-12 - step * 0.6, -4]);
    limb(13, "#1a1f2b", [8 + step * 0.6, -5], [12 + step * 0.6, -4]);
    limb(10, suit, [-15, -78], [-27, -58]);
    const angle = -Math.PI * (0.1 + arm * 0.95);
    const hand = [14 + Math.sin(-angle) * 32, -78 + Math.cos(angle) * 32];
    limb(10, suit, [14, -78], hand);
    disc(c, hand[0], hand[1], 5.5, christmas ? "#f4f7fb" : "#8d5a3b");
    if (christmas) {
      c.fillStyle = suit; c.beginPath(); c.ellipse(0, -60, 24, 29, 0, 0, 7); c.fill();
      c.fillStyle = "#1a1f2b"; c.fillRect(-23, -54, 46, 7);
      c.fillStyle = "#ffd873"; c.fillRect(-5, -56, 10, 11);
      disc(c, 0, -98, 14, "#e8b993");
      c.fillStyle = "#f4f7fb"; c.beginPath(); c.ellipse(0, -89, 16, 14, 0, 0, Math.PI); c.fill();
      c.fillRect(-16, -93, 32, 5);
      disc(c, 0, -96, 2.8, "#d9614f");
      disc(c, -5, -101, 1.7, "#1a1f2b"); disc(c, 5, -101, 1.7, "#1a1f2b");
      shape(c, [[-14, -106], [14, -106], [17, -126]], suit);
      c.fillStyle = "#f4f7fb"; c.fillRect(-16, -110, 32, 7);
      disc(c, 18, -126, 5, "#f4f7fb");
    } else {
      c.fillStyle = suit; c.beginPath(); c.ellipse(0, -62, 17, 25, 0, 0, 7); c.fill();
      disc(c, 0, -98, 12, "#8d5a3b");
      c.fillStyle = "#1c3f7d"; c.beginPath(); c.arc(0, -101, 13, Math.PI, 0); c.fill(); c.fillRect(-13, -103, 28, 4);
    }
    c.restore();
  }

  function drawStumps(broken) {
    const wood = christmas ? "#f4f7fb" : "#e3c48a";
    for (let i = -1; i <= 1; i++) {
      c.save();
      c.translate(i * 10, 548);
      c.rotate(broken * (i * 0.55 + 0.12));
      c.fillStyle = wood;
      c.fillRect(-2.7, -62, 5.4, 62);
      if (christmas) for (let y = 4; y < 60; y += 13) shape(c, [[-2.7, -y], [2.7, -y - 5], [2.7, -y - 10], [-2.7, -y - 5]], "#c8202f");
      c.restore();
    }
    for (const i of [-1, 1]) {
      c.save();
      c.translate(i * 5.5 + broken * i * 34, 485 - broken * 46);
      c.rotate(broken * i * 5);
      c.fillStyle = christmas ? "#2f8f5b" : "#c79f5b";
      c.fillRect(-5, -2, 10, 3.6);
      c.restore();
    }
  }

  /** `swing` runs from -1 (left) through 0 (waiting) to 1 (right). */
  function drawBatter(swing) {
    c.save();
    c.translate(-60, 540);
    c.lineCap = "round";
    const limb = (width, colour, ...points) => {
      c.strokeStyle = colour; c.lineWidth = width; c.beginPath();
      points.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py))); c.stroke();
    };
    const shirt = christmas ? "#1d6b43" : "#f08a3c";
    const lean = swing * 7;
    limb(17, "#e9eef6", [-10, -58], [-15, -6]);
    limb(17, "#e9eef6", [11, -58], [16, -6]);
    c.strokeStyle = "#b8c4d8"; c.lineWidth = 1.5;
    for (const [x, d] of [[-14, -4], [14, 4]]) for (let y = -40; y < -8; y += 9) { c.beginPath(); c.moveTo(x - 8 + d * 0.3, y); c.lineTo(x + 8 + d * 0.3, y); c.stroke(); }
    shape(c, [[-19, -62], [20, -62], [24 + lean, -114], [-21 + lean, -114]], shirt);
    if (christmas) { c.fillStyle = "#f4f7fb"; for (let i = 0; i < 6; i++) c.fillRect(-15 + i * 6 + lean * 0.5, -90 + (i % 2) * 4, 3, 3); }
    const grip = [26 + lean + swing * 14, -76 - Math.abs(swing) * 10];
    // The bat: resting by the feet, then swept up to either side.
    c.save();
    c.translate(...grip);
    c.rotate(swing === 0 ? -0.12 : swing > 0 ? -1.75 * swing : -1.9 * swing);
    limb(5, "#2b2f3a", [0, -12], [0, 16]);
    c.fillStyle = "#e0b878";
    c.beginPath(); c.roundRect(-8, 14, 16, 62, 5); c.fill();
    c.fillStyle = "#c8202f"; c.fillRect(-8, 26, 16, 5);
    c.restore();
    limb(11, shirt, [-17 + lean, -106], [-4 + lean, -82], grip);
    limb(11, shirt, [20 + lean, -106], [28 + lean, -90], grip);
    disc(c, grip[0], grip[1], 7, "#f4f7fb");
    disc(c, 2 + lean, -128, 14, "#8d5a3b");
    c.fillStyle = christmas ? "#c8202f" : "#1c3f7d";
    c.beginPath(); c.arc(2 + lean, -130, 16, Math.PI * 0.95, Math.PI * 2.05); c.fill();
    if (christmas) {
      shape(c, [[-12 + lean, -138], [16 + lean, -138], [-18 + lean, -158]], "#c8202f");
      c.fillStyle = "#f4f7fb"; c.beginPath(); c.roundRect(-16 + lean, -133, 36, 8, 4); c.fill();
      disc(c, -19 + lean, -157, 6, "#f4f7fb");
    }
    c.restore();
  }

  /** Where the ball is on its way to the bat: `t` from 0 to 1 and a little beyond. */
  function ballAt(ball, t) {
    const z = Math.max(1 - t, -0.12), s = near(z);
    const bounce = 0.62;
    // It pitches well to one side so the batter can read it, then turns in at the stumps.
    const turn = Math.max(t - bounce, 0) / (1 - bounce);
    const line = (ball.side === "left" ? -1 : 1) * (ball.wide ? 125 : 52 - 34 * Math.min(turn, 1.2) ** 2);
    const height = t < bounce ? 118 * (1 - (t / bounce) ** 2) : 128 * Math.sin(Math.min((t - bounce) / (1 - bounce), 1.2) * 1.15) * 0.52;
    return { x: (-8 + (line + 8) * Math.min(t / bounce, 1)) * s, y: groundY(z) - height * s, r: 9 * s, shadow: groundY(z), s };
  }

  function drawBall({ x, y, r, shadow, s }) {
    if (shadow) { c.fillStyle = "rgb(0 0 0 / 28%)"; c.beginPath(); c.ellipse(x, shadow, 9 * s, 3 * s, 0, 0, 7); c.fill(); }
    disc(c, x, y, r + 1.4, "#fff3c9");
    disc(c, x, y, r, "#c8202f");
    c.strokeStyle = "#fff"; c.lineWidth = Math.max(r * 0.16, 0.6);
    c.beginPath(); c.arc(x - r * 0.9, y, r, -0.8, 0.8); c.stroke();
  }

  /** The ball after it is hit: `t` in seconds. */
  function flight(hit, t) {
    const p = Math.min(t / hit.time, 1);
    const reach = { 6: 1, 4: 0.94, 2: 0.55, 1: 0.35, 0: 0.5 }[hit.runs];
    const z = p * reach, side = hit.side === "left" ? -1 : 1;
    const s = 1 / (1 + z * 5);
    const lift = { 6: 420, 4: 60, 2: 40, 1: 26, 0: 300 }[hit.runs] * Math.sin(p * Math.PI * (hit.runs === 6 ? 0.82 : 1));
    const y = HORIZON + 8 + (CREASE - 30 - HORIZON) * s - lift * (0.35 + 0.65 * s) * 0.62;
    return { x: side * (20 + Math.min(half * 0.72, 260) * p ** 0.8 * reach), y, r: Math.max(9 * s, 2.6), shadow: 0, s };
  }

  function drawSnow(time) {
    if (!christmas) return;
    c.fillStyle = "rgb(255 255 255 / 85%)";
    for (const f of flakes) {
      const t = still ? 0 : time / 1000;
      const y = ((f.y + t * 0.025 * f.size) % 1) * 600;
      const x = (((f.x + Math.sin(t * 0.5 + f.y * 9) * 0.012 + 1) % 1) * 2 - 1) * half;
      c.beginPath(); c.arc(x, y, f.size, 0, 7); c.fill();
    }
  }

  function drawSparks(sparks) {
    for (const spark of sparks) {
      const age = spark.age / spark.life;
      if (age >= 1) continue;
      c.globalAlpha = 1 - age;
      disc(c, spark.x + spark.dx * spark.age, spark.y + spark.dy * spark.age + 70 * spark.age ** 2, 2.8 * (1 - age * 0.5), spark.colour);
    }
    c.globalAlpha = 1;
  }

  function draw(state, time) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(backdrop, 0, 0);
    const shake = still ? 0 : state.shake;
    c.setTransform(scale, 0, 0, scale, (half + Math.sin(time / 18) * shake) * scale, Math.cos(time / 23) * shake * scale);
    drawStand(time, state.party);
    if (christmas) {
      const x = Math.min(half - 34, 300);
      drawTree(-x, 262, 86, time);
      drawTree(x, 262, 86, time);
    }
    const s = near(0.98);
    for (let i = -1; i <= 1; i++) { c.fillStyle = "#f4f7fb"; c.fillRect(i * 10 * s - 1, groundY(0.98) - 62 * s, 2, 62 * s); }
    drawBowler(state.arm);
    const behind = state.ball && !state.ball.shadow;
    if (behind) drawBall(state.ball);
    drawBatter(state.swing);
    drawStumps(state.broken);
    if (state.ball && !behind) drawBall(state.ball);
    drawSparks(state.sparks);
    drawSnow(time);
  }

  const sparksAt = (x, y, count) => Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2, speed = 50 + Math.random() * 120;
    return { x, y, dx: Math.cos(angle) * speed, dy: Math.sin(angle) * speed - 40, age: 0, life: 0.8 + Math.random() * 0.6, colour: BULBS[i % 4] };
  });

  resize();
  return { draw, resize, ballAt, flight, sparksAt };
}
