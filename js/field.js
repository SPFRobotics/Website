// "Play BIOBUZZ": the whole field in 3D. Two alliances, four robots, both hives.
//   Watch:  a made-up 30-second autonomous for all four robots, with the paths drawn the way the Pedro Pathing
//           visualizer draws them (Bézier curves, control handles, robot outlines). Play, pause, scrub, ½× to 2×.
//   Drive:  pick a robot. Autonomous runs by itself, 8 seconds to pick up the controllers, then 2:00 of driving
//           against three computer-driven robots, with the real point values.
// Three cameras: bird's eye (straight down, like a path planner), driver (from your alliance area) and third person.
//
// Coordinates follow Pedro Pathing: inches, origin in the audience-side corner with red on the left, x to the
// right, y away from the audience, heading 0 along +x and counterclockwise positive.
// Sizes come from the game manual (TU13 section 9): a 144 in. field, hive pivots 43.95 in. up, cells about
// 18.8 in. apart with 20 × 12 in. openings, flowers with their top 21.5 in. up, 23 × 11 in. loading zones and
// 23 × 2 in. gardens. Where the drawings give no number (where flowers, gardens and pollen sit) we picked
// something close. One stand-in: the hive tips after NEED balls; the real one tips on weight.
// If there's no WebGL (or this file can't load) the older 2D "Tip the hive" game in hive.js shows instead.

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const shell = $("#field-wrap"), legacy = $("#hive-wrap"), box = $("#field-game");
const webgl = (() => { try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; } })();
if (shell && box && webgl) {
  shell.hidden = false; if (legacy) legacy.hidden = true;
  const io = new IntersectionObserver(es => {
    if (!es.some(e => e.isIntersecting)) return; io.disconnect();
    boot().catch(err => { console.error(err); shell.hidden = true; if (legacy) legacy.hidden = false; });
  }, { rootMargin: "700px 0px" });
  io.observe(shell);
}

