// "Tip the hive": a small version of this year's game with our robot, two ways to play.
//   Free play:   no clock. Nothing moves until you do. A short checklist teaches the moves.
//   Real match:  like the real thing, only shorter. A countdown, then autonomous (the robot drives
//                itself, as ours does, and tips the hive twice), then 30 seconds of driving against a
//                computer-driven red alliance, then parking.
// Scoring is the real scoring for what's here: 20 points a tip, 5 for finishing in the loading zone.
// The real hive tips on weight; NEED = 5 is our stand-in. HOLD = 4 is the real limit (G407).
// Mouse to drive, click or hold to launch. With a finger, slide to drive and it launches when lined up. Keyboard: arrow keys and space.
(() => {
  const box = $("#hive-game");
  if (!box) return;
  const W = 640,
    H = 420,
    FLOOR = 384,
    PX = 320,
    PY = 188,
    ARM = 118,
    TILT = 0.36,
    NEED = 5,
    HOLD = 4,
    G = 900,
    INK = "#12144f",
    ZONE = 112,
    REACH = 96;
  const AUTO = 7,
    SWAP = 3,
    DRIVE = 30,
    LATE = 8; // seconds in each part of a match

  // ---------- One field: robot, pollen, flowers and a hive. Two of them run in a match. ----------
  function Field(cv, tone, { onTip, pace = 1 } = {}) {
    const g = cv.getContext("2d");
    let bot, balls, held, flowers, lean, angle, shake, cool, firing, emptying, rest;
    const f = { tips: 0, launched: 0, picked: 0, keys: {}, down: false, blink: false, aim: true };
    const cell = (side) => {
      const c = Math.cos(angle),
        s = Math.sin(angle),
        x = side * ARM;
      return { x: PX + x * c + 34 * s, y: PY + x * s - 34 * c };
    };
    const toward = () => (bot.x < PX ? 1 : -1),
      loose = (x, y = FLOOR - 9) => ({ x, y, vx: 0, vy: 0, r: 9, turn: Math.random() * 6 });
    f.reset = () => {
      bot = { x: 70, to: 70, dir: 1, load: HOLD, wheel: 0, roll: 0, v: 0 };
      balls = [190, 232, 268, 300, 352, 390, 436, 480, 530].map((x) =>
        loose(x + Math.random() * 16 - 8),
      );
      held = [];
      flowers = [
        { x: 18, n: 3, t: 0 },
        { x: W - 18, n: 3, t: 0 },
      ];
      lean = -1;
      angle = TILT;
      shake = cool = rest = 0;
      firing = emptying = false;
      f.tips = f.launched = f.picked = 0;
      f.keys = {};
      f.down = false; // lean -1: the left cell is up
    };
    Object.defineProperties(f, {
      x: { get: () => bot.x },
      load: { get: () => bot.load },
      to: {
        set: (x) => {
          bot.to = x;
        },
      },
      parked: { get: () => bot.x < ZONE },
      lined: { get: () => Math.abs(bot.x + toward() * REACH - cell(lean).x) < 34 },
      held: { get: () => held.length },
    });

    function launch() {
      if (cool > 0 || !bot.load) return;
      cool = 0.24 * pace;
      bot.load--;
      f.launched++;
      const t = cell(lean),
        y0 = FLOOR - 62,
        vy = -Math.sqrt(2 * G * (y0 - 34)),
        flight = -vy / G + Math.sqrt((2 * Math.max(1, t.y - 64)) / G);
      balls.push({ x: bot.x, y: y0, vx: (toward() * REACH) / flight, vy, r: 9, live: true, turn: 0 });
    }
    function tip() {
      f.tips++;
      shake = 1;
      const c = cell(lean);
      held.forEach((b, i) =>
        balls.push({
          x: c.x + b.x,
          y: c.y + b.y,
          vx: lean * (30 + i * 30),
          vy: -90 - i * 12,
          r: 9,
          turn: i,
        }),
      );
      held = [];
      lean *= -1;
      rest = (pace - 1) * 1.5;
      onTip?.(c);
    }
    // What the robot does by itself: launch what it holds, then go and find more.
    function think() {
      if (!bot.load) emptying = false;
      if (bot.load >= Math.min(NEED, HOLD) || (bot.load && !balls.some((b) => b.still))) emptying = true;
      if (emptying) {
        bot.to = cell(lean).x + lean * REACH;
        firing = Math.abs(bot.to - bot.x) < 12 && Math.abs(angle + lean * TILT) < 0.1;
      } else {
        firing = false;
        const near = balls
          .filter((b) => b.still)
          .sort((a, b) => Math.abs(a.x - bot.x) - Math.abs(b.x - bot.x))[0];
        if (near) bot.to = near.x;
      }
    }
    // how: "self" (the robot drives), "you" (your controls) or "hold" (hands off, wait)
    f.step = (dt, how) => {
      rest -= dt;
      if (how === "self" && rest <= 0) think();
      else if (how === "you") {
        firing = (f.down && (!f.finger || f.lined)) || !!f.keys[" "];
        if (f.keys.ArrowLeft) bot.to = bot.x - 60;
        if (f.keys.ArrowRight) bot.to = bot.x + 60;
      } else {
        firing = false;
        bot.to = how === "park" ? 78 : bot.x;
      }
      const d = Math.max(46, Math.min(W - 46, bot.to)) - bot.x,
        top = 340 / pace,
        want = Math.max(-top, Math.min(top, d * 9));
      bot.v += Math.max(-2600 * dt, Math.min(2600 * dt, want - bot.v));
      bot.x += bot.v * dt;
      bot.wheel += (bot.v * dt) / 12;
      bot.roll += dt * (how === "hold" ? 2 : 14);
      if (firing && bot.load) bot.dir = toward();
      else if (Math.abs(bot.v) > 30) bot.dir = Math.sign(bot.v);
      cool -= dt;
      if (firing) launch();
      for (const b of balls)
        if (b.still && !b.gone && Math.abs(b.x - (bot.x + bot.dir * 16)) < 40) {
          // intake
          if (bot.load < HOLD && !(firing && cool > 0)) {
            b.gone = true;
            bot.load++;
            f.picked++;
          } else if (Math.abs(bot.v) > 40) b.vx = bot.v * 1.15;
        }
      for (const w of flowers) {
        w.t += dt;
        if (w.t > 2 && w.n < 3) {
          w.n++;
          w.t = 0;
        }
        if (w.n && bot.load < HOLD && Math.abs(bot.x - w.x) < 46 && (w.wait = (w.wait || 0) - dt) < 0) {
          w.n--;
          w.t = 0;
          w.wait = 0.22;
          bot.load++;
          f.picked++;
        }
      } // flowers refill
      angle += (-lean * TILT - angle) * Math.min(1, dt * 7);
      shake = Math.max(0, shake - dt * 2);
      const c = cell(lean),
        settled = Math.abs(angle + lean * TILT) < 0.16;
      for (const b of balls) {
        const py = b.y;
        b.vy += G * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.turn += (b.vx * dt) / 9;
        if (
          b.live &&
          settled &&
          b.vy > 0 &&
          py <= c.y - 18 &&
          b.y > c.y - 26 &&
          Math.abs(b.x - c.x) < 42
        ) {
          const i = held.length;
          b.gone = true;
          held.push({ x: [-18, 2, 20, -9, 12][i], y: [14, 18, 12, -1, 0][i] });
          if (held.length >= NEED) {
            tip();
            break;
          }
        }
        if (b.y > FLOOR - b.r) {
          b.y = FLOOR - b.r;
          b.vy = b.vy > 70 ? b.vy * -0.45 : 0;
          b.live = false;
          b.vx *= Math.exp(-dt * 2.4);
        }
        b.still = !b.live && b.y > FLOOR - b.r - 2;
        if (b.x < 44) {
          b.x = 44;
          b.vx = Math.abs(b.vx) * 0.5;
        }
        if (b.x > W - 44) {
          b.x = W - 44;
          b.vx = -Math.abs(b.vx) * 0.5;
        }
      }
      const floor = balls.filter((b) => b.still && !b.gone).sort((a, b) => a.x - b.x);
      for (let i = 1; i < floor.length; i++) {
        const a = floor[i - 1],
          b = floor[i],
          o = 18 - (b.x - a.x);
        if (o > 0) {
          a.x -= o * 0.25;
          b.x += o * 0.25;
        }
      }
      balls = balls.filter((b) => !b.gone);
    };

    // ---------- drawing ----------
    const path = (pts, close = true) => {
      g.beginPath();
      pts.forEach(([x, y]) => g.lineTo(x, y));
      if (close) g.closePath();
    };
    const ball = (x, y, r = 9, turn = 0) => {
      g.save();
      g.translate(x, y);
      g.rotate(turn);
      g.fillStyle = "#ffc629";
      g.strokeStyle = INK;
      g.lineWidth = r / 4.5;
      g.beginPath();
      g.arc(0, 0, r, 0, 7);
      g.fill();
      g.stroke();
      g.fillStyle = INK;
      for (const [a, b] of [
        [-0.35, -0.25],
        [0.35, -0.35],
        [0, 0.4],
      ]) {
        g.beginPath();
        g.arc(a * r, b * r, r * 0.15, 0, 7);
        g.fill();
      }
      g.restore();
    };
    // One hive cell: a honeycomb basket, open at the top. The raised one glows honey and shows
    // how many more pollen it needs before the hive tips.
    const CUP = [
      [-46, -26],
      [-46, 10],
      [-23, 34],
      [23, 34],
      [46, 10],
      [46, -26],
    ];
    const hexAt = (x, y, r) =>
      path(
        [0, 1, 2, 3, 4, 5].map((k) => [
          x + r * Math.cos((Math.PI / 3) * k + Math.PI / 6),
          y + r * Math.sin((Math.PI / 3) * k + Math.PI / 6),
        ]),
      );
    function drawCell(side) {
      const c = cell(side),
        lit = side === lean;
      g.save();
      g.translate(c.x, c.y);
      g.rotate(angle * 0.9);
      g.lineJoin = g.lineCap = "round";
      path(CUP);
      g.fillStyle = lit ? "#fff1c9" : "#eef0fb";
      g.fill();
      g.save();
      path(CUP);
      g.clip();
      g.strokeStyle = lit ? "rgba(229,159,0,.45)" : "rgba(58,64,196,.16)";
      g.lineWidth = 1.5; // honeycomb inside
      for (let row = 0, y = -30; y < 44; row++, y += 13.5)
        for (let x = -54 + (row % 2) * 7.8; x < 56; x += 15.6) {
          hexAt(x, y, 9);
          g.stroke();
        }
      g.restore();
      path(CUP, false);
      g.lineWidth = 6;
      g.strokeStyle = lit ? "#e59f00" : tone.line;
      g.stroke();
      g.fillStyle = lit ? "#e59f00" : tone.line;
      for (const x of [-46, 46]) {
        g.beginPath();
        g.roundRect(x - 7, -31, 14, 8, 4);
        g.fill();
      } // lips
      g.restore();
      if (!lit) return;
      held.forEach((b, i) => ball(c.x + b.x, c.y + b.y, 9, i));
      for (let i = 0; i < NEED; i++) {
        // progress pips above the raised cell
        hexAt(c.x - 28 + i * 14, c.y - 50, 6);
        g.fillStyle = i < held.length ? "#ffc629" : "#fff";
        g.fill();
        g.lineWidth = 2;
        g.strokeStyle = INK;
        g.stroke();
      }
    }
    // Our robot from the side, facing right: silver frame, black launcher plates with fins at the
    // back, intake bar on long arms at the front, blue ramp wedge, black and yellow mecanum wheels.
    function drawBot() {
      const steel = "#b9bfd4",
        edge = "#6b7296",
        black = "#1b1d2b";
      g.save();
      g.translate(bot.x, FLOOR);
      g.scale(bot.dir, 1);
      g.lineJoin = g.lineCap = "round";
      const bar = (x, y, w, h) => {
        // a length of goBILDA channel with its holes
        g.fillStyle = steel;
        g.strokeStyle = edge;
        g.lineWidth = 1.5;
        g.beginPath();
        g.roundRect(x, y, w, h, 2);
        g.fill();
        g.stroke();
        g.fillStyle = edge;
        const n = Math.floor(Math.max(w, h) / 8);
        for (let i = 0; i < n; i++) {
          const at = (i + 0.5) / n;
          g.beginPath();
          g.arc(x + (w > h ? at * w : w / 2), y + (w > h ? h / 2 : at * h), 1.7, 0, 7);
          g.fill();
        }
      };
      g.fillStyle = "#3a5fc8";
      g.strokeStyle = "#233f94";
      g.lineWidth = 1.5;
      path([
        [30, -22],
        [52, -3],
        [30, -3],
      ]);
      g.fill();
      g.stroke();
      bar(-12, -82, 8, 62);
      bar(20, -66, 8, 46);
      bar(-12, -50, 40, 8);
      g.fillStyle = "rgba(255,255,255,.65)";
      g.fillRect(-4, -42, 24, 18);
      for (let i = 0; i < bot.load; i++) ball(3 + (i % 2) * 10, -28 - ((i / 2) | 0) * 9, 4.8); // hopper
      g.fillStyle = black;
      g.strokeStyle = "#000";
      g.beginPath();
      g.roundRect(-9, -98, 25, 30, 3);
      g.fill();
      g.fillStyle = "#3b3e52";
      for (let i = 0; i < 4; i++) g.fillRect(-5, -93 + i * 6, 17, 2.5); // hub
      g.fillStyle = "#4dd2ff";
      g.fillRect(-12, -55, 40, 3.5); // LED strip
      g.fillStyle = black;
      path([
        [-20, -18],
        [-50, -22],
        [-46, -33],
        [-53, -42],
        [-44, -47],
        [-46, -58],
        [-35, -59],
        [-31, -71],
        [-21, -64],
        [-11, -68],
        [-8, -46],
      ]);
      g.fill(); // launcher plate
      g.fillStyle = "#555a73";
      g.beginPath();
      g.arc(-27, -42, 8.5, 0, 7);
      g.fill();
      g.strokeStyle = "#d8dcec";
      g.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const a = bot.roll * 1.5 + i * 2.1;
        g.beginPath();
        g.moveTo(-27, -42);
        g.lineTo(-27 + Math.cos(a) * 7, -42 + Math.sin(a) * 7);
        g.stroke();
      }
      g.fillStyle = "#f2b705";
      g.fillRect(-47, -30, 17, 8);
      g.fillStyle = black;
      g.fillRect(-33, -30, 5, 8); // motor
      bar(-44, -24, 84, 10);
      g.strokeStyle = edge;
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(22, -46);
      g.lineTo(58, -17);
      g.stroke();
      g.strokeStyle = steel;
      g.lineWidth = 2;
      g.stroke(); // intake arm
      g.fillStyle = black;
      g.beginPath();
      g.arc(59, -15, 7, 0, 7);
      g.fill();
      g.strokeStyle = "#8f96b5";
      g.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const a = -bot.roll + i * 2.1;
        g.beginPath();
        g.moveTo(59, -15);
        g.lineTo(59 + Math.cos(a) * 6, -15 + Math.sin(a) * 6);
        g.stroke();
      }
      for (const x of [-31, 25]) {
        // mecanum wheels: black with angled yellow rollers
        g.save();
        g.translate(x, -13);
        g.rotate(bot.wheel * bot.dir);
        g.fillStyle = black;
        g.beginPath();
        g.arc(0, 0, 13, 0, 7);
        g.fill();
        g.strokeStyle = "#f2b705";
        g.lineWidth = 3;
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4;
          g.beginPath();
          g.moveTo(Math.cos(a) * 7, Math.sin(a) * 7);
          g.lineTo(Math.cos(a + 0.42) * 11.5, Math.sin(a + 0.42) * 11.5);
          g.stroke();
        }
        g.fillStyle = steel;
        g.beginPath();
        g.arc(0, 0, 4, 0, 7);
        g.fill();
        g.restore();
      }
      g.restore();
      const px = bot.x + bot.dir * 8;
      g.fillStyle = tone.plate;
      g.strokeStyle = "#fff";
      g.lineWidth = 1.5;
      g.beginPath();
      g.roundRect(px - 21, FLOOR - 69, 42, 14, 2);
      g.fill();
      g.stroke();
      g.fillStyle = "#fff";
      g.font = "800 11.5px Figtree, sans-serif";
      g.textAlign = "center";
      g.fillText(tone.sign, px, FLOOR - 58);
    }
    f.draw = () => {
      g.setTransform(cv.width / W, 0, 0, cv.width / W, 0, 0);
      g.clearRect(0, 0, W, H);
      g.fillStyle = "#dfe3f7";
      g.fillRect(0, FLOOR, W, H - FLOOR);
      g.fillStyle = "#c9cff0";
      for (let x = 0; x < W; x += 80) g.fillRect(x, FLOOR, 2, H);
      g.fillStyle = f.blink && performance.now() % 600 > 300 ? "#ffc629" : tone.line;
      g.fillRect(36, FLOOR, ZONE - 36, 7);
      g.fillStyle = tone.line;
      g.font = "600 12px Figtree, sans-serif";
      g.textAlign = "left";
      g.fillText("Loading zone", 38, FLOOR + 22);
      flowers.forEach((w) => {
        g.fillStyle = "#2f9e44";
        g.fillRect(w.x - 11, FLOOR - 92, 4, 92);
        g.fillRect(w.x + 7, FLOOR - 92, 4, 92);
        g.fillStyle = "#f08c00";
        g.beginPath();
        g.roundRect(w.x - 15, FLOOR - 100, 30, 10, 4);
        g.fill();
        for (let i = 0; i < w.n; i++) ball(w.x, FLOOR - 9 - i * 17, 8);
      });
      // The hive's stand: a solid A-frame tower with a crossbar and two feet
      g.save();
      g.lineJoin = "round";
      g.fillStyle = "#c9cfec";
      g.strokeStyle = "#8d94b8";
      g.lineWidth = 2.5;
      path([
        [PX - 13, PY + 2],
        [PX + 13, PY + 2],
        [PX + 70, FLOOR - 6],
        [PX - 70, FLOOR - 6],
      ]);
      g.fill();
      g.stroke();
      g.globalCompositeOperation = "destination-out";
      path([
        [PX, PY + 34],
        [PX + 44, FLOOR - 26],
        [PX - 44, FLOOR - 26],
      ]);
      g.fill();
      g.globalCompositeOperation = "source-over";
      g.strokeStyle = "#8d94b8";
      path([
        [PX, PY + 34],
        [PX + 44, FLOOR - 26],
        [PX - 44, FLOOR - 26],
      ]);
      g.stroke();
      g.fillStyle = "#8d94b8";
      g.beginPath();
      g.roundRect(PX - 58, FLOOR - 74, 116, 7, 3);
      g.fill(); // crossbar
      for (const x of [PX - 92, PX + 52]) {
        g.beginPath();
        g.roundRect(x, FLOOR - 8, 40, 8, 3);
        g.fill();
      } // feet
      g.restore();
      // The beam the two cells sit on, with bolt holes, and a gold hexagon pivot
      g.save();
      g.translate(PX, PY + Math.sin(shake * 30) * shake * 3);
      g.rotate(angle);
      g.fillStyle = INK;
      g.beginPath();
      g.roundRect(-ARM - 8, -7, ARM * 2 + 16, 14, 7);
      g.fill();
      g.fillStyle = "#4a52c8";
      for (let x = -ARM + 10; x <= ARM - 10; x += 22) {
        if (Math.abs(x) > 16) {
          g.beginPath();
          g.arc(x, 0, 2.6, 0, 7);
          g.fill();
        }
      }
      g.restore();
      hexAt(PX, PY, 15);
      g.fillStyle = "#ffc629";
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = INK;
      g.stroke();
      g.fillStyle = INK;
      g.beginPath();
      g.arc(PX, PY, 4, 0, 7);
      g.fill();
      drawCell(-1);
      drawCell(1);
      // aim: a dotted arc that turns honey when you're lined up
      const c = cell(lean),
        dir = toward(),
        x1 = bot.x + dir * REACH,
        on = Math.abs(x1 - c.x) < 40;
      if (bot.load && f.aim) {
        g.setLineDash([2, 9]);
        g.lineWidth = 4;
        g.strokeStyle = on ? "#e59f00" : "rgba(18,20,79,.24)";
        g.beginPath();
        g.moveTo(bot.x, FLOOR - 104);
        g.bezierCurveTo(bot.x + dir * 26, -18, x1 - dir * 22, -6, x1, c.y - 34);
        g.stroke();
        g.setLineDash([]);
      }
      drawBot();
      balls.forEach((b) => ball(b.x, b.y, b.r, b.turn));
    };
    f.reset();
    return f;
  }

  // ---------- The page around it ----------
  box.innerHTML = `<div class="hive-modes" role="group" aria-label="How to play"><button type="button" data-mode="free" aria-pressed="true">Free play</button><button type="button" data-mode="match" aria-pressed="false">Real match</button></div>
    <div class="hive-field"><canvas tabindex="0" role="application" aria-label="Tip the hive game. Arrow keys drive, space launches pollen."></canvas>
      <div class="hive-score"><div><b data-h="a">0</b><span data-h="at"></span></div><div class="mid"><b data-h="b"></b><span data-h="bt"></span></div><div><b data-h="c">0</b><span data-h="ct"></span></div></div>
      <p class="hive-tip" aria-live="polite" hidden></p><div class="hive-call" aria-live="assertive"></div><div class="hive-start" hidden><p></p><button class="btn" type="button">Start the match</button></div></div>
    <div class="hive-rival" hidden><canvas aria-hidden="true"></canvas><div><b>Red alliance</b><span>Driven by the computer, on its own hive. Outscore it to win.</span></div></div>`;
  const cv = $("canvas", box),
    rcv = $(".hive-rival canvas", box),
    over = $(".hive-start", box),
    msg = $("p", over),
    btn = $("button", over),
    say = $(".hive-tip", box),
    call = $(".hive-call", box),
    panel = $("#hive-guide"),
    ui = (k) => $(`[data-h="${k}"]`, box);
  const me = Field(
    cv,
    { line: "#3a40c4", plate: "#232691", sign: TEAM.number },
    {
      onTip(c) {
        const r = cv.getBoundingClientRect(),
          k = r.width / W;
        Bees.burst(r.left + c.x * k, r.top + c.y * k, 2, { up: true, speed: [140, 280] });
        Bees.puff(r.left + c.x * k, r.top + c.y * k, 18);
      },
    },
  );
  const foe = Field(rcv, { line: "#c92a2a", plate: "#c92a2a", sign: "RED" }, { pace: 2.8 });
  foe.aim = false;
  let mode = "free",
    phase = "free",
    left = 0,
    raf = 0,
    last = 0,
    seen = false,
    done = new Set(),
    autoTips = 0,
    idle = 0;
  const note = (t) => {
    if (say.textContent !== t) say.textContent = t;
    say.hidden = !t;
  };
  const shout = (big, small = "", hold = 1500) => {
    call.innerHTML = `<b>${big}</b>${small && `<span>${small}</span>`}`;
    call.classList.remove("on");
    void call.offsetWidth;
    call.classList.add("on");
    clearTimeout(shout.t);
    shout.t = setTimeout(() => call.classList.remove("on"), hold);
  };

  const STEPS = [
    [
      "grab",
      "Pick up pollen",
      "Drive over the yellow balls. The robot holds 4 at a time, like the real game.",
    ],
    ["line", "Line up", "Follow the dotted arc. It turns gold when you’re aimed at the raised side."],
    [
      "fire",
      "Launch",
      touchy
        ? "On a touch screen the robot launches by itself once it’s lined up."
        : "Click or hold to launch. On a keyboard, hold space.",
    ],
    [
      "tip",
      "Tip the hive",
      "Here, five in the raised side swings the whole hive over, so it takes two trips. (The real hive tips on weight, not a set count.) Then the other side is up.",
    ],
  ];
  const PARTS = [
    [
      "auto",
      "Autonomous",
      `Hands off. Our code drives the robot for ${AUTO} seconds and goes for two tips, like our real one. (30 seconds at a real match.)`,
    ],
    [
      "swap",
      "Pick up controllers",
      "A short pause while the drivers get ready. (8 seconds at a real match.)",
    ],
    ["drive", "Driver control", `${DRIVE} seconds and it’s all you. (2 minutes at a real match.)`],
    ["late", "Endgame", "Finish in the blue loading zone for 5 more points."],
  ];
  function guide() {
    const list = mode === "free" ? STEPS : PARTS,
      now =
        mode === "free"
          ? STEPS.find((s) => !done.has(s[0]))?.[0]
          : phase === "drive" && left < LATE
            ? "late"
            : phase,
      order = list.map((s) => s[0]);
    panel.innerHTML = `<p>${mode === "free" ? "No clock and no opponent. Nothing moves until you do, so drive around and get a feel for it." : "Same order as a real FTC match, just shorter. Each tip is 20 points."}</p><ol>${list.map(([k, t, d], i) => `<li class="${k === now ? "now" : mode === "free" ? (done.has(k) ? "did" : "") : order.indexOf(now) > i || phase === "over" ? "did" : ""}"><b>${t}</b><span>${d}</span></li>`).join("")}</ol>${mode === "free" && done.size === 4 ? "<p><b>You’ve got it.</b> Ready for a real match?</p>" : ""}`;
  }
  const learn = (k) => {
    if (!done.has(k)) {
      done.add(k);
      guide();
    }
  };
  const points = (f) => f.tips * 20;
  function board() {
    const set = (k, v, t) => {
      if (ui(k).textContent !== String(v)) ui(k).textContent = v;
      if (ui(`${k}t`).textContent !== t) ui(`${k}t`).textContent = t;
    };
    if (mode === "free") {
      set("a", me.tips, me.tips === 1 ? "tip" : "tips");
      set("b", "", "");
      set("c", `${me.load}/${HOLD}`, "pollen");
    } else {
      set("a", points(me) + (phase === "over" && me.parked ? 5 : 0), "you");
      set(
        "b",
        phase === "ready" || phase === "count" ? "" : Math.max(0, Math.ceil(left)),
        { auto: "autonomous", swap: "get ready", drive: left < LATE ? "endgame" : "driver control" }[
          phase
        ] || "",
      );
      set("c", points(foe) + (phase === "over" && foe.parked ? 5 : 0), "red");
    }
  }

  function step(t) {
    const dt = Math.min(0.033, (t - last) / 1000 || 0);
    last = t;
    let how = "you",
      rival = "hold";
    const late0 = left < LATE;
    if (mode === "match") {
      left -= dt;
      how = { auto: "self", drive: "you" }[phase] || "hold";
      rival = { auto: "self", drive: left < 3 ? "park" : "self" }[phase] || "hold";
      if (left <= 0) {
        if (phase === "count") {
          phase = "auto";
          left = AUTO;
          shout("Autonomous", "Hands off! The robot drives itself.", 2200);
          note("Autonomous: our code is driving, not you.");
          guide();
        } else if (phase === "auto") {
          autoTips = me.tips;
          phase = "swap";
          left = SWAP;
          shout(
            "Pick up your controllers",
            `${autoTips} ${autoTips === 1 ? "tip" : "tips"} in autonomous. You’re up next.`,
            2600,
          );
          note("Get ready to drive.");
          guide();
        } else if (phase === "swap") {
          phase = "drive";
          left = DRIVE;
          me.to = me.x;
          me.down = false;
          me.keys = {};
          shout("Drive!", "", 900);
          note(
            touchy
              ? "Your turn. Slide to drive, it launches when lined up."
              : "Your turn. Move to drive, hold to launch.",
          );
          guide();
        } else return finish();
      }
      if (phase === "count") {
        const n = Math.ceil(left);
        if (n !== step.n) {
          step.n = n;
          if (n > 0) shout(n, "", 900);
        }
      }
      if (phase === "drive" && !late0 && left < LATE) {
        shout("Endgame", "Finish in the blue zone for 5 points.", 1600);
        note("Endgame: get back to the blue loading zone.");
        guide();
      }
      if (phase === "drive" && left < DRIVE - 5 && left > LATE)
        note(me.load ? "" : "Empty! Drive over pollen to pick it up.");
      me.blink = phase === "drive" && left < LATE;
      foe.step(dt, rival);
      foe.draw();
    } else {
      if (me.picked) learn("grab");
      if (done.has("grab") && me.load && me.lined) learn("line");
      if (me.launched) learn("fire");
      if (me.tips) learn("tip");
    }
    me.step(dt, how);
    me.draw();
    board();
    idle = mode === "free" && Math.abs(performance.now() - acted) > 4000 ? idle + dt : 0;
    raf = seen && idle < 1 ? requestAnimationFrame(step) : 0; // free play sleeps when nobody is driving
  }
  let acted = 0;
  const run = () => {
    acted = performance.now();
    idle = 0;
    if (!raf && phase !== "ready" && phase !== "over") {
      last = performance.now();
      raf = requestAnimationFrame(step);
    }
  };
  const halt = () => {
    cancelAnimationFrame(raf);
    raf = 0;
  };
  function choose(m) {
    halt();
    mode = m;
    $$("[data-mode]", box).forEach((b) => b.setAttribute("aria-pressed", b.dataset.mode === m));
    $(".hive-rival", box).hidden = m === "free";
    call.classList.remove("on");
    me.reset();
    foe.reset();
    me.blink = false;
    if (m === "free") {
      phase = "free";
      over.hidden = true;
      note(
        touchy
          ? "Slide to drive. It launches when it’s lined up."
          : "Move your mouse to drive. Click or hold to launch.",
      );
      run();
    } else {
      phase = "ready";
      note("");
      msg.innerHTML = `<b>One match, start to finish</b>First the robot runs its autonomous by itself. Then you take over for ${DRIVE} seconds. Beat the red alliance.`;
      btn.textContent = "Start the match";
      over.hidden = false;
      requestAnimationFrame(() => {
        fit();
        foe.draw();
      });
    }
    me.draw();
    board();
    guide();
  }
  function begin() {
    halt();
    me.reset();
    foe.reset();
    phase = "count";
    left = 3;
    step.n = 0;
    over.hidden = true;
    note("Robots ready.");
    guide();
    cv.focus({ preventScroll: true });
    run();
  }
  function finish() {
    halt();
    phase = "over";
    me.down = false;
    me.blink = false;
    note("");
    me.draw();
    foe.draw();
    board();
    guide();
    const a = points(me) + (me.parked ? 5 : 0),
      b = points(foe) + (foe.parked ? 5 : 0),
      old = +store.get("hivePoints") || 0,
      real = +$("[data-ftc='tipHigh']")?.textContent || 6;
    if (a > old) store.set("hivePoints", a);
    msg.innerHTML = `<b>${a > b ? "You win" : a < b ? "Red wins this one" : "A tie"}, ${a} to ${b}</b>${autoTips} ${autoTips === 1 ? "tip" : "tips"} in autonomous, ${me.tips - autoTips} from your driving${me.parked ? ", and parked" : ""}. ${me.tips > real ? `That beats our alliance’s best real match (${real} tips).` : `Our alliance’s best real match is ${real} tips.`}${old && a > old ? " New personal best!" : ""}`;
    btn.textContent = "Play again";
    over.hidden = false;
    btn.focus({ preventScroll: true });
    if (a > b) {
      const r = cv.getBoundingClientRect();
      Bees.burst(r.left + r.width / 2, r.top + r.height / 2, 8, { speed: [180, 380] });
      Bees.puff(r.left + r.width / 2, r.top + r.height / 2, 40);
    }
  }

  const yours = () => phase === "free" || phase === "drive",
    at = (e) => {
      const r = cv.getBoundingClientRect();
      return ((e.clientX - r.left) / r.width) * W;
    };
  cv.addEventListener("pointermove", (e) => {
    if (yours()) {
      me.to = at(e);
      run();
    }
  });
  cv.addEventListener("pointerdown", (e) => {
    if (yours()) {
      me.to = at(e);
      me.down = true;
      me.finger = e.pointerType === "touch";
      run();
    }
  });
  ["pointerup", "pointercancel", "pointerleave"].forEach((n) =>
    cv.addEventListener(n, () => {
      me.down = false;
    }),
  );
  cv.addEventListener("keydown", (e) => {
    if (/^(Arrow(Left|Right)| )$/.test(e.key)) {
      e.preventDefault();
      if (yours()) {
        me.keys[e.key] = true;
        run();
      }
    }
    if (e.key === "Escape" && !/ready|over|free/.test(phase)) choose("match");
  });
  cv.addEventListener("keyup", (e) => {
    me.keys[e.key] = false;
    if (/Arrow/.test(e.key) && yours()) me.to = me.x;
  });
  cv.addEventListener("blur", () => {
    me.keys = {};
  });
  $(".hive-modes", box).onclick = (e) => {
    const b = e.target.closest("button");
    if (b && (b.dataset.mode !== mode || mode === "free")) choose(b.dataset.mode);
  };
  btn.onclick = begin;
  const fit = () => {
    for (const [c, f] of [
      [cv, me],
      [rcv, foe],
    ]) {
      const r = c.getBoundingClientRect();
      if (!r.width) continue;
      c.width = r.width * Math.min(2, devicePixelRatio || 1);
      c.height = (c.width * H) / W;
      f.draw();
    }
  };
  new ResizeObserver(fit).observe(cv);
  new IntersectionObserver(([e]) => {
    seen = e.isIntersecting;
    if (seen) run();
  }).observe(cv);
  choose("free");
})();