// ---------------------------------------------------------------- the field, in inches ----------
const FW = 144, G = 386, HALF = 9, HOLD = 4, NEED = 5, DT = 1 / 120;
const AUTO = 30, GAP = 8, TELE = 120, END = AUTO + GAP + TELE;
const PIV = 43.95, ARM = 17, TH = 48 * Math.PI / 180, CW = 10, CD = 6, CH = 7;   // hive pivot, arm, tilt; cell half-sizes
const HX = [61, 83];                                                              // red hive, blue hive (x)
const FRAME = { x0: 47.5, x1: 96.5, y0: 47.3, y1: 96.7 };                       // hive frame footprint
const FL = [[36, 3.5], [108, 3.5], [36, 140.5], [108, 140.5]], FL_TOP = 21.5, FL_MID = 7;
const LOAD = [{ x0: 0, x1: 11, y0: 121, y1: 144 }, { x0: 133, x1: 144, y0: 0, y1: 23 }];
const GARDEN = [{ x0: 0, x1: 23, y0: 0, y1: 2 }, { x0: 121, x1: 144, y0: 142, y1: 144 }];
const PARK = [[[11, 135], [11, 114.5]], [[133, 9], [133, 29.5]]];   // end of the match: both robots at least partly in the loading zone
const APARK = [[11, 132], [133, 12]];                                // end of autonomous: in the zone but off the wall, so LEAVE still counts
const DRIVER = [[-30, 100], [-30, 44], [174, 44], [174, 100]];
const R_P = 1.4, R_N = 1.8, MAXV = 54, ACC = 150, MAXW = 4.2, WACC = 20;
const TAGS = ["R1", "R2", "B1", "B2"], NAMES = ["Red 1", "Red 2", "Blue 1", "Blue 2"], SIDE = ["Red", "Blue"];
const HUE = ["#ff5d5d", "#ff9f43", "#4d8dff", "#22d3ee"];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angw = a => Math.atan2(Math.sin(a), Math.cos(a));
const ease = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
const backOut = u => { const c = 1.5; return 1 + (c + 1) * (u - 1) ** 3 + c * (u - 1) ** 2; };
const mir = ([x, y]) => [FW - x, FW - y];
const inRect = (x, y, R, m = 0) => x > R.x0 - m && x < R.x1 + m && y > R.y0 - m && y < R.y1 + m;
const ci = s => s > 0 ? 1 : 0;
const fmt = s => { s = Math.max(0, Math.ceil(s - 1e-6)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
function rng(seed) { return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function bez(P, u) {
  if (P.length === 2) return [P[0][0] + (P[1][0] - P[0][0]) * u, P[0][1] + (P[1][1] - P[0][1]) * u];
  if (P.length === 3) { const a = (1 - u) ** 2, b = 2 * (1 - u) * u, c = u * u; return [a * P[0][0] + b * P[1][0] + c * P[2][0], a * P[0][1] + b * P[1][1] + c * P[2][1]]; }
  const a = (1 - u) ** 3, b = 3 * (1 - u) ** 2 * u, c = 3 * (1 - u) * u * u, d = u ** 3;
  return [a * P[0][0] + b * P[1][0] + c * P[2][0] + d * P[3][0], a * P[0][1] + b * P[1][1] + c * P[2][1] + d * P[3][1]];
}
const sample = (P, n = 40) => Array.from({ length: n + 1 }, (_, i) => bez(P, i / n));
const plen = P => { const s = sample(P, 24); let l = 0; for (let i = 1; i < s.length; i++) l += Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]); return l; };

// A point inside a cell, in field inches. u, v, w are across, along and up the cell; s is which end (+1 far, -1 near).
const rotX = (y, z, a) => [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
function cellPt(h, s, a, u = 0, v = 0, w = 0) {
  const [cv, cw] = rotX(v, w, -s * TH), [y, z] = rotX(s * ARM + cv, cw, a);
  return [h.x + u, 72 + y, PIV + z];
}
const upTop = h => cellPt(h, h.up, h.up * TH, 0, 0, CH);

// ---------------------------------------------------------------- autonomous routines ----------
// Red's two routines, Pedro style: each path is a line or a cubic Bézier, with a heading to end on.
// "face" ends facing the raised cell of our own hive. Blue runs the same routines turned 180° around the field.
const R1 = [
  { p: [[9, 104], [20, 104], [26, 100], [32, 98]], h: "face" }, { shoot: 1 },
  { p: [[32, 98], [26, 110], [14, 118], [13, 120]], h: 0 }, { p: [[13, 120], [38, 120]], h: 0, slow: 1 },
  { p: [[38, 120], [36, 108], [32, 96], [30, 90]], h: "face" }, { shoot: 1 },
  { p: [[30, 90], [18, 84], [14, 74], [18, 72]], h: 0 }, { p: [[18, 72], [32, 72]], h: 0, slow: 1 },
  { p: [[32, 72], [30, 80], [30, 86], [30, 88]], h: "face" }, { shoot: 1 },
  { hunt: 25.5 }, { park: 0 },
];
const R2 = [
  { p: [[9, 40], [18, 40], [26, 44], [32, 46]], h: "face" }, { shoot: 1 },
  { p: [[32, 46], [24, 34], [14, 26], [13, 24]], h: 0 }, { p: [[13, 24], [38, 24]], h: 0, slow: 1 },
  { p: [[38, 24], [36, 34], [34, 42], [34, 46]], h: "face" }, { shoot: 1 },
  { p: [[34, 46], [36, 34], [36, 22], [36, 14]], h: -Math.PI / 2 }, { wait: .35 },
  { p: [[36, 14], [36, 26], [34, 38], [34, 46]], h: "face" }, { shoot: 1 },
  { hunt: 27.6 }, { go: [36, 46], h: "face" },
];
const turn = sc => sc.map(a => a.p ? { ...a, p: a.p.map(mir), h: typeof a.h === "number" ? angw(a.h + Math.PI) : a.h } : a.go ? { ...a, go: mir(a.go) } : { ...a });
const SCRIPTS = [R1, R2, turn(R1), turn(R2)];
const STARTS = [[9, 104, 0], [9, 40, 0], [135, 40, Math.PI], [135, 104, Math.PI]];

// ---------------------------------------------------------------- the simulation ----------
let S, onSay = () => {}, onEnd = () => {};
const say = (text, tone = "") => { if (!S.quiet) onSay(text, tone); };
const ball = (k, x, y, st = "floor") => { const r = k === "p" ? R_P : R_N; return { k, r, x, y, z: r, pz: r, vx: 0, vy: 0, vz: 0, st, tz: 0 }; };

function reset(mode, me = -1) {
  const balls = [], add = b => (balls.push(b), b);
  for (const [y, xs] of [[24, [24, 31, 38, 45]], [120, [24, 31, 38, 45]], [72, [31, 38]]])
    for (const x of xs) { add(ball("p", x, y)); add(ball("p", ...mir([x, y]))); }
  const flowers = FL.map(([x, y]) => ({ x, y, stack: [] }));
  for (const f of flowers) f.stack.push(add(ball("p", f.x, f.y, "flower")));
  const bots = STARTS.map(([x, y, h], i) => ({
    i, a: i < 2 ? 0 : 1, x, y, h, vx: 0, vy: 0, w: 0, held: [], cool: 0, noIn: 0, act: 0, u: 0, seg: null,
    mode: "script", job: "", goal: null, claim: null, ban: new Map(), think: 0, best: 1e9, since: 0, spot: null, plan: null, planAt: -1, kick: 0,
  }));
  for (const b of bots) for (let k = 0; k < HOLD; k++) b.held.push(add(ball("p", b.x, b.y, "held")));
  for (const a of [0, 1]) for (let k = 0; k < 5; k++) add(ball(a ? "b" : "r", 0, 0, "staged"));   // nectar waiting in the alliance area
  const hives = [0, 1].map(a => ({ a, x: HX[a], up: a ? -1 : 1, ang: (a ? -1 : 1) * TH, tip: null, cells: [[], []] }));
  S = { t: 0, mode, me, rand: rng(17670), balls, flowers, bots, hives, pts: [0, 1].map(() => ({ leave: 0, apark: 0, tips: 0, park: 0 })),
    tipped: [0, 0], queue: [], quiet: false, keys: {}, stick: null, once: [], done: false };
  for (const f of flowers) settle(f, true);
}

function step(dt) {
  const t0 = S.t, t = S.t += dt;
  if (t0 < AUTO && t >= AUTO) endAuto();
  if (S.mode === "match") {
    if (t0 < AUTO + GAP && t >= AUTO + GAP) { for (const b of S.bots) b.mode = b.i === S.me ? "player" : "ai"; say("Driver-controlled period. Go!", "go"); }
    if (t0 < END - 60 && t >= END - 60) { let k = 0; for (const a of [0, 1]) for (let n = stagedN(a); n > 0; n--) S.queue.push({ a, at: t + .6 * k++ }); say("One minute left: all the nectar comes in and the flowers open"); }
    if (t0 < END - 20 && t >= END - 20) say("20 seconds left. Get back to your loading zone");
    if (t0 < END && t >= END) endMatch();
  }
  const live = t < AUTO || (S.mode === "match" && t >= AUTO + GAP && t < END);
  for (const b of S.bots) {
    b.cool -= dt; b.noIn -= dt; b.kick = Math.max(0, b.kick - dt * 3);
    if (!live) idle(b, dt); else if (b.mode === "script") script(b, dt); else if (b.mode === "ai") ai(b, dt, false); else if (b.mode === "player") player(b, dt); else idle(b, dt);
  }
  collideBots();
  for (const h of S.hives) hiveStep(h, dt);
  ballsStep(dt, live);
  while (S.queue.length && t >= S.queue[0].at) enter(S.queue.shift().a);
}

function idle(b, dt) { drive(b, 0, 0, 0, dt); }
function drive(b, vx, vy, w, dt) {
  const dx = vx - b.vx, dy = vy - b.vy, d = Math.hypot(dx, dy), k = d > ACC * dt ? ACC * dt / d : 1;
  b.vx += dx * k; b.vy += dy * k; b.w += clamp(w - b.w, -WACC * dt, WACC * dt);
  b.x += b.vx * dt; b.y += b.vy * dt; b.h = angw(b.h + b.w * dt);
}

// Following its routine. Paths are kinematic (like a well-tuned follower), so autonomous plays the same every time.
function script(b, dt) {
  const a = SCRIPTS[b.i][b.act]; if (!a) return idle(b, dt);
  const next = () => { b.act++; b.u = 0; b.seg = null; };
  b.u += dt;
  if (a.p || a.go || "park" in a) {
    const g = b.seg ??= seg(b, a), k = Math.min(1, b.u / g.dur), [x, y] = bez(g.P, ease(k)), oh = b.h;
    b.vx = (x - b.x) / dt; b.vy = (y - b.y) / dt; b.x = x; b.y = y;
    b.h = angw(g.h0 + angw(g.h1 - g.h0) * ease(k / .8)); b.w = angw(b.h - oh) / dt;
    if (k >= 1) next();
  } else if (a.shoot) {
    b.vx = b.vy = 0;
    if (!b.held.length) { b.w = 0; if (b.u > .15) next(); return; }
    const err = angw(aim(b) - b.h); b.w = clamp(err * 8, -MAXW, MAXW); b.h = angw(b.h + b.w * dt);
    if (Math.abs(err) < .03 && b.cool <= 0 && !S.hives[b.a].tip) { shoot(b, .03); b.cool = .42; b.u = 0; }
  } else if (a.wait) { idle(b, dt); if (b.u >= a.wait) next(); }
  else if (a.hunt) { if (S.t >= a.hunt) next(); else ai(b, dt, true); }
  else next();
}
function seg(b, a) {
  let P;
  if (a.p) { P = a.p.map(p => [...p]); P[0] = [b.x, b.y]; }
  else if (a.go) { const [gx, gy] = a.go, d = Math.hypot(gx - b.x, gy - b.y); P = [[b.x, b.y], [b.x + Math.cos(b.h) * d * .35, b.y + Math.sin(b.h) * d * .35], [gx + (b.x - gx) * .3, gy + (b.y - gy) * .3], [gx, gy]]; }
  else { const [gx, gy] = APARK[b.a]; P = [[b.x, b.y], [(b.x + gx) / 2, b.y], [gx, (b.y + gy) / 2], [gx, gy]]; }
  const len = plen(P), end = P[P.length - 1];
  const h1 = a.h === "face" ? aimFrom(S.hives[b.a], end) : typeof a.h === "number" ? a.h : b.h;
  return { P, dur: .45 + len / (a.slow ? 17 : 30), h0: b.h, h1: a.p || a.go ? h1 : b.a ? Math.PI : 0 };
}
const aimFrom = (h, [x, y]) => { const c = upTop(h); return Math.atan2(c[1] - y, c[0] - x); };
const aim = b => aimFrom(S.hives[b.a], [b.x, b.y]);

// Throws a ball from the launcher so it comes down through point T. dir is the launch direction in the floor plane.
function launch(b, T, dir, apex) {
  const o = b.held.shift(); if (!o) return;
  const P = [b.x - Math.cos(b.h) * 3, b.y - Math.sin(b.h) * 3, 17];
  const d = Math.max(3, (T[0] - P[0]) * Math.cos(dir) + (T[1] - P[1]) * Math.sin(dir));
  const H = Math.max(T[2], P[2]) + apex, vz = Math.sqrt(2 * G * (H - P[2])), vh = d / (vz / G + Math.sqrt(2 * (H - T[2]) / G));
  Object.assign(o, { st: "air", x: P[0], y: P[1], z: P[2], pz: P[2], vx: Math.cos(dir) * vh, vy: Math.sin(dir) * vh, vz });
  b.kick = 1;
}
function shoot(b, wobble = 0) {   // launch at our raised cell along the way the robot faces, with the range worked out
  const r = S.rand, err = (r() - .5) * wobble * 2 + (r() < .06 ? (r() - .5) * .3 : 0);
  launch(b, upTop(S.hives[b.a]), b.h + err, 16); b.cool = .3;
}
function lobFlower(b, f) { launch(b, [f.x, f.y, FL_TOP + 1.2], Math.atan2(f.y - b.y, f.x - b.x), 12); b.cool = .45; }
function drop(b) {
  const c = Math.cos(b.h), s = Math.sin(b.h);
  b.held.splice(0).forEach((o, k) => { const l = (k - 1.5) * 3.2; Object.assign(o, { st: "floor", x: clamp(b.x + c * 11.5 - s * l, o.r, FW - o.r), y: clamp(b.y + s * 11.5 + c * l, o.r, FW - o.r), z: o.r, vx: b.vx * .5, vy: b.vy * .5, vz: 0 }); });
  b.noIn = .9;
}

// ---- the computer drivers: grab the nearest pollen, line up 3 feet from the raised cell, launch, repeat
function ai(b, dt, auto) {
  b.think -= dt; if (b.think <= 0) { b.think = .2; plan(b, auto); }
  let vx = 0, vy = 0, w = 0; const g = b.goal;
  if (g) {
    if (g.ball) { g.x = g.ball.x; g.y = g.ball.y; g.face = Math.atan2(g.y - b.y, g.x - b.x); }
    if (b.job === "shoot" || b.job === "wait") g.face = aim(b);
    const via = detour(b.x, b.y, g.x, g.y), tx = via ? via[0] : g.x, ty = via ? via[1] : g.y;
    const dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy), sp = Math.min(MAXV * (auto ? .85 : .78), d * 3.2);
    if (d > .4) { vx = dx / d * sp; vy = dy / d * sp; }
    const err = angw((g.face ?? b.h) - b.h); w = clamp(err * 6, -MAXW, MAXW);
    if (b.job === "fetch" && Math.abs(err) > .7) { vx *= .3; vy *= .3; }
    const at = Math.hypot(g.x - b.x, g.y - b.y);
    if (b.job === "shoot" && at < 5 && Math.abs(err) < .04 && b.cool <= 0 && b.held.length && !S.hives[b.a].tip) shoot(b, .03);
    if (b.job === "flower") b.noIn = .2;   // delivering: don't pull balls back out of the bottom of the flower
    if (b.job === "flower" && Math.hypot(g.f.x - b.x, g.f.y - b.y) < 24 && b.cool <= 0 && b.held.length) lobFlower(b, g.f);
    if (b.job !== "park") for (const o of S.bots) if (o !== b) { const ox = b.x - o.x, oy = b.y - o.y, od = Math.hypot(ox, oy); if (od < 30 && od > .1) { vx += ox / od * (30 - od) * 1.6; vy += oy / od * (30 - od) * 1.6; } }
  }
  drive(b, vx, vy, w, dt);
}
function job(b, name, goal) {
  if (b.job !== name || (goal.ball && goal.ball !== b.goal?.ball)) { b.best = 1e9; b.since = S.t; }
  b.job = name; b.goal = goal;
}
function plan(b, auto) {
  const left = END - S.t, florist = !auto && left <= 60 && b.i % 2 === 1;
  if ((!auto && left <= 9)) { b.claim = null; const [x, y] = PARK[b.a][b.i % 2]; return job(b, "park", { x, y, face: b.a ? Math.PI : 0 }); }
  // stuck? (pinned by another robot, or the ball is somewhere we can't get to) then try something else
  if (b.goal) { const d = Math.hypot(b.goal.x - b.x, b.goal.y - b.y); if (d < b.best - 2) { b.best = d; b.since = S.t; } else if (S.t - b.since > 2.5) { if (b.claim) b.ban.set(b.claim, S.t + 6); b.claim = null; b.spot = null; b.best = 1e9; b.since = S.t; } }
  const taken = S.bots.filter(o => o !== b).map(o => o.claim), opp = b.a ? "r" : "b";
  let pick = null;
  if (b.held.length < HOLD) {
    let best = Infinity;
    for (const o of S.balls) {
      if (o.st !== "floor" || o.k === opp || taken.includes(o) || (b.ban.get(o) ?? 0) > S.t) continue;
      if (inRect(o.x, o.y, FRAME, 4) || inRect(o.x, o.y, GARDEN[b.a], 3) || ((o.x < 5 || o.x > FW - 5) && (o.y < 5 || o.y > FW - 5))) continue;
      const far = b.a ? o.x < 72 : o.x > 72; if (auto && far) continue;
      let c = Math.hypot(o.x - b.x, o.y - b.y) + (far ? 30 : 0) + (o.k !== "p" ? (florist ? -60 : 15) : 0);
      if (c < best) { best = c; pick = o; }
    }
  }
  const nectar = b.held.some(o => o.k !== "p");
  if (b.held.length && (b.held.length >= HOLD || !pick || (florist && nectar))) {
    b.claim = null;
    if (florist) {
      const f = S.flowers.filter(f => stackTop(f) < FL_TOP - 2 && !S.bots.some(o => o !== b && o.goal?.f === f)).sort((p, q) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y))[0];
      const low = f && stackTop(f) < 5.4 && b.held.every(o => o.k !== "p");   // nectar alone would sit below the scoring rings: fill with pollen first
      const pollen = low && b.held.length < HOLD && S.balls.filter(o => o.st === "floor" && o.k === "p" && !taken.includes(o) && !inRect(o.x, o.y, FRAME, 4)).sort((p, q) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y))[0];
      if (pollen) { b.claim = pollen; return job(b, "fetch", { x: pollen.x, y: pollen.y, ball: pollen }); }
      if (f) { b.held.sort((p, q) => (p.k !== "p") - (q.k !== "p")); return job(b, "flower", { x: f.x, y: f.y < 72 ? 17 : FW - 17, face: Math.atan2(f.y < 72 ? -1 : 1, 0), f }); }
    }
    if (!b.spot || b.spot.up !== S.hives[b.a].up) b.spot = spot(b);
    return job(b, "shoot", { x: b.spot.x, y: b.spot.y });
  }
  if (pick) { b.claim = pick; return job(b, "fetch", { x: pick.x, y: pick.y, ball: pick }); }
  b.claim = null; if (!b.spot || b.spot.up !== S.hives[b.a].up) b.spot = spot(b);
  job(b, "wait", { x: b.spot.x, y: b.spot.y });
}
function spot(b) {   // somewhere about 3 feet from the raised cell, clear of the frame and of the other robots' spots
  const h = S.hives[b.a], c = upTop(h); let best = null, bc = Infinity;
  for (let k = 0; k < 32; k++) for (const R of [33, 40]) {
    const th = k / 32 * Math.PI * 2, x = c[0] + R * Math.cos(th), y = c[1] + R * Math.sin(th);
    if (x < 14 || x > FW - 14 || y < 14 || y > FW - 14 || inRect(x, y, FRAME, 13)) continue;
    if (S.bots.some(o => o !== b && o.spot && Math.hypot(o.spot.x - x, o.spot.y - y) < 24)) continue;
    const c2 = Math.hypot(x - b.x, y - b.y) + ((b.a ? x < 72 : x > 72) ? 40 : 0);
    if (c2 < bc) { bc = c2; best = { x, y, up: h.up }; }
  }
  return best ?? { x: b.x, y: b.y, up: h.up };
}
function detour(x, y, tx, ty) {   // drive around the hive frame instead of into it
  let hit = false; for (let k = 1; k <= 12; k++) { const u = k / 12; if (inRect(x + (tx - x) * u, y + (ty - y) * u, FRAME, 10.5)) { hit = true; break; } }
  if (!hit) return null;
  const m = 15, C = [[FRAME.x0 - m, FRAME.y0 - m], [FRAME.x1 + m, FRAME.y0 - m], [FRAME.x0 - m, FRAME.y1 + m], [FRAME.x1 + m, FRAME.y1 + m]];
  return C.sort((p, q) => Math.hypot(p[0] - x, p[1] - y) + Math.hypot(p[0] - tx, p[1] - ty) - Math.hypot(q[0] - x, q[1] - y) - Math.hypot(q[0] - tx, q[1] - ty))[0];
}

// ---- you
let view = "bird";
function player(b, dt) {
  const k = S.keys, st = S.stick;
  let ix = (k.d || k.arrowright ? 1 : 0) - (k.a || k.arrowleft ? 1 : 0), iy = (k.w || k.arrowup ? 1 : 0) - (k.s || k.arrowdown ? 1 : 0);
  if (st?.on) { ix = st.x; iy = st.y; }
  const m = Math.hypot(ix, iy); if (m > 1) { ix /= m; iy /= m; }
  let fx = ix, fy = iy;
  if (view === "driver") [fx, fy] = b.a ? [-iy, ix] : [iy, -ix];
  else if (view === "chase") { const c = Math.cos(b.h), s = Math.sin(b.h); fx = c * iy + s * ix; fy = s * iy - c * ix; }
  const spin = (k.q ? 1 : 0) - (k.e ? 1 : 0); let w = spin * MAXW * .8;
  if ((k[" "] || st?.fire) && b.held.length) {   // hold to launch: the robot turns to the cell by itself (our Limelight does this)
    const err = angw(aim(b) - b.h); w = clamp(err * 7, -MAXW, MAXW);
    if (Math.abs(err) < .05 && b.cool <= 0) shoot(b, .01);
  } else if (st?.on && m > .25 && !spin) w = clamp(angw(Math.atan2(fy, fx) - b.h) * 5, -MAXW, MAXW);
  drive(b, fx * MAXV, fy * MAXV, w, dt);
  for (const a of S.once.splice(0)) {
    if (a === "drop") { if (b.held.length) { drop(b); say(inRect(b.x + Math.cos(b.h) * 11, b.y + Math.sin(b.h) * 11, GARDEN[b.a], 4) ? "Dropped in your garden: 1 point each" : "Dropped. Your garden is the strip in the corner"); } }
    if (a === "flower") {
      if (!b.held.length) say("Nothing to put in a flower yet");
      else if (END - S.t > 60) say("Flowers open with one minute left");
      else { const f = S.flowers.map(f => [Math.hypot(f.x - b.x, f.y - b.y), f]).sort((p, q) => p[0] - q[0])[0]; if (f[0] > 34) say("Get closer to a flower"); else if (b.cool <= 0) lobFlower(b, f[1]); }
    }
  }
}

// ---- contact: walls, the frame, flowers and each other
function collideBots() {
  const B = S.bots;
  for (const b of B) {
    const e = HALF * (Math.abs(Math.cos(b.h)) + Math.abs(Math.sin(b.h)));
    if (b.mode !== "script" || b.act >= SCRIPTS[b.i].length || SCRIPTS[b.i][b.act].hunt) {
      push(b, FRAME, 11);
      for (const f of S.flowers) { const dx = b.x - f.x, dy = b.y - f.y, d = Math.hypot(dx, dy); if (d < 13) { b.x = f.x + dx / d * 13; b.y = f.y + dy / d * 13; } }
    }
    b.x = clamp(b.x, e, FW - e); b.y = clamp(b.y, e, FW - e);
  }
  for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
    const p = B[i], q = B[j], dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || .01, o = 20 - d; if (o <= 0) continue;
    const fixedP = p.mode === "script" && !(SCRIPTS[p.i][p.act]?.hunt), fixedQ = q.mode === "script" && !(SCRIPTS[q.i][q.act]?.hunt);
    const kp = fixedP ? 0 : fixedQ ? 1 : .5, kq = fixedQ ? 0 : fixedP ? 1 : .5;
    p.x -= dx / d * o * kp; p.y -= dy / d * o * kp; q.x += dx / d * o * kq; q.y += dy / d * o * kq;
  }
}
function push(b, R, r) {   // circle out of a rectangle
  const cx = clamp(b.x, R.x0, R.x1), cy = clamp(b.y, R.y0, R.y1), dx = b.x - cx, dy = b.y - cy, d = Math.hypot(dx, dy);
  if (d >= r) return;
  if (d > .001) { b.x = cx + dx / d * r; b.y = cy + dy / d * r; return; }
  const m = [[b.x - R.x0, -1, 0], [R.x1 - b.x, 1, 0], [b.y - R.y0, 0, -1], [R.y1 - b.y, 0, 1]].sort((p, q) => p[0] - q[0])[0];
  b.x += m[1] * (m[0] + r); b.y += m[2] * (m[0] + r);
}

// ---- hives
const stagedN = a => S.balls.filter(o => o.st === "staged" && o.k === (a ? "b" : "r")).length;
const weight = c => c.reduce((s, o) => s + (o.k === "p" ? 1 : 1.6), 0);
function hiveStep(h, dt) {
  if (h.tip) {
    const p = h.tip; p.t = Math.min(1, p.t + dt / .8); h.ang = p.from + (p.to - p.from) * backOut(p.t);
    if (!p.spilled && p.t > .35) { p.spilled = true; spill(h, p.old); }
    if (p.t >= 1) { h.tip = null; h.ang = p.to; }
    return;
  }
  if (weight(h.cells[ci(h.up)]) >= NEED) {
    const old = h.up; h.up = -old; h.tip = { t: 0, from: h.ang, to: h.up * TH, old };
    S.pts[h.a].tips += 20; S.tipped[h.a]++;
    say(`${SIDE[h.a]} tipped their hive! +20`, h.a ? "blue" : "red");
    if (stagedN(h.a) - S.queue.filter(q => q.a === h.a).length > 0) S.queue.push({ a: h.a, at: S.t + 1.2 });
  }
}
function spill(h, s) {
  const r = S.rand;
  h.cells[ci(s)].splice(0).forEach((o, k) => {
    const [x, y, z] = cellPt(h, s, h.ang, ...slot(k, o.r));
    Object.assign(o, { st: "air", x, y, z, pz: z, vx: (r() - .5) * 40, vy: s * (25 + r() * 35), vz: 8 + r() * 22, skip: .35 });
  });
}
const slot = (k, r) => { const j = k % 8, L = Math.floor(k / 8); return [-6.3 + (j % 4) * 4.2, -2.1 + Math.floor(j / 4) * 4.2, -CH + r + .3 + L * 3.6]; };
function enter(a) {   // the human player rolls one nectar into the loading zone
  const o = S.balls.find(o => o.st === "staged" && o.k === (a ? "b" : "r")); if (!o) return;
  const r = S.rand, Z = LOAD[a];
  Object.assign(o, { st: "air", x: Z.x0 + 3 + r() * 5, y: Z.y0 + 4 + r() * 15, z: 14, pz: 14, vx: a ? -18 : 18, vy: (r() - .5) * 10, vz: 10 });
}

// ---- flowers: a column that fills from the floor; only the part between the middle and top rings scores
const stackTop = f => f.stack.length ? f.stack[f.stack.length - 1].tz + f.stack[f.stack.length - 1].r : 0;
function settle(f, snap) { let z = .4; for (const o of f.stack) { o.x = f.x; o.y = f.y; o.tz = z + o.r; z = o.tz + o.r; if (snap) o.z = o.tz; } }

// ---- balls
function ballsStep(dt, live) {
  for (const o of S.balls) {
    if (o.st === "air") {
      o.pz = o.z; o.vz -= G * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
      walls(o, .5);
      if (o.vz < 0 && (catchCell(o) || catchFlower(o))) continue;
      if (o.skip > 0) o.skip -= dt; else hitCells(o);
      hitFlowers(o);
      if (o.z <= o.r) { o.z = o.r; o.vx *= .8; o.vy *= .8; if (Math.abs(o.vz) < 45) { o.vz = 0; o.st = "floor"; } else o.vz = -o.vz * .42; }
    } else if (o.st === "floor") {
      const f = Math.exp(-1.4 * dt); o.vx *= f; o.vy *= f;
      if (inRect(o.x, o.y, FRAME)) {   // the frame's base kicks loose balls back out where robots can reach them
        const m = [[o.x - FRAME.x0, -1, 0], [FRAME.x1 - o.x, 1, 0], [o.y - FRAME.y0, 0, -1], [FRAME.y1 - o.y, 0, 1]].sort((p, q) => p[0] - q[0])[0];
        o.vx += m[1] * 70 * dt; o.vy += m[2] * 70 * dt;
      }
      o.x += o.vx * dt; o.y += o.vy * dt; walls(o, .45);
      for (const fl of S.flowers) { const dx = o.x - fl.x, dy = o.y - fl.y, d = Math.hypot(dx, dy), m = 3 + o.r; if (d < m && d > .01) { o.x = fl.x + dx / d * m; o.y = fl.y + dy / d * m; } }
      if (o.vx * o.vx + o.vy * o.vy < .04) o.vx = o.vy = 0;
    } else if (o.st === "flower") o.z = Math.max(o.tz, o.z - 80 * dt);
  }
  const fl = S.balls.filter(o => o.st === "floor");
  for (let i = 0; i < fl.length; i++) for (let j = i + 1; j < fl.length; j++) {
    const p = fl[i], q = fl[j], dx = q.x - p.x, dy = q.y - p.y, m = p.r + q.r, d2 = dx * dx + dy * dy;
    if (d2 >= m * m || d2 < 1e-6) continue;
    const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, o = (m - d) / 2;
    p.x -= nx * o; p.y -= ny * o; q.x += nx * o; q.y += ny * o;
    const rv = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny; if (rv < 0) { const k = -rv * .9 / 2; p.vx -= nx * k; p.vy -= ny * k; q.vx += nx * k; q.vy += ny * k; }
  }
  // robots: the front takes balls in (up to HOLD), the rest of the robot shoves them
  for (const b of S.bots) {
    const c = Math.cos(b.h), s = Math.sin(b.h), canIn = live && b.held.length < HOLD && b.noIn <= 0;
    for (const o of fl) {
      if (o.st !== "floor") continue;
      const dx = o.x - b.x, dy = o.y - b.y, f = dx * c + dy * s, l = -dx * s + dy * c, lim = HALF + o.r;
      if (Math.abs(f) >= lim || Math.abs(l) >= lim) continue;
      if (canIn && f > 3 && Math.abs(l) < 7.5 && b.held.length < HOLD) { o.st = "held"; b.held.push(o); if (b.claim === o) b.claim = null; continue; }
      let nf = f, nl = l; if (lim - Math.abs(f) < lim - Math.abs(l)) nf = Math.sign(f || 1) * lim; else nl = Math.sign(l || 1) * lim;
      o.x = b.x + nf * c - nl * s; o.y = b.y + nf * s + nl * c;
      const px = o.x - b.x, py = o.y - b.y, pd = Math.hypot(px, py) || 1; o.vx = b.vx + px / pd * 12; o.vy = b.vy + py / pd * 12;
    }
    if (canIn) for (const f of S.flowers) {   // the retrieval opening: take the bottom ball out of a flower
      const o = f.stack[0]; if (!o || b.held.length >= HOLD) continue;
      const dx = o.x - b.x, dy = o.y - b.y, ff = dx * c + dy * s, l = -dx * s + dy * c;
      if (ff > 3 && ff < HALF + 3.5 && Math.abs(l) < 6) { f.stack.shift(); o.st = "held"; b.held.push(o); settle(f); }
    }
  }
}
function walls(o, e) {
  if (o.x < o.r) { o.x = o.r; o.vx = Math.abs(o.vx) * e; } else if (o.x > FW - o.r) { o.x = FW - o.r; o.vx = -Math.abs(o.vx) * e; }
  if (o.y < o.r) { o.y = o.r; o.vy = Math.abs(o.vy) * e; } else if (o.y > FW - o.r) { o.y = FW - o.r; o.vy = -Math.abs(o.vy) * e; }
}
function catchCell(o) {
  for (const h of S.hives) {
    if (h.tip) continue;
    const [cx, cy, cz] = upTop(h);
    if (o.pz > cz && o.z <= cz && Math.abs(o.x - cx) < CW - .4 && Math.abs(o.y - cy) < CD - .2) { o.st = "cell"; o.hv = h.a; o.side = h.up; h.cells[ci(h.up)].push(o); return true; }
  }
  return false;
}
function catchFlower(o) {
  for (const f of S.flowers) {
    if (!(o.pz > FL_TOP + 1 && o.z <= FL_TOP + 1 && Math.hypot(o.x - f.x, o.y - f.y) < 2.7)) continue;
    if (stackTop(f) + o.r * 2 > FL_TOP + 2) { o.vz = 30; o.vx = (S.rand() - .5) * 40; o.vy = f.y < 72 ? 25 : -25; return false; }   // full: it bounces off
    o.st = "flower"; f.stack.push(o); settle(f); return true;
  }
  return false;
}
function hitCells(o) {
  for (const h of S.hives) for (const s of [1, -1]) {
    const [cx, cy, cz] = cellPt(h, s, h.ang), dx = o.x - cx, dy = o.y - cy, dz = o.z - cz;
    const px = CW + o.r - Math.abs(dx), py = CD + 1 + o.r - Math.abs(dy), pz = CH + 1 + o.r - Math.abs(dz);
    if (px <= 0 || py <= 0 || pz <= 0) continue;
    if (!h.tip && s === h.up && dz > 0 && Math.abs(dx) < CW && Math.abs(dy) < CD) continue;   // dropping into the opening
    const m = Math.min(px, py, pz);
    if (m === px) { o.x += Math.sign(dx) * px; o.vx = Math.sign(dx) * Math.abs(o.vx) * .4; }
    else if (m === py) { o.y += Math.sign(dy) * py; o.vy = Math.sign(dy) * Math.abs(o.vy) * .4; }
    else { o.z += Math.sign(dz) * pz; o.vz = Math.sign(dz) * Math.abs(o.vz) * .35; }
  }
}
function hitFlowers(o) {
  for (const f of S.flowers) {
    const dx = o.x - f.x, dy = o.y - f.y, d = Math.hypot(dx, dy), m = 3 + o.r;
    if (d < m && o.z < FL_TOP + .5 && d > .01) { o.x = f.x + dx / d * m; o.y = f.y + dy / d * m; const vn = o.vx * dx / d + o.vy * dy / d; if (vn < 0) { o.vx -= 1.5 * vn * dx / d; o.vy -= 1.5 * vn * dy / d; } }
  }
}

// ---- scoring
const touchingWall = b => { const e = HALF * (Math.abs(Math.cos(b.h)) + Math.abs(Math.sin(b.h))) + .6; return b.x < e || b.x > FW - e || b.y < e || b.y > FW - e; };
const parked = b => { const Z = LOAD[b.a]; return b.x - HALF < Z.x1 && b.x + HALF > Z.x0 && b.y - HALF < Z.y1 && b.y + HALF > Z.y0; };
function endAuto() {
  for (const b of S.bots) { if (!touchingWall(b)) S.pts[b.a].leave += 3; if (parked(b)) S.pts[b.a].apark += 5; }
  for (const b of S.bots) { b.vx = b.vy = b.w = 0; }
  say(S.mode === "match" ? "Autonomous over. Drivers, pick up your controllers" : "That's the autonomous period", "go");
  if (S.mode === "watch") { S.done = true; onEnd(); }
}
function endMatch() { for (const b of S.bots) if (parked(b)) S.pts[b.a].park += 5; S.done = true; onEnd(); }
function tally() {
  const out = [0, 1].map(a => ({ ...S.pts[a], cell: 0, flower: 0, bottom: 0, garden: 0 }));
  const late = S.mode === "match" && S.t >= AUTO;   // these only count at the end of the match
  if (late) {
    for (const h of S.hives) if (!h.tip) out[h.a].cell += 2 * h.cells[ci(h.up)].length;
    for (const f of S.flowers) {
      const sc = f.stack.filter(o => o.tz + o.r > FL_MID && o.tz - o.r < FL_TOP), ns = sc.filter(o => o.k !== "p");
      if (!ns.length) continue;
      out[ns[ns.length - 1].k === "r" ? 0 : 1].flower += 2 * sc.length;
      out[ns[0].k === "r" ? 0 : 1].bottom += 5;
    }
    for (const o of S.balls) if (o.st === "floor") for (const a of [0, 1]) if (inRect(o.x, o.y, GARDEN[a], o.r)) out[a].garden += 1;
  }
  for (const t of out) t.total = t.leave + t.apark + t.tips + t.park + t.cell + t.flower + t.bottom + t.garden;
  return out;
}

// ================================================================ 3D + page ================
async function boot() {
  const had = window.__THREE__; delete window.__THREE__;   // model-viewer carries its own copy; keep three from warning about two
  const T = await import("./vendor/three.module.min.js"); if (had) window.__THREE__ = had;
  box.innerHTML = `
    <canvas></canvas>
    <div class="ph-hud" aria-live="off"><div class="red"><span>Red</span><b>0</b></div><div class="mid"><span>Autonomous</span><b>0:30</b></div><div class="blue"><span>Blue</span><b>0</b></div></div>
    <div class="ph-toast" role="status" aria-live="polite"></div>
    <div class="ph-pose"></div><div class="ph-xy" hidden></div>
    <div class="ph-pad" hidden><div class="ph-stick"><i></i></div><div class="ph-acts"><button type="button" class="go" data-a="fire">Launch</button><button type="button" data-a="flower">Flower</button><button type="button" data-a="drop">Drop</button></div></div>
    <div class="ph-over"></div>`;
  const bar = document.createElement("div"); bar.className = "ph-bar";
  bar.innerHTML = `
    <div class="ph-seg" role="group" aria-label="Camera"><button type="button" data-v="bird">Bird’s eye</button><button type="button" data-v="driver">Driver</button><button type="button" data-v="chase">Third person</button></div>
    <div class="ph-seg ph-who" role="group" aria-label="Robot to follow">${TAGS.map((t, i) => `<button type="button" data-b="${i}" style="--c:${HUE[i]}"><i></i>${t}</button>`).join("")}</div>
    <div class="ph-seg" role="group" aria-label="Show"><button type="button" data-o="paths">Paths</button></div>
    <div class="ph-time"><button type="button" class="ph-play" aria-label="Play"></button><input type="range" min="0" max="${AUTO}" step="0.01" value="0" aria-label="Time in the autonomous"><output>0:00.0 / 0:30</output></div>
    <div class="ph-seg ph-speed" role="group" aria-label="Speed"><button type="button" data-s=".5">½×</button><button type="button" data-s="1">1×</button><button type="button" data-s="2">2×</button></div>
    <button type="button" class="ph-btn" data-go>Drive a robot</button>`;
  box.after(bar);
  const cv = $("canvas", box), over = $(".ph-over", box), toast = $(".ph-toast", box), pose = $(".ph-pose", box), xy = $(".ph-xy", box), pad = $(".ph-pad", box);
  const hud = { red: $(".ph-hud .red b", box), blue: $(".ph-hud .blue b", box), lab: $(".ph-hud .mid span", box), clock: $(".ph-hud .mid b", box) };
  const range = $("input", bar), out = $("output", bar), playB = $(".ph-play", bar), goB = $("[data-go]", bar);

  const renderer = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.NeutralToneMapping; renderer.outputColorSpace = T.SRGBColorSpace;
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const scene = new T.Scene(); scene.background = new T.Color("#0c0f33");
  const V = (x, y, z = 0) => new T.Vector3(x - 72, z, 72 - y);
  const M = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: .62, metalness: .08, ...o });
  const mesh = (geo, mat, at, { cast = true, recv = false } = {}) => { const m = new T.Mesh(geo, mat); if (at) m.position.copy(at); m.castShadow = cast; m.receiveShadow = recv; return m; };
  const canvasTex = (w, h, draw) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = aniso; return t; };
  const UP = new T.Vector3(0, 1, 0);
  function beam(a, b, r, mat) { const d = b.clone().sub(a), m = mesh(new T.BoxGeometry(r * 2, d.length(), r * 2), mat); m.position.copy(a).add(b).multiplyScalar(.5); m.quaternion.setFromUnitVectors(UP, d.normalize()); return m; }

  // light
  scene.add(new T.HemisphereLight("#e8edff", "#1b1e44", 1.35));
  const sun = new T.DirectionalLight("#ffffff", 2.2); sun.position.set(-45, 230, 70); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.intensity = .6;
  Object.assign(sun.shadow.camera, { left: -105, right: 105, top: 105, bottom: -105, near: 20, far: 450 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .5; scene.add(sun);

  // floor: foam tiles, tape, gardens
  const s = 2048 / FW;
  const floorTex = canvasTex(2048, 2048, (g) => {
    const X = x => x * s, Y = y => (FW - y) * s, rect = (x0, y0, x1, y1, c) => { g.fillStyle = c; g.fillRect(X(x0), Y(y1), (x1 - x0) * s, (y1 - y0) * s); };
    rect(0, 0, FW, FW, "#22252c");
    const r = rng(9);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) rect(i * 24 + .18, j * 24 + .18, i * 24 + 23.82, j * 24 + 23.82, `hsl(225 7% ${24 + ((i + j) % 2) * 2.2 + r() * 1.2}%)`);
    g.globalAlpha = .05; for (let k = 0; k < 9000; k++) { g.fillStyle = r() < .5 ? "#000" : "#fff"; g.fillRect(r() * 2048, r() * 2048, 2, 2); } g.globalAlpha = 1;
    const tape = ["#d8333b", "#2b63e6"];
    for (const a of [0, 1]) {
      const Z = LOAD[a], c = tape[a];
      if (a === 0) { rect(Z.x1 - 1, Z.y0, Z.x1, Z.y1, c); rect(Z.x0, Z.y0, Z.x1, Z.y0 + 1, c); } else { rect(Z.x0, Z.y0, Z.x0 + 1, Z.y1, c); rect(Z.x0, Z.y1 - 1, Z.x1, Z.y1, c); }
      const Gd = GARDEN[a]; rect(Gd.x0, Gd.y0, Gd.x1, Gd.y1, c);
    }
  });
  const floor = mesh(new T.PlaneGeometry(FW, FW), M("#ffffff", { map: floorTex, roughness: .92 }), null, { cast: false, recv: true }); floor.rotation.x = -Math.PI / 2; scene.add(floor);
  const arena = mesh(new T.PlaneGeometry(900, 900), M("#12153f", { roughness: 1 }), new T.Vector3(0, -.05, 0), { cast: false, recv: true }); arena.rotation.x = -Math.PI / 2; scene.add(arena);
  for (const a of [0, 1]) {   // alliance areas, 97 × 54 in. of tape beside the field
    const x0 = a ? FW + 4 : -58, x1 = x0 + 54, y0 = 72 - 48.5, y1 = 72 + 48.5, m = M(a ? "#2b63e6" : "#d8333b", { roughness: .8 });
    for (const [p, q] of [[[x0, y0], [x1, y0]], [[x0, y1], [x1, y1]], [[x0, y0], [x0, y1]], [[x1, y0], [x1, y1]]]) { const b = beam(V(p[0], p[1], .05), V(q[0], q[1], .05), 1, m); b.scale.set(1, 1, .05); b.castShadow = false; scene.add(b); }
  }

  // perimeter
  const rail = M("#b6bdca", { metalness: .55, roughness: .38 }), pane = new T.MeshStandardMaterial({ color: "#d3e2ff", transparent: true, opacity: .13, roughness: .1, depthWrite: false });
  for (const [x0, y0, x1, y1] of [[-1, -.5, FW + 1, -.5], [-1, FW + .5, FW + 1, FW + .5], [-.5, -1, -.5, FW + 1], [FW + .5, -1, FW + .5, FW + 1]]) {
    for (const [z, h] of [[1, 2], [11.6, .9]]) { const b = beam(V(x0, y0, z), V(x1, y1, z), .5, rail); b.scale.set(1, 1, h * 2); scene.add(b); }
    const p = beam(V(x0, y0, 6.6), V(x1, y1, 6.6), .12, pane); p.scale.set(1, 1, 80); p.castShadow = false; scene.add(p);
  }

  // hive frame: two triangles joined at the top by a crossbar
  const steel = M("#9aa3b6", { metalness: .55, roughness: .4 }), fx = [FRAME.x0, FRAME.x1];
  const panelTex = canvasTex(1024, 340, (g, w, h) => {
    g.fillStyle = "#12144f"; g.fillRect(0, 0, w, h);
    g.strokeStyle = "rgba(255,198,41,.16)"; g.lineWidth = 3;
    for (let y = 0; y < h + 40; y += 46) for (let x = (y / 46 % 2) * 40; x < w + 40; x += 80) { g.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 3 * k + Math.PI / 6; g.lineTo(x + 24 * Math.cos(a), y + 24 * Math.sin(a)); } g.closePath(); g.stroke(); }
    g.fillStyle = "#ffc629"; g.font = "900 150px Unbounded, 'Trebuchet MS', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("BIOBUZZ", w / 2, h * .55);
  });
  panelTex.repeat.set(1 / 49.4, 1 / 16); panelTex.offset.set(.5, 0);
  for (const x of fx) {
    const A = V(x, FRAME.y0, 0), B = V(x, FRAME.y1, 0), C = V(x, 72, PIV + 2);
    scene.add(beam(A, C, .9, steel), beam(B, C, .9, steel), beam(V(x, FRAME.y0, .9), V(x, FRAME.y1, .9), .9, steel));
    const sh = new T.Shape(), top = 24.7 * (1 - 16 / (PIV + 2)); sh.moveTo(-24.7, 0); sh.lineTo(24.7, 0); sh.lineTo(top, 16); sh.lineTo(-top, 16); sh.closePath();
    const pm = mesh(new T.ShapeGeometry(sh), M("#ffffff", { map: panelTex, roughness: .7 }), V(x + (x < 72 ? -1.1 : 1.1), 72, 0));
    pm.rotation.y = x < 72 ? -Math.PI / 2 : Math.PI / 2; scene.add(pm);
  }
  scene.add(beam(V(fx[0], 72, PIV + 2), V(fx[1], 72, PIV + 2), 1.1, steel));

  // hives
  const tagTex = canvasTex(64, 64, (g) => { g.fillStyle = "#fff"; g.fillRect(0, 0, 64, 64); const r = rng(3); for (let k = 0; k < 4; k++) { const ox = (k % 2) * 32, oy = (k >> 1) * 32; g.fillStyle = "#000"; g.fillRect(ox + 3, oy + 3, 26, 26); g.fillStyle = "#fff"; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if (r() < .5) g.fillRect(ox + 7 + i * 4.5, oy + 7 + j * 4.5, 4.5, 4.5); } });
  const hives3 = [0, 1].map(a => {
    const col = a ? "#2d62ea" : "#e0383e", wall = M(col, { emissive: col, emissiveIntensity: .12, roughness: .5 }), dark = M(a ? "#1d3fa0" : "#9b2228", { roughness: .6 });
    const piv = new T.Group(); piv.position.copy(V(HX[a], 72, PIV)); scene.add(piv);
    const hub = mesh(new T.CylinderGeometry(2.2, 2.2, 6, 20), steel); hub.rotation.z = Math.PI / 2; piv.add(hub);
    piv.add(mesh(new T.BoxGeometry(2.4, 2.4, ARM * 2 - 6), dark));
    for (const sd of [1, -1]) {
      const c = new T.Group(); c.position.set(0, 0, -sd * ARM); c.rotation.x = -sd * TH; piv.add(c);
      c.add(mesh(new T.BoxGeometry(CW * 2, .5, CD * 2), dark, new T.Vector3(0, -CH, 0)));
      for (const z of [-CD, CD]) c.add(mesh(new T.BoxGeometry(CW * 2, CH * 2, .45), wall, new T.Vector3(0, 0, z)));
      for (const x of [-CW, CW]) c.add(mesh(new T.BoxGeometry(.45, CH * 2, CD * 2), wall, new T.Vector3(x, 0, 0)));
      const rim = M("#ffc629", { emissive: "#ffc629", emissiveIntensity: .25 });
      for (const z of [-CD, CD]) c.add(mesh(new T.BoxGeometry(CW * 2 + .5, .5, .6), rim, new T.Vector3(0, CH, z)));
      for (const x of [-CW, CW]) c.add(mesh(new T.BoxGeometry(.6, .5, CD * 2), rim, new T.Vector3(x, CH, 0)));
      const tag = mesh(new T.PlaneGeometry(9, 9), M("#fff", { map: tagTex }), new T.Vector3(0, -CH - .3, 0), { cast: false }); tag.rotation.x = Math.PI / 2; c.add(tag);
      // arm from the hub to the cell
    }
    return piv;
  });

  // flowers
  const white = M("#f1f3f8", { roughness: .45 }), honey = M("#ffc629", { roughness: .5, emissive: "#ffc629", emissiveIntensity: .12 }), pipe = M("#c9d3e3", { roughness: .3, metalness: .2 });
  for (const [x, y] of FL) {
    const g = new T.Group(); g.position.copy(V(x, y)); scene.add(g); const wz = y < 72 ? 1 : -1;   // three's z toward the wall
    const ring = (R, t, h, m) => { const r = mesh(new T.TorusGeometry(R, t, 10, 32), m, new T.Vector3(0, h, 0)); r.rotation.x = Math.PI / 2; g.add(r); };
    ring(2.2, .35, .35, white); ring(2.35, .3, FL_MID, white); ring(2.5, .45, FL_TOP, honey);
    for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2; g.add(beam(new T.Vector3(Math.cos(a) * 2.4, FL_MID, Math.sin(a) * 2.4), new T.Vector3(Math.cos(a) * 2.4, FL_TOP, Math.sin(a) * 2.4), .28, pipe)); }
    g.add(mesh(new T.BoxGeometry(1, FL_MID, 1), white, new T.Vector3(0, FL_MID / 2, wz * 3)));
    g.add(mesh(new T.BoxGeometry(5.5, 1.25, .3), white, new T.Vector3(0, FL_TOP + .9, wz * 2.8)));
    for (let k = 0; k < 6; k++) {   // petals, so you can spot a flower from above
      const a = k / 6 * Math.PI * 2, p = mesh(new T.SphereGeometry(1, 12, 8), honey, new T.Vector3(Math.cos(a) * 4, FL_TOP + .2, Math.sin(a) * 4)); p.scale.set(1.7, .25, 1); p.rotation.y = -a; g.add(p);
    }
  }

  // people: two drivers per alliance and a human player by each loading zone
  const skin = M("#d9b08c", { roughness: .8 }), people = [];
  for (const [i, [x, y]] of [...DRIVER.entries(), [9, [-16, 134]], [9, [160, 10]]]) {
    const g = new T.Group(); g.position.copy(V(x, y)); const a = i < 2 || (i === 9 && x < 0) ? 0 : 1;
    g.add(mesh(new T.CapsuleGeometry(6.5, 26, 4, 12), M(a ? "#2b55c9" : "#c4313a", { roughness: .85 }), new T.Vector3(0, 19, 0)));
    g.add(mesh(new T.SphereGeometry(4.4, 16, 12), skin, new T.Vector3(0, 41, 0)));
    scene.add(g); people.push(g);
  }

  // balls
  const ballGeo = new T.SphereGeometry(1, 18, 12), ballMat = { p: M("#ffc629", { roughness: .55 }), r: M("#e0383e", { roughness: .5 }), b: M("#2d62ea", { roughness: .5 }) };
  reset("watch"); const ballMeshes = S.balls.map(o => { const m = mesh(ballGeo, ballMat[o.k]); m.scale.setScalar(o.r); scene.add(m); return m; });

  // robots
  const stripes = (base, line) => canvasTex(128, 32, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); g.strokeStyle = line; g.lineWidth = 5; for (let x = -40; x < w + 40; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + h, h); g.stroke(); } });
  const wheelSide = M("#ffffff", { map: stripes("#1a1c22", "#5d6372"), roughness: .8 }), wheelCap = M("#c6ccd8", { metalness: .5, roughness: .35 });
  const flySide = M("#ffffff", { map: stripes("#20232b", "#ffc629"), roughness: .6 });
  const alu = M("#8e95a3", { metalness: .55, roughness: .4 }), black = M("#15171c", { roughness: .7 }), plateDark = M("#2a2e39", { roughness: .55 });
  const flap = M("#4ade80", { roughness: .7 }), lens = M("#0d0f13", { roughness: .2, metalness: .4 });
  const plateTex = (i, you) => canvasTex(256, 96, (g, w, h) => { g.fillStyle = i < 2 ? "#c62f36" : "#2456d6"; g.fillRect(0, 0, w, h); g.fillStyle = "#fff"; g.font = "800 58px Figtree, system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(you ? "17670" : TAGS[i], w / 2, h / 2 + 3); });
  const labelTex = (i, you) => canvasTex(256, 96, (g, w, h) => { g.fillStyle = HUE[i]; g.beginPath(); g.roundRect(8, 10, w - 16, h - 20, 30); g.fill(); g.fillStyle = "#0c0f33"; g.font = "800 46px Figtree, system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(you ? `${TAGS[i]} · You` : TAGS[i], w / 2, h / 2 + 2); });
  const bots3 = [0, 1, 2, 3].map(i => {
    const g = new T.Group(); scene.add(g);
    const side = M(i < 2 ? "#c62f36" : "#2456d6", { roughness: .5 });
    g.add(mesh(new T.BoxGeometry(16.5, 1.2, 14.6), alu, new T.Vector3(0, 2.9, 0)));
    for (const z of [-7.1, 7.1]) g.add(mesh(new T.BoxGeometry(16, 5.6, .6), side, new T.Vector3(0, 5.6, z)));
    const plates = [-7.45, 7.45].map(z => { const p = mesh(new T.PlaneGeometry(13, 4.9), new T.MeshStandardMaterial({ map: plateTex(i, false), roughness: .5 }), new T.Vector3(0, 5.6, z), { cast: false }); if (z < 0) p.rotation.y = Math.PI; g.add(p); return p; });
    const wheels = [[5.6, 8.1], [-5.6, 8.1], [5.6, -8.1], [-5.6, -8.1]].map(([x, z]) => {
      const w = new T.Group(); w.position.set(x, 2.1, z); g.add(w);
      const c = mesh(new T.CylinderGeometry(2.1, 2.1, 1.7, 22), [wheelSide, wheelCap, wheelCap]); c.rotation.x = Math.PI / 2; w.add(c); return w;
    });
    const roller = new T.Group(); roller.position.set(8.6, 2.6, 0); g.add(roller);
    const rc = mesh(new T.CylinderGeometry(.8, .8, 13, 12), black); rc.rotation.x = Math.PI / 2; roller.add(rc);
    for (let k = 0; k < 4; k++) { const f = mesh(new T.BoxGeometry(.25, 2.7, 12.4), flap); f.rotation.z = k * Math.PI / 4 * 2; roller.add(f); }
    const ramp = mesh(new T.BoxGeometry(11, .4, 10.5), plateDark, new T.Vector3(1.6, 6.4, 0)); ramp.rotation.z = .2; g.add(ramp);
    g.add(mesh(new T.BoxGeometry(6, .7, 8), black, new T.Vector3(1.4, 4, 0)));
    for (const z of [-5.4, 5.4]) g.add(mesh(new T.BoxGeometry(7, 13, .5), plateDark, new T.Vector3(-4.6, 9.4, z)));
    const fly = new T.Group(); fly.position.set(-5.3, 14.2, 0); g.add(fly);
    const fc = mesh(new T.CylinderGeometry(2.5, 2.5, 9.6, 24), [flySide, black, black]); fc.rotation.x = Math.PI / 2; fly.add(fc);
    const hood = mesh(new T.BoxGeometry(6, .4, 10.3), plateDark, new T.Vector3(-2.3, 17.1, 0)); hood.rotation.z = -.45; g.add(hood);
    g.add(mesh(new T.BoxGeometry(2.6, 2, 3.2), black, new T.Vector3(-1.2, 18.4, 0)));
    g.add(mesh(new T.BoxGeometry(.3, 1, 1.3), lens, new T.Vector3(.15, 18.4, 0)));
    const led = mesh(new T.SphereGeometry(.35, 8, 6), new T.MeshBasicMaterial({ color: "#39ff88" }), new T.Vector3(.2, 19.2, -1.1), { cast: false }); g.add(led);
    const label = new T.Sprite(new T.SpriteMaterial({ map: labelTex(i, false), depthTest: false, transparent: true })); label.scale.set(17, 6.4, 1); label.renderOrder = 10; scene.add(label);
    return { g, plates, wheels, roller, fly, label, led, you: false };
  });
  const ring = mesh(new T.RingGeometry(12.5, 14, 48), new T.MeshBasicMaterial({ color: "#ffc629", transparent: true, opacity: .85, depthWrite: false }), null, { cast: false }); ring.rotation.x = -Math.PI / 2; ring.visible = false; scene.add(ring);
  const dotGeo = new T.SphereGeometry(.55, 8, 6), dotMat = new T.MeshBasicMaterial({ color: "#ffe28a", transparent: true, opacity: .9 });
  const dots = Array.from({ length: 18 }, () => { const d = new T.Mesh(dotGeo, dotMat); d.visible = false; scene.add(d); return d; });

  // ---- Pedro-style path drawing: flat ribbons on the floor, handles on the current curve, a robot outline at its end
  const pathLayer = new T.Group(); scene.add(pathLayer);
  const pathMat = HUE.map(c => [new T.MeshBasicMaterial({ color: c, transparent: true, opacity: .34, depthWrite: false }), new T.MeshBasicMaterial({ color: c, transparent: true, opacity: .95, depthWrite: false })]);
  const handleMat = new T.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: .8, depthWrite: false });
  function ribbonGeo(lines, w, y) {
    const pos = [];
    for (const pts of lines) for (let k = 0; k < pts.length - 1; k++) {
      const [x0, y0] = pts[k], [x1, y1] = pts[k + 1], dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy) || 1, nx = -dy / d * w / 2, ny = dx / d * w / 2;
      const ext = w / 2 / d, ax = x0 - dx * ext, ay = y0 - dy * ext, bx = x1 + dx * ext, by = y1 + dy * ext;
      const q = [[ax + nx, ay + ny], [ax - nx, ay - ny], [bx + nx, by + ny], [bx - nx, by - ny]].map(([px, py]) => [px - 72, y, 72 - py]);
      pos.push(...q[0], ...q[1], ...q[2], ...q[1], ...q[3], ...q[2]);
    }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); return g;
  }
  const outline = (x, y, h) => { const c = Math.cos(h), s = Math.sin(h), P = [[HALF, HALF], [-HALF, HALF], [-HALF, -HALF], [HALF, -HALF], [HALF, HALF]].map(([f, l]) => [x + f * c - l * s, y + f * s + l * c]); return [P, [[x, y], [x + c * 13, y + s * 13]]]; };
  const disc = new T.CircleGeometry(1.25, 18); disc.rotateX(-Math.PI / 2);
  const paths3 = [0, 1, 2, 3].map(() => ({ key: "", g: null }));
  function drawPaths() {
    for (const b of S.bots) {
      const P = paths3[b.i]; let key;
      const sc = SCRIPTS[b.i], cur = sc[b.act], scripted = b.mode === "script" && cur && !cur.hunt;
      if (!ui.paths) key = "off"; else if (scripted) key = `s${b.act}:${cur.p || "park" in cur ? "m" : ""}${S.t < .01 ? 0 : 1}`; else key = b.goal ? `a${Math.round(S.t * 4)}` : "none";
      if (key === P.key) continue; P.key = key;
      if (P.g) { pathLayer.remove(P.g); P.g.traverse(o => o.geometry?.dispose()); P.g = null; }
      if (!ui.paths || (b.mode === "player")) continue;
      const g = new T.Group(); const curves = [];
      if (scripted) {
        const all = [];
        for (let k = 0; k < sc.length; k++) {   // replay the routine's geometry from the start pose (blue is mirrored)
          const a = sc[k]; if (!a.p) continue;
          const pts = a.p.map(p => [...p]); all.push(sample(pts, 36)); curves.push([k, pts]);
        }
        g.add(new T.Mesh(ribbonGeo(all, 1.1, .18), pathMat[b.i][0]));
        const now = b.seg?.P ?? (cur.p ? cur.p : null);
        if (now) {
          g.add(new T.Mesh(ribbonGeo([sample(now, 40)], 1.6, .26), pathMat[b.i][1]));
          if (now.length === 4) { g.add(new T.Mesh(ribbonGeo([[now[0], now[1]], [now[3], now[2]]], .35, .3), handleMat)); for (const p of [now[1], now[2]]) { const d = new T.Mesh(disc, handleMat); d.position.set(p[0] - 72, .32, 72 - p[1]); g.add(d); } }
          const end = now[now.length - 1], eh = b.seg ? b.seg.h1 : typeof cur.h === "number" ? cur.h : aimFrom(S.hives[b.a], end);
          g.add(new T.Mesh(ribbonGeo(outline(end[0], end[1], eh), .5, .3), pathMat[b.i][1]));
        }
        for (const [, pts] of curves) { const e = pts[pts.length - 1], d = new T.Mesh(disc, pathMat[b.i][1]); d.position.set(e[0] - 72, .3, 72 - e[1]); g.add(d); }
      } else if (b.goal) {
        const via = detour(b.x, b.y, b.goal.x, b.goal.y), gx = b.goal.x, gy = b.goal.y, d = Math.hypot(gx - b.x, gy - b.y);
        if (d > 3) {
          const Pq = via ? [[b.x, b.y], via, [gx, gy]] : [[b.x, b.y], [b.x + Math.cos(b.h) * d * .35, b.y + Math.sin(b.h) * d * .35], [gx, gy]];
          g.add(new T.Mesh(ribbonGeo([sample(Pq, 30)], 1.4, .26), pathMat[b.i][1]));
          g.add(new T.Mesh(ribbonGeo([[Pq[0], Pq[1]], [Pq[1], Pq[2]]], .3, .3), handleMat));
          const dd = new T.Mesh(disc, handleMat); dd.position.set(Pq[1][0] - 72, .32, 72 - Pq[1][1]); g.add(dd);
          if (b.job === "shoot" || b.job === "park" || b.job === "flower") g.add(new T.Mesh(ribbonGeo(outline(gx, gy, b.goal.face ?? b.h), .5, .3), pathMat[b.i][1]));
        }
      }
      pathLayer.add(g); P.g = g;
    }
  }

  // ---- cameras
  const ortho = new T.OrthographicCamera(-80, 80, 80, -80, 1, 1200); ortho.position.set(0, 600, 0); ortho.up.set(0, 0, -1); ortho.lookAt(0, 0, 0);
  const persp = new T.PerspectiveCamera(50, 1, 1, 4000); const camPos = new T.Vector3(), camAt = new T.Vector3(); let camWarm = false;
  function camera(dt) {
    if (view === "bird") return ortho;
    const b = S.bots[ui.sel]; let pos, at, fov;
    if (view === "driver") { const [dx, dy] = DRIVER[b.i]; pos = V(dx, dy, 64); at = V(72 * .55 + b.x * .45, 72 * .55 + b.y * .45, 8); fov = 48; }
    else { const c = Math.cos(b.h), sn = Math.sin(b.h); pos = V(clamp(b.x - c * 40, 2, FW - 2), clamp(b.y - sn * 40, 2, FW - 2), 32); at = V(b.x + c * 26, b.y + sn * 26, 6); fov = 60; }   // stays inside the walls
    const k = camWarm ? 1 - Math.exp(-dt * 6) : 1; camPos.lerp(pos, k); camAt.lerp(at, k); if (!camWarm) { camPos.copy(pos); camAt.copy(at); } camWarm = true;
    persp.fov += (fov - persp.fov) * k; persp.updateProjectionMatrix(); persp.position.copy(camPos); persp.lookAt(camAt); return persp;
  }
  let bird = { l: -80, r: 80, t: 80, b: -80 };
  function fit() {
    const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); persp.aspect = w / h; persp.updateProjectionMatrix();
    const a = w / h, top = 87, bot = -79, half = (top - bot) / 2;
    bird = a >= 1 ? { l: -half * a, r: half * a, t: top, b: bot } : { l: -80, r: 80, t: 80 / a + 4, b: -80 / a + 4 };
    if (a >= 1 && half * a < 80) { bird.l = -80; bird.r = 80; }
    Object.assign(ortho, { left: bird.l, right: bird.r, top: bird.t, bottom: bird.b }); ortho.updateProjectionMatrix();
  }
  new ResizeObserver(fit).observe(box); fit();

  // ---- drawing a frame
  const at3 = (m, x, y, z) => m.position.set(x - 72, z, 72 - y);
  function sync(dt) {
    hives3.forEach((p, a) => { p.rotation.x = S.hives[a].ang; });
    for (const b of S.bots) {
      const r = bots3[b.i]; r.g.position.set(b.x - 72, 0, 72 - b.y); r.g.rotation.y = b.h;
      const c = Math.cos(b.h), s = Math.sin(b.h), vf = b.vx * c + b.vy * s, vl = -b.vx * s + b.vy * c;
      r.wheels.forEach((w, k) => { const front = k % 2 === 0, left = k < 2 ? false : true; w.rotation.z -= (vf + (front === left ? 1 : -1) * vl * .6 + (left ? -1 : 1) * b.w * 8) / 2.1 * dt; });
      const spinIn = (b.mode !== "player" || S.t > AUTO + GAP) && b.held.length < HOLD && b.noIn <= 0 && (S.t < AUTO || S.t > AUTO + GAP) && !S.done && (S.t > 0 || ui.running);
      r.roller.rotation.z += (spinIn ? 14 : 0) * dt;
      r.fly.rotation.z -= (b.held.length || b.kick ? 30 + b.kick * 30 : 4) * dt;
      r.led.material.color.set(b.held.length ? (Math.abs(angw(aim(b) - b.h)) < .06 ? "#39ff88" : "#ff4d4d") : "#39ff88");
      r.label.position.set(b.x - 72, view === "bird" ? 27 : 24, 72 - b.y - (view === "bird" ? 15 : 0));
      r.label.scale.set(view === "bird" ? 17 : 10.5, view === "bird" ? 6.4 : 3.95, 1); r.label.visible = !(view === "chase" && b.i === ui.sel);
      const H = [[4, 3.2, 8.6], [4, -3.2, 8.6], [-.2, 3.2, 10], [-.2, -3.2, 10]];
      b.held.forEach((o, k) => { const [f, l, u] = H[k] ?? H[3]; o.x = b.x + f * c - l * s; o.y = b.y + f * s + l * c; o.z = u; });
      if (r.you !== (b.i === S.me)) { r.you = b.i === S.me; r.label.material.map = labelTex(b.i, r.you); r.plates.forEach(p => { p.material.map = plateTex(b.i, r.you); }); }
    }
    S.balls.forEach((o, k) => {
      const m = ballMeshes[k]; m.visible = o.st !== "staged";
      if (o.st === "cell") { const h = S.hives[o.hv], i = h.cells[ci(o.side)].indexOf(o); const [x, y, z] = cellPt(h, o.side, h.ang, ...slot(Math.max(0, i), o.r)); o.x = x; o.y = y; o.z = z; }
      at3(m, o.x, o.y, o.z);
    });
    people.forEach((p, k) => { p.visible = !(view === "driver" && k === ui.sel); });
    const me = S.bots[S.me]; ring.visible = !!me; if (me) { at3(ring, me.x, me.y, .3); ring.scale.setScalar(1 + Math.sin(performance.now() / 260) * .04); }
    // where the next launch would go
    let shown = 0;
    if (me && me.mode === "player" && me.held.length && !S.done) {
      const err = angw(aim(me) - me.h);
      if (Math.abs(err) < .6) {
        const T0 = upTop(S.hives[me.a]), P = [me.x - Math.cos(me.h) * 3, me.y - Math.sin(me.h) * 3, 17], dir = me.h;
        const d = Math.max(3, (T0[0] - P[0]) * Math.cos(dir) + (T0[1] - P[1]) * Math.sin(dir)), Hh = T0[2] + 16, vz = Math.sqrt(2 * G * (Hh - P[2])), tt = vz / G + Math.sqrt(2 * (Hh - T0[2]) / G), vh = d / tt;
        for (let k = 0; k < dots.length; k++) { const t = (k + 1) / dots.length * tt; at3(dots[k], P[0] + Math.cos(dir) * vh * t, P[1] + Math.sin(dir) * vh * t, P[2] + vz * t - G * t * t / 2); dots[k].visible = true; } shown = dots.length;
        dotMat.color.set(Math.abs(err) < .05 ? "#7dffb0" : "#ffe28a");
      }
    }
    for (let k = shown; k < dots.length; k++) dots[k].visible = false;
    drawPaths();
  }

  // ---- page state
  const ui = { sel: 0, paths: true, speed: 1, running: false, seen: false, scrub: false };
  let raf = 0, last = 0, acc = 0, toastT = 0;
  onSay = (text, tone) => { toast.textContent = text; toast.className = `ph-toast on ${tone}`; toastT = 2.8; };
  onEnd = () => { ui.running = false; card(S.mode === "watch" ? "auto" : "final"); paint(); };

  function paint() {   // the bar under the field
    $$("[data-v]", bar).forEach(b => b.setAttribute("aria-pressed", b.dataset.v === view));
    $$("[data-b]", bar).forEach(b => { b.setAttribute("aria-pressed", +b.dataset.b === ui.sel); b.disabled = S.mode === "match"; });
    $$("[data-s]", bar).forEach(b => b.setAttribute("aria-pressed", +b.dataset.s === ui.speed));
    $("[data-o]", bar).setAttribute("aria-pressed", ui.paths);
    const match = S.mode === "match"; range.max = match ? END : AUTO; range.disabled = match;
    range.setAttribute("aria-label", match ? "Match time" : "Time in the autonomous");
    playB.classList.toggle("on", ui.running); playB.setAttribute("aria-label", ui.running ? "Pause" : "Play");
    goB.textContent = match ? "Leave the match" : "Drive a robot";
    box.classList.toggle("drive", match && S.t >= AUTO + GAP && !S.done);
  }
  function hudTick(dt) {
    const sc = tally(); hud.red.textContent = sc[0].total; hud.blue.textContent = sc[1].total;
    const t = S.t, match = S.mode === "match";
    let lab, clock;
    if (t < AUTO) { lab = "Autonomous"; clock = fmt(AUTO - t); }
    else if (!match) { lab = "Autonomous"; clock = "0:00"; }
    else if (t < AUTO + GAP) { lab = "Pick up controllers"; clock = fmt(AUTO + GAP - t); }
    else { lab = S.done ? "Final" : END - t <= 20 ? "Endgame" : END - t <= 60 ? "Driver · flowers open" : "Driver controlled"; clock = fmt(END - t); }
    hud.lab.textContent = lab; hud.clock.textContent = clock;
    if (!ui.scrub) { range.value = t; out.textContent = `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")} / ${fmt(+range.max)}`; }
    const b = S.bots[ui.sel], deg = Math.round(((b.h * 180 / Math.PI) % 360 + 360) % 360);
    pose.textContent = `${TAGS[b.i]}  x ${b.x.toFixed(1)}  y ${b.y.toFixed(1)}  h ${deg}°  ·  ${b.held.length}/4`;
    pose.style.color = HUE[b.i];
    if (toastT > 0 && (toastT -= dt) <= 0) toast.classList.remove("on");
  }
  function card(kind) {
    over.hidden = !kind; if (!kind) { over.innerHTML = ""; return; }
    const sc = tally(), rows = [["Leave", "leave"], ["Park in autonomous", "apark"], ["Hive tips", "tips"], ["Left in a raised cell", "cell"], ["Flowers", "flower"], ["Bottom nectar bonus", "bottom"], ["Garden", "garden"], ["Park at the end", "park"]];
    const table = (keys) => `<table class="ph-table"><tr><th></th><th class="r">Red</th><th class="b">Blue</th></tr>${rows.filter(([, k]) => keys.includes(k)).map(([n, k]) => `<tr><td>${n}</td><td>${sc[0][k]}</td><td>${sc[1][k]}</td></tr>`).join("")}<tr><td>Total</td><td>${sc[0].total}</td><td>${sc[1].total}</td></tr></table>`;
    if (kind === "start") over.innerHTML = `<div class="ph-card"><h3>A full BIOBUZZ match</h3><p>Four robots, two alliances, both hives. Watch a 30-second autonomous with every path drawn, or take a robot and play the whole match.</p><div class="ph-btns"><button type="button" class="ph-btn" data-c="watch">Watch the autonomous</button><button type="button" class="ph-btn alt" data-c="pick">Drive a robot</button></div></div>`;
    if (kind === "pick") over.innerHTML = `<div class="ph-card"><h3>Pick your robot</h3><p>Autonomous runs by itself first, then you have two minutes. The other three are driven by the computer.</p><div class="ph-picks">${TAGS.map((t, i) => `<button type="button" class="ph-pick" data-p="${i}" aria-pressed="${i === ui.sel}" style="--c:${HUE[i]}"><i></i>${NAMES[i]}<small>${i < 2 ? "Red alliance" : "Blue alliance"}</small></button>`).join("")}</div><div class="ph-row"><span>Speed</span><div class="ph-seg"><button type="button" data-ms="1" aria-pressed="${ui.speed !== 2}">Real time · 2:38</button><button type="button" data-ms="2" aria-pressed="${ui.speed === 2}">2× · 1:19</button></div></div><div class="ph-btns"><button type="button" class="ph-btn" data-c="go">Start the match</button><button type="button" class="ph-btn alt" data-c="back">Back</button></div></div>`;
    if (kind === "auto") over.innerHTML = `<div class="ph-card"><h3>End of autonomous</h3><p>${sc[0].total === sc[1].total ? "Even after 30 seconds. Both alliances ran the same routine, mirrored." : `${sc[0].total > sc[1].total ? "Red" : "Blue"} leads after 30 seconds.`}</p>${table(["leave", "apark", "tips"])}<div class="ph-btns"><button type="button" class="ph-btn" data-c="pick">Drive a robot</button><button type="button" class="ph-btn alt" data-c="replay">Watch again</button></div></div>`;
    if (kind === "final") { const me = S.bots[S.me], mine = sc[me.a].total, theirs = sc[1 - me.a].total; over.innerHTML = `<div class="ph-card"><h3>${mine > theirs ? "You win!" : mine < theirs ? "So close." : "A tie!"}</h3><p>${SIDE[me.a]} ${mine}, ${SIDE[1 - me.a]} ${theirs}. ${S.tipped[me.a]} tip${S.tipped[me.a] === 1 ? "" : "s"} for your alliance.</p>${table(rows.map(r => r[1]))}<div class="ph-btns"><button type="button" class="ph-btn" data-c="pick">Play again</button><button type="button" class="ph-btn alt" data-c="replay">Watch the autonomous</button></div></div>`; }
    if (kind === "pause") over.innerHTML = `<div class="ph-card"><h3>Paused</h3><div class="ph-btns"><button type="button" class="ph-btn" data-c="resume">Keep playing</button><button type="button" class="ph-btn alt" data-c="quit">Leave the match</button></div></div>`;
    if (kind !== "start") $(".ph-btn", over)?.focus({ preventScroll: true });
  }
  function start(mode, me = -1) {
    reset(mode, me); acc = 0; for (const p of paths3) p.key = ""; camWarm = false;
    if (mode === "match") ui.sel = me;
    ui.running = true; card(null); paint(); wake();
  }
  function seek(t) {   // scrubbing: replay from the start without drawing (autonomous is deterministic)
    reset("watch"); S.quiet = true; while (S.t < t - 1e-9) step(DT); S.quiet = false; acc = 0; for (const p of paths3) p.key = "";
  }

  over.addEventListener("click", e => {
    const p = e.target.closest("[data-p]"), ms = e.target.closest("[data-ms]"), c = e.target.closest("[data-c]")?.dataset.c;
    if (p) { ui.sel = +p.dataset.p; $$("[data-p]", over).forEach(x => x.setAttribute("aria-pressed", x === p)); }
    if (ms) { ui.speed = +ms.dataset.ms; $$("[data-ms]", over).forEach(x => x.setAttribute("aria-pressed", x === ms)); }
    if (c === "watch" || c === "replay") { ui.speed = ui.speed === 2 ? 2 : 1; start("watch"); }
    if (c === "pick") card("pick");
    if (c === "back") card(S.done ? (S.mode === "watch" ? "auto" : "final") : "start");
    if (c === "go") start("match", ui.sel);
    if (c === "resume") { card(null); ui.running = true; paint(); }
    if (c === "quit") { reset("watch"); ui.running = false; card("start"); paint(); }
  });
  bar.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.v) { view = b.dataset.v; camWarm = false; }
    if (b.dataset.b) { ui.sel = +b.dataset.b; camWarm = false; }
    if (b.dataset.o) ui.paths = !ui.paths;
    if (b.dataset.s) ui.speed = +b.dataset.s;
    if (b === playB) {
      if (S.mode === "match" && !S.done) { if (ui.running) { ui.running = false; card("pause"); } else { card(null); ui.running = true; } }
      else if (S.done || S.t >= AUTO) start("watch"); else { ui.running = !ui.running; card(null); }
    }
    if (b === goB) { if (S.mode === "match") { reset("watch"); ui.running = false; card("start"); } else card("pick"); }
    paint(); wake();
  });
  range.addEventListener("input", () => { ui.scrub = true; ui.running = false; card(null); seek(+range.value); paint(); out.textContent = `${Math.floor(S.t / 60)}:${(S.t % 60).toFixed(1).padStart(4, "0")} / ${fmt(AUTO)}`; wake(); });
  range.addEventListener("change", () => { ui.scrub = false; });

  // keys (only while you're looking at the field)
  const GAME_KEYS = new Set(["w", "a", "s", "d", "q", "e", " ", "arrowup", "arrowdown", "arrowleft", "arrowright"]);
  addEventListener("keydown", e => {
    if (!ui.seen || e.target.closest?.("input, textarea, select") || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase(), driving = S.mode === "match" && !S.done && ui.running;
    if (driving && GAME_KEYS.has(k)) { S.keys[k] = true; e.preventDefault(); }
    if (driving && (k === "f" || k === "g")) S.once.push(k === "f" ? "flower" : "drop");
    if (k === "1" || k === "2" || k === "3") { view = ["bird", "driver", "chase"][+k - 1]; camWarm = false; paint(); }
    if (k === "p") { ui.paths = !ui.paths; paint(); }
    if (k === "escape" && S.mode === "match" && !S.done && ui.running) { ui.running = false; card("pause"); paint(); }
  });
  addEventListener("keyup", e => { if (S) S.keys[e.key.toLowerCase()] = false; });
  addEventListener("blur", () => { if (S) S.keys = {}; });

  // touch: a stick for driving, buttons to launch, use a flower and drop
  const stickEl = $(".ph-stick", pad), knob = $("i", stickEl);
  const isTouch = matchMedia("(pointer: coarse)").matches;
  stickEl.addEventListener("pointerdown", e => { stickEl.setPointerCapture(e.pointerId); S.stick = { ...(S.stick || {}), on: true, x: 0, y: 0 }; moveStick(e); });
  stickEl.addEventListener("pointermove", e => { if (S.stick?.on) moveStick(e); });
  const endStick = () => { if (S.stick) { S.stick.on = false; S.stick.x = S.stick.y = 0; } knob.style.translate = ""; };
  stickEl.addEventListener("pointerup", endStick); stickEl.addEventListener("pointercancel", endStick);
  function moveStick(e) { const r = stickEl.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / R, y = -(e.clientY - r.top - R) / R; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } S.stick.x = x; S.stick.y = y; knob.style.translate = `${x * R * .55}px ${-y * R * .55}px`; }
  $$("[data-a]", pad).forEach(b => {
    b.addEventListener("pointerdown", e => { e.preventDefault(); const a = b.dataset.a; if (a === "fire") S.stick = { ...(S.stick || {}), fire: true }; else S.once.push(a); });
    for (const ev of ["pointerup", "pointercancel", "pointerleave"]) b.addEventListener(ev, () => { if (b.dataset.a === "fire" && S.stick) S.stick.fire = false; });
  });

  // where the mouse is, in field inches (bird's eye only), like a path planner
  cv.addEventListener("pointermove", e => {
    if (view !== "bird") { xy.hidden = true; return; }
    const r = cv.getBoundingClientRect(), u = (e.clientX - r.left) / r.width, v = (e.clientY - r.top) / r.height;
    const x = 72 + bird.l + u * (bird.r - bird.l), y = 72 + bird.t - v * (bird.t - bird.b);
    xy.hidden = !(x >= 0 && x <= FW && y >= 0 && y <= FW); xy.textContent = `x ${x.toFixed(1)}  y ${y.toFixed(1)}`;
  });
  cv.addEventListener("pointerleave", () => { xy.hidden = true; });

  // ---- the loop: fixed steps for the simulation, one render per frame; sleeps when the field is off screen
  function frame(now) {
    raf = 0; const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
    if (ui.running && !S.done) { acc += dt * ui.speed; let n = 0; while (acc >= DT && n++ < 40) { step(DT); acc -= DT; if (S.done) break; } }
    pad.hidden = !(isTouch && S.mode === "match" && S.bots[S.me]?.mode === "player" && !S.done);
    sync(dt); hudTick(dt);
    renderer.render(scene, camera(dt));
    if (ui.seen) raf = requestAnimationFrame(frame);
  }
  function wake() { const r = box.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) ui.seen = true;   // just clicked: it's on screen
    if (!raf && ui.seen) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  new IntersectionObserver(([e]) => { ui.seen = e.isIntersecting; if (ui.seen) wake(); else if (S.mode === "match" && ui.running && !S.done) { ui.running = false; card("pause"); paint(); } }, { threshold: .15 }).observe(box);
  document.addEventListener("visibilitychange", () => { if (document.hidden && S.mode === "match" && ui.running && !S.done) { ui.running = false; card("pause"); paint(); } });

  card("start"); paint(); box.classList.add("ready");
}
