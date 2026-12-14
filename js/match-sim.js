// A deterministic BIOBUZZ match. The whole match is simulated once, ball by
// ball, and recorded. Playback, pausing and seeking then read the recording,
// so every viewer sees exactly the same match.
//
// World coordinates match the Three.js scene: inches, Y up, X from the red
// wall (-72) to the blue wall (+72), Z from the far wall (-72) to the audience
// (+72). Robot yaw 0 faces the audience; the launcher fires out of the robot's
// left side (local -X, away from the Control Hubs), steeply upward.
import { piecePosition, launchers, radii, squeeze } from "./cad.js";

// ---- Deterministic maths ------------------------------------------------
// Engines may round Math.sin, Math.exp and friends differently, and a match
// is chaotic enough for one bit to grow into a different game. These use
// only + − × ÷ and sqrt, which IEEE 754 makes identical in every browser.
const PI = Math.PI,
  TAU = 2 * PI,
  QUARTER = PI / 2;
function sin(x) {
  x -= TAU * Math.round(x / TAU);
  if (x > QUARTER) x = PI - x;
  else if (x < -QUARTER) x = -PI - x;
  const y = x * x;
  // Taylor series to x^17.
  return (
    x *
    (1 -
      (y / 6) *
        (1 -
          (y / 20) *
            (1 -
              (y / 42) *
                (1 - (y / 72) * (1 - (y / 110) * (1 - (y / 156) * (1 - (y / 210) * (1 - y / 272))))))))
  );
}
const cos = (x) => sin(x + QUARTER);
const tan = (x) => sin(x) / cos(x);
function atan(x) {
  const negative = x < 0;
  if (negative) x = -x;
  const flip = x > 1;
  if (flip) x = 1 / x;
  // Halve the angle twice, then a short series.
  x /= 1 + Math.sqrt(1 + x * x);
  x /= 1 + Math.sqrt(1 + x * x);
  const y = x * x;
  let a =
    4 *
    x *
    (1 - y * (1 / 3 - y * (1 / 5 - y * (1 / 7 - y * (1 / 9 - y * (1 / 11 - y * (1 / 13 - y / 15)))))));
  if (flip) a = QUARTER - a;
  return negative ? -a : a;
}
function atan2(y, x) {
  if (x > 0) return atan(y / x);
  if (x < 0) return atan(y / x) + (y >= 0 ? PI : -PI);
  return y > 0 ? QUARTER : y < 0 ? -QUARTER : 0;
}
function exp(x) {
  const k = Math.round(x / Math.LN2),
    r = x - k * Math.LN2;
  let sum = 1,
    term = 1;
  for (let i = 1; i <= 13; i++) sum += term *= r / i;
  for (let i = Math.abs(k); i > 0; i--) sum *= k < 0 ? 0.5 : 2;
  return sum;
}
const hypot = (a, b, c = 0, d = 0) => Math.sqrt(a * a + b * b + c * c + d * d);
// The launcher's fixed elevation: 0.08π back from vertical.
const ELEV = 0.42 * PI;

export const AUTO = 30,
  TELEOP = 38,
  END = 158,
  ENDGAME = END - 60;
export const FPS = 30;
const STEP = 1 / 240,
  G = 386.1,
  IN = 39.37;
export const sizes = { pollen: 1.4, nectar: 1.8 };
const weight = { pollen: 1, nectar: 2.1 };
export const HALF = 8.86,
  ROBOT_TOP = 15.9;
export const hive = { pivot: 43.95, arm: 17, tilt: (56 * Math.PI) / 180, w: 10, h: 7, d: 6 };
export const hiveX = { red: -11, blue: 11 };
const THRESHOLD = 8.5;
// Autonomous: stop starting new cycles in time to park.
const AUTO_HOME = 24;
export const flowers = [
  [-36, 68.5],
  [36, 68.5],
  [-36, -68.5],
  [36, -68.5],
];
// Loading zones, gardens and alliance areas as [x0, x1, z0, z1].
export const zones = {
  load: { red: [-72, -61, -72, -49], blue: [61, 72, 49, 72] },
  garden: { red: [-72, -49, 70, 72], blue: [49, 72, -72, -70] },
};
export const humans = {
  red: { stand: [-81, -60], rack: [-86, -47], drop: [-66.5, -61] },
  blue: { stand: [81, 60], rack: [86, 47], drop: [66.5, 61] },
};
export const RAILS = [-24.5, 24.5],
  RAIL_END = 24.7;

function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const wrap = (a) => atan2(sin(a), cos(a));
export const smooth = (x) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};

// Hive cells: [local z of the cell on the arm, its fixed tilt]. Cell 0 is on
// the audience side and faces up at the start.
const cells = [
  [hive.arm, hive.tilt],
  [-hive.arm, -hive.tilt],
];
function rotX(y, z, a) {
  const c = cos(a),
    s = sin(a);
  return [y * c - z * s, y * s + z * c];
}
// Point in a cell's own frame (x, y, z) to world.
export function cellToWorld(side, angle, cell, x, y, z) {
  const [cz, tilt] = cells[cell];
  let [ly, lz] = rotX(y, z, tilt);
  lz += cz;
  [ly, lz] = rotX(ly, lz, angle);
  return [hiveX[side] + x, hive.pivot + ly, lz];
}
function worldToCell(side, angle, cell, X, Y, Z) {
  const [cz, tilt] = cells[cell];
  let [ly, lz] = rotX(Y - hive.pivot, Z, -angle);
  lz -= cz;
  [ly, lz] = rotX(ly, lz, -tilt);
  return [X - hiveX[side], ly, lz];
}
const walls = [
  [0, -hive.h, 0, hive.w, 0.35, hive.d],
  [0, 0, hive.d, hive.w, hive.h, 0.4],
  [0, 0, -hive.d, hive.w, hive.h, 0.4],
  [hive.w, 0, 0, 0.4, hive.h, hive.d],
  [-hive.w, 0, 0, 0.4, hive.h, hive.d],
];
// The hive's resting angle with cell `up` facing up.
const rest = (up) => (up ? hive.tilt : -hive.tilt);
// A tip swings for 1.1 s, then the damper settles it with a small recoil.
function swing(from, to, age) {
  const bounce = Math.max(0, age - 1.1);
  const k = smooth(age / 1.1) + 0.05 * sin(12 * bounce) * exp(-4 * bounce) * (age > 1.1);
  return from + (to - from) * k;
}

// Where a ball leaves the launcher, in robot inches: the end of the wrap
// around the flywheel (piecePosition(1) in cad.js), in deterministic maths.
function launchPoint(kind) {
  const l = launchers[kind],
    radius = l.r + radii[kind] - squeeze,
    a = PI * 1.08;
  return {
    x: (l.x + radius * cos(a)) * IN,
    y: (l.y + radius * sin(a)) * IN,
    z: l.z * IN,
  };
}

// Ballistic speed for a fixed launch angle to pass through a target point.
function launchSpeed(distance, rise) {
  const e = ELEV;
  const d = distance * tan(e) - rise;
  if (d <= 0) return null;
  return Math.sqrt((G * distance * distance) / (2 * cos(e) * cos(e) * d));
}

export function simulate() {
  const rand = random(17670);
  let t = 0;
  const events = [];
  const say = (type, data = {}) => events.push({ t: +t.toFixed(3), type, ...data });

  // ---- Game pieces -------------------------------------------------------
  const balls = [];
  function piece(kind, color, state, p = [0, 0, 0]) {
    const b = {
      id: balls.length,
      kind,
      color,
      r: sizes[kind],
      m: weight[kind],
      state,
      p: [...p],
      v: [0, 0, 0],
      w: [0, 0, 0],
      q: [0, 0, 0, 1],
      still: 0,
      asleep: false,
    };
    const spin = rand() * Math.PI * 2;
    b.q = [0, sin(spin / 2), 0, cos(spin / 2)];
    balls.push(b);
    return b;
  }
  const stacks = flowers.map(([x, z]) => ({ x, z, pieces: [] }));
  for (const stack of stacks)
    for (let i = 0; i < 4; i++) {
      const b = piece("pollen", "yellow", "flower");
      b.flower = stack;
      stack.pieces.push(b);
    }
  for (const side of ["red", "blue"]) {
    const [x0, x1, , z1] = zones.garden[side];
    for (let i = 0; i < 4; i++)
      piece("pollen", "yellow", "free", [x0 + 3 + i * 5.2, sizes.pollen, side === "red" ? 70.6 : -70.6]);
    // Three nectar against the back wall of the raised cell.
    for (let i = 0; i < 3; i++) {
      const x = (side === "blue" ? 1 : -1) * (hive.w - 2.1 - i * 3.75);
      piece(
        "nectar",
        side,
        "free",
        cellToWorld(side, rest(0), 0, x, -hive.h + 0.35 + 1.8, -hive.d + 2.3),
      );
    }
    const rack = humans[side].rack;
    for (let i = 0; i < 5; i++) {
      const b = piece("nectar", side, "rack", [rack[0], 33.5, rack[1] + (i - 2) * 4.2]);
      b.rack = side;
    }
  }

  // ---- Robots ------------------------------------------------------------
  const robots = [
    { team: "17670", side: "blue", lane: "x", x: 63, z: 30, yaw: 0 },
    { team: "", side: "blue", lane: "z", x: 63, z: -34, yaw: 0 },
    { team: "", side: "red", lane: "x", x: -63, z: -30, yaw: Math.PI },
    { team: "", side: "red", lane: "z", x: -63, z: 34, yaw: Math.PI },
  ].map((r, id) => ({
    ...r,
    id,
    vx: 0,
    vz: 0,
    w: 0,
    held: [],
    feeding: [],
    intake: 0,
    fly: 0,
    angles: [0, 0, 0, 0, 0, 0, 0],
    goal: null,
    left: false,
    task: null,
    segments: [],
    speed: 47,
  }));
  for (const r of robots)
    for (let i = 0; i < 4; i++) {
      const b = piece("pollen", "yellow", "held");
      b.robot = r;
      b.u = 0.62 - 0.085 * i;
      b.target = b.u;
      r.held.push(b);
    }

  // ---- Hives -------------------------------------------------------------
  const hives = {
    red: { up: 0, angle: rest(0), rate: 0, start: null, from: 0, to: 0, tips: 0, heavy: 0 },
    blue: { up: 0, angle: rest(0), rate: 0, start: null, from: 0, to: 0, tips: 0, heavy: 0 },
  };
  const loadsDone = [];
  const humanQueue = { red: [], blue: [] };

  // Robot frame helpers. right = local +X, ahead = local +Z.
  const right = (r) => [cos(r.yaw), -sin(r.yaw)];
  const ahead = (r) => [sin(r.yaw), cos(r.yaw)];
  function local(r, lx, ly, lz) {
    const [rx, rz] = right(r),
      [fx, fz] = ahead(r);
    return [r.x + lx * rx + lz * fx, ly, r.z + lx * rz + lz * fz];
  }
  function inside(r, u, kind) {
    if (u >= 1) {
      const p = launchPoint(kind);
      return local(r, p.x, p.y, p.z);
    }
    // Only drawn, never fed back into the physics.
    const p = piecePosition(u, kind);
    return local(r, p.x * IN, p.y * IN, p.z * IN);
  }

  // ---- Where to shoot from ----------------------------------------------
  function upCell(side) {
    const h = hives[side];
    return h.start === null ? h.up : null;
  }
  function aimPoint(side, cell) {
    return cellToWorld(side, rest(cell), cell, 0, hive.h - 5, 0);
  }
  // Robot centre and yaw for a shot. Everyone shoots from in front of the
  // raised cell, never across the frame from the side: one robot of each
  // alliance straight on, its partner a little to the outside.
  function spot(r, side, cell) {
    const [tx, ty, tz] = aimPoint(side, cell);
    const sx = side === "blue" ? 1 : -1,
      sz = Math.sign(tz) || 1;
    const [ox, oz] = r.lane === "x" ? [sx * 5, 52] : [sx * 28, 45];
    const reach = hypot(ox, oz);
    const dir = [ox / reach, (sz * oz) / reach];
    // Local -X, the launcher side, faces the target.
    const yaw = atan2(-dir[1], dir[0]);
    const probe = { x: 0, z: 0, yaw };
    const exit = launchPoint("pollen");
    const [ex, , ez] = local(probe, exit.x, 0, exit.z);
    // The launch point sits on the line to the target. Shooting from the
    // launcher side brings it nearer the target; split the difference
    // between a high enough arc and keeping the robot clear of the walls.
    const near = reach + (ex * dir[0] + ez * dir[1]);
    return { x: tx + dir[0] * near - ex, z: tz + dir[1] * near - ez, yaw, target: [tx, ty, tz] };
  }

  // ---- Driving -----------------------------------------------------------
  function railHit(ax, az, bx, bz, pad) {
    // Does the segment from a to b pass within pad of a frame rail?
    for (const x of RAILS) {
      for (let i = 0; i <= 24; i++) {
        const k = i / 24,
          px = ax + (bx - ax) * k,
          pz = az + (bz - az) * k;
        const dz = Math.max(0, Math.abs(pz) - RAIL_END);
        if (hypot(px - x, dz) < pad) return x;
      }
    }
    return null;
  }
  function route(r, x, z) {
    const hit = railHit(r.x, r.z, x, z, 12.6);
    if (hit === null) return [x, z];
    // Round the nearer end of the rail: a corner on our side, then one on
    // the goal's side. Head for the far corner as soon as the way is clear.
    const near = hit + (r.x > hit ? 13.5 : -13.5),
      far = hit + (x > hit ? 13.5 : -13.5);
    let best = null;
    for (const ez of [RAIL_END + 15, -RAIL_END - 15]) {
      const cost = hypot(near - r.x, ez - r.z) + hypot(far - near, 0) + hypot(x - far, z - ez);
      if (!best || cost < best[1]) best = [ez, cost];
    }
    const ez = best[0];
    if (railHit(r.x, r.z, far, ez, 11.8) === null) return [far, ez];
    return [near, ez];
  }
  function steer(r, dt) {
    let ax = 0,
      az = 0,
      wantW = 0;
    if (r.goal) {
      const [gx, gz] = route(r, r.goal.x, r.goal.z);
      const dx = gx - r.x,
        dz = gz - r.z,
        dist = hypot(dx, dz);
      const final = gx === r.goal.x && gz === r.goal.z;
      let speed = Math.min(r.goal.speed ?? r.speed, final ? Math.sqrt(2 * 60 * dist) * 0.92 : r.speed);
      let tvx = dist > 0.01 ? (dx / dist) * speed : 0,
        tvz = dist > 0.01 ? (dz / dist) * speed : 0;
      // Give way to robots ahead: lower ids keep right of way, and the robot
      // giving way slows and slides around the other one.
      for (const o of robots) {
        if (o.id >= r.id) continue;
        const ox = o.x - r.x,
          oz = o.z - r.z,
          gap = hypot(ox, oz);
        const ahead = (ox * tvx + oz * tvz) / (gap * (hypot(tvx, tvz) || 1));
        if (gap < 36 && ahead > 0.2) {
          const slow = clamp((gap - 18) / 18, 0.15, 1);
          const sx = -oz / gap,
            sz = ox / gap,
            turn = sx * dx + sz * dz >= 0 ? 1 : -1;
          tvx = tvx * slow + sx * turn * speed * (1 - slow) * 0.9;
          tvz = tvz * slow + sz * turn * speed * (1 - slow) * 0.9;
        }
      }
      ax = tvx - r.vx;
      az = tvz - r.vz;
      const err = wrap((r.goal.yaw ?? r.yaw) - r.yaw);
      wantW = clamp(err * 5, -3.4, 3.4);
    } else {
      ax = -r.vx;
      az = -r.vz;
    }
    const a = hypot(ax, az),
      limit = 75 * dt;
    if (a > limit) {
      ax *= limit / a;
      az *= limit / a;
    }
    r.vx += ax;
    r.vz += az;
    r.w += clamp(wantW - r.w, -9 * dt, 9 * dt);
    const ox = r.x,
      oz = r.z;
    r.x += r.vx * dt;
    r.z += r.vz * dt;
    r.yaw += r.w * dt;
    // Other robots, then rails, then the walls, which always win.
    for (const o of robots) {
      if (o.id >= r.id) continue;
      const dx = r.x - o.x,
        dz = r.z - o.z,
        d = hypot(dx, dz);
      if (d < 18.2 && d > 0) {
        r.x += (dx / d) * (18.2 - d);
        r.z += (dz / d) * (18.2 - d);
      }
    }
    for (const x of RAILS) {
      const dz = Math.max(0, Math.abs(r.z) - RAIL_END),
        dx = r.x - x,
        d = hypot(dx, dz);
      if (d < 11.5) {
        const k = (11.5 - d) / (d || 1);
        r.x += dx * k;
        r.z += Math.sign(r.z) * dz * k;
      }
    }
    // Flowers are solid posts by the side walls.
    for (const [fx, fz] of flowers) {
      const dx = r.x - fx,
        dz = r.z - fz,
        d = hypot(dx, dz);
      if (d < 12.6 && d > 0) {
        r.x += (dx / d) * (12.6 - d);
        r.z += (dz / d) * (12.6 - d);
      }
    }
    const ext = HALF * (Math.abs(cos(r.yaw)) + Math.abs(sin(r.yaw)));
    r.x = clamp(r.x, -72 + ext, 72 - ext);
    r.z = clamp(r.z, -72 + ext, 72 - ext);
    // Pinned against a wall: the other robot gives way instead.
    for (const o of robots) {
      if (o.id >= r.id) continue;
      const dx = o.x - r.x,
        dz = o.z - r.z,
        d = hypot(dx, dz);
      if (d < 18.2 && d > 0) {
        const oe = HALF * (Math.abs(cos(o.yaw)) + Math.abs(sin(o.yaw)));
        o.x = clamp(o.x + (dx / d) * (18.2 - d), -72 + oe, 72 - oe);
        o.z = clamp(o.z + (dz / d) * (18.2 - d), -72 + oe, 72 - oe);
      }
    }
    r.vx = (r.x - ox) / dt;
    r.vz = (r.z - oz) / dt;
    // Pushes from walls and robots move the robot but don't speed it up.
    const v = hypot(r.vx, r.vz),
      most = r.speed * 1.04;
    if (v > most) {
      r.vx *= most / v;
      r.vz *= most / v;
    }
    // Mecanum wheel speeds from the robot-relative motion.
    const [rx, rz] = right(r),
      [fx, fz] = ahead(r);
    const side = (r.vx * rx + r.vz * rz) / 2.05,
      fwd = (r.vx * fx + r.vz * fz) / 2.05,
      turn = (r.w * 17.7) / 2.05;
    const wheel = [fwd + side - turn, fwd - side + turn, fwd - side - turn, fwd + side + turn];
    for (let i = 0; i < 4; i++) r.angles[3 + i] += wheel[i] * dt;
    if (!r.left && t < AUTO && Math.min(72 - Math.abs(r.x), 72 - Math.abs(r.z)) > ext + 1) {
      r.left = true;
      say("leave", { robot: r.id, side: r.side, points: 3 });
    }
  }
  const arrived = (r, tol = 1.6, yawTol = 0.05) =>
    r.goal &&
    hypot(r.goal.x - r.x, r.goal.z - r.z) < tol &&
    Math.abs(wrap((r.goal.yaw ?? r.yaw) - r.yaw)) < yawTol &&
    hypot(r.vx, r.vz) < 4;

  // ---- Tasks -------------------------------------------------------------
  const claimed = new Map();
  function reachable(r, b) {
    const [x, , z] = b.p;
    if (Math.abs(x) > 72 - b.r - 0.2 || Math.abs(z) > 72 - b.r - 0.2) return false;
    for (const rail of RAILS) if (Math.abs(x - rail) < 13 && Math.abs(z) < RAIL_END + 4) return false;
    return true;
  }
  function collect({ until = END, max = 4, area = null, kinds = null } = {}) {
    let target = null,
      since = 0,
      idle = 0;
    const banned = new Map();
    return {
      name: "collect",
      step(r, dt) {
        if (r.held.length >= max || t >= until) return true;
        if (target && (target.state !== "free" || claimed.get(target) !== r)) target = null;
        if (target && t - since > 4.5) {
          banned.set(target, t + 8);
          claimed.delete(target);
          target = null;
        }
        if (!target) {
          let best = null;
          for (const b of balls) {
            if (b.state !== "free" || b.p[1] > b.r + 1.5 || (banned.get(b) ?? 0) > t) continue;
            if (b.kind === "nectar" && b.color !== r.side) continue;
            // Each alliance works its own half, so the lanes in front of the
            // hives never cross.
            if (b.p[0] * (r.side === "blue" ? 1 : -1) < -4) continue;
            if (kinds && !kinds.includes(b.kind)) continue;
            if (claimed.has(b) && claimed.get(b) !== r) continue;
            if (hypot(...b.v) > 30 || !reachable(r, b)) continue;
            if (area && (b.p[0] < area[0] || b.p[0] > area[1] || b.p[2] < area[2] || b.p[2] > area[3]))
              continue;
            const cost = hypot(b.p[0] - r.x, b.p[2] - r.z) + (b.kind === "nectar" ? -12 : 0);
            if (!best || cost < best[1]) best = [b, cost];
          }
          if (!best) {
            r.goal = null;
            r.intake = 0;
            return (idle += dt) > 1.2;
          }
          idle = 0;
          target = best[0];
          claimed.set(target, r);
          since = t;
        }
        const dx = target.p[0] - r.x,
          dz = target.p[2] - r.z,
          dist = hypot(dx, dz);
        const yaw = atan2(dx, dz);
        const ux = dx / (dist || 1),
          uz = dz / (dist || 1);
        const lined = Math.abs(wrap(yaw - r.yaw)) < 0.3;
        const back = lined && dist < HALF + target.r + 16 ? HALF - 3.5 : HALF + target.r + 9;
        r.goal = {
          x: target.p[0] - ux * back,
          z: target.p[2] - uz * back,
          yaw,
          speed: back < HALF ? 30 : r.speed,
        };
        r.intake = dist < 44 ? 1 : 0;
        return false;
      },
      end(r) {
        if (target) claimed.delete(target);
        r.intake = 0;
      },
    };
  }
  function shoot({ side, target: aimAt = null } = {}) {
    let next = 0,
      plan = null;
    return {
      name: "shoot",
      step(r, dt) {
        if (!r.held.length && !r.feeding.length) return true;
        const cell = aimAt ? 0 : upCell(side);
        if (aimAt) plan = aimAt(r);
        else if (cell === null) {
          // Hold position until the hive settles.
          plan = null;
          r.fly = Math.max(r.fly - dt, 0.4);
          return false;
        } else plan = spot(r, side, cell);
        r.goal = { x: plan.x, z: plan.z, yaw: plan.yaw };
        const ready = arrived(r, 2, 0.045);
        r.fly = Math.min(1, r.fly + dt * (ready || hypot(plan.x - r.x, plan.z - r.z) < 30 ? 2 : 0));
        if (ready && r.fly >= 1 && t >= next && r.held.length) {
          const b = r.held.shift();
          b.feed = { from: b.u, start: t, target: plan.target, flower: !!aimAt };
          r.feeding.push(b);
          for (const [i, h] of r.held.entries()) h.target = 0.62 - 0.085 * i;
          next = t + 0.42;
        }
        return false;
      },
      end(r) {
        r.fly = 0;
      },
    };
  }
  function drive(x, z, yaw, done = arrived) {
    return {
      name: "drive",
      step(r) {
        r.goal = { x, z, yaw };
        return done(r);
      },
    };
  }
  function park(until) {
    return {
      name: "park",
      step(r) {
        const [a, b, c, d] = zones.load[r.side];
        const slot = r.lane === "x" ? 0 : 1;
        const x = r.side === "blue" ? b - HALF - 0.5 - slot * 16 : a + HALF + 0.5 + slot * 16;
        const z = r.side === "blue" ? d - HALF - 0.5 - slot * 8 : c + HALF + 0.5 + slot * 8;
        r.goal = { x, z, yaw: r.side === "blue" ? Math.PI : 0 };
        return t >= until;
      },
    };
  }
  function wait(until) {
    return {
      name: "wait",
      step(r) {
        r.goal = null;
        return t >= until;
      },
    };
  }
  // Lob pieces into a flower's 4 in. opening from beside it.
  function flowerShot(index) {
    const [fx, fz] = flowers[index];
    const len = hypot(0.55, 0.83);
    const dir = [(-Math.sign(fx) * 0.55) / len, (-Math.sign(fz) * 0.83) / len];
    const yaw = atan2(-dir[1], dir[0]);
    const exit = launchPoint("pollen");
    const [ex, , ez] = local({ x: 0, z: 0, yaw }, exit.x, 0, exit.z);
    const near = 24 + 2 * (ex * dir[0] + ez * dir[1]);
    const aim = { x: fx + dir[0] * near - ex, z: fz + dir[1] * near - ez, yaw, target: [fx, 23.5, fz] };
    return shoot({ target: () => aim });
  }
  function* plan(r) {
    const side = r.side,
      zone = zones.load[side];
    const garden = zones.garden[side];
    const lz = [zone[0] - 4, zone[1] + 4, zone[2] - 4, zone[3] + 4];
    yield shoot({ side });
    if (r.lane === "z") {
      yield collect({ until: 21, area: [garden[0] - 2, garden[1], garden[2], garden[3] + 6] });
      yield shoot({ side });
    }
    // Keep cycling until it is time to drive home and park.
    while (t < AUTO_HOME) {
      yield collect({ until: AUTO_HOME });
      if (!r.held.length) break;
      yield shoot({ side });
    }
    yield park(AUTO);
    yield wait(TELEOP);
    // The cyclers head home early to stay clear of the endgame traffic.
    while (t < (r.lane === "z" ? ENDGAME + 2 : END - 38)) {
      yield collect({ until: END - 14 });
      if (r.held.length) yield shoot({ side });
      if (r.lane === "x" && t > TELEOP + 6) {
        // Pick up nectar the human player has entered.
        const waiting = balls.some((b) => b.state === "free" && b.color === side && inZone(b, lz));
        if (waiting && r.held.length < 4) {
          yield collect({ until: END - 14, area: lz, kinds: ["nectar"] });
          yield collect({ until: END - 14 });
          yield shoot({ side });
        }
      }
    }
    if (r.lane === "z") {
      // Endgame: claim a flower with nectar on top.
      const index = side === "blue" ? 3 : 0;
      while (t < END - 13) {
        yield collect({ until: END - 13, area: lz, kinds: ["nectar"] });
        if (!r.held.length) yield collect({ until: END - 13 });
        if (r.held.length) yield flowerShot(index);
        else yield wait(t + 1);
      }
    }
    yield park(END);
  }
  const inZone = (b, [x0, x1, z0, z1]) => b.p[0] > x0 && b.p[0] < x1 && b.p[2] > z0 && b.p[2] < z1;
  for (const r of robots) r.plan = plan(r);

  // ---- Physics -----------------------------------------------------------
  const still = [0, 0, 0];
  function contact(b, nx, ny, nz, depth, wv = still, e = 0.42, mu = 0.3) {
    b.p[0] += nx * depth;
    b.p[1] += ny * depth;
    b.p[2] += nz * depth;
    const rx = b.v[0] - wv[0],
      ry = b.v[1] - wv[1],
      rz = b.v[2] - wv[2];
    const vn = rx * nx + ry * ny + rz * nz;
    if (vn >= 0) return;
    const bounce = -vn > 14 ? e : 0;
    const tx = rx - vn * nx,
      ty = ry - vn * ny,
      tz = rz - vn * nz;
    const tl = hypot(tx, ty, tz);
    const k = tl > 0 ? Math.max(0, 1 - (mu * (1 + bounce) * -vn) / tl) : 0;
    b.v[0] = wv[0] + tx * k - bounce * vn * nx;
    b.v[1] = wv[1] + ty * k - bounce * vn * ny;
    b.v[2] = wv[2] + tz * k - bounce * vn * nz;
    if (wv !== still && hypot(wv[0], wv[1], wv[2]) > 2) b.asleep = false;
  }
  function capsule(b, ax, ay, az, bx, by, bz, radius) {
    const dx = bx - ax,
      dy = by - ay,
      dz = bz - az;
    const len = dx * dx + dy * dy + dz * dz;
    const k = clamp(((b.p[0] - ax) * dx + (b.p[1] - ay) * dy + (b.p[2] - az) * dz) / len, 0, 1);
    const px = b.p[0] - (ax + dx * k),
      py = b.p[1] - (ay + dy * k),
      pz = b.p[2] - (az + dz * k);
    const d = hypot(px, py, pz),
      reach = b.r + radius;
    if (d < reach && d > 1e-6) contact(b, px / d, py / d, pz / d, reach - d, undefined, 0.5, 0.2);
  }
  const structure = [];
  for (const x of RAILS) {
    structure.push([x, 0.9, -RAIL_END, x, 0.9, RAIL_END, 0.9]);
    structure.push([x, 0, -RAIL_END, x, hive.pivot + 2, 0, 0.9]);
    structure.push([x, 0, RAIL_END, x, hive.pivot + 2, 0, 0.9]);
  }
  structure.push([RAILS[0], hive.pivot + 2, 0, RAILS[1], hive.pivot + 2, 0, 1.1]);
  function hiveContacts(b) {
    for (const side of ["red", "blue"]) {
      const h = hives[side];
      if (Math.abs(b.p[0] - hiveX[side]) > hive.w + 3) continue;
      for (let cell = 0; cell < 2; cell++) {
        const [lx, ly, lz] = worldToCell(side, h.angle, cell, ...b.p);
        if (Math.abs(lx) > hive.w + 3 || Math.abs(ly) > hive.h + 3 || Math.abs(lz) > hive.d + 3)
          continue;
        for (const [cx, cy, cz, hx, hy, hz] of walls) {
          const qx = clamp(lx - cx, -hx, hx),
            qy = clamp(ly - cy, -hy, hy),
            qz = clamp(lz - cz, -hz, hz);
          let nx = lx - cx - qx,
            ny = ly - cy - qy,
            nz = lz - cz - qz;
          let d = hypot(nx, ny, nz);
          if (d >= b.r) continue;
          if (d < 1e-6) {
            // Centre inside a slab: push out along its thin axis.
            const thin = hx < hy && hx < hz ? 0 : hy < hz ? 1 : 2;
            const sign = Math.sign([lx - cx, ly - cy, lz - cz][thin]) || 1;
            nx = thin === 0 ? sign : 0;
            ny = thin === 1 ? sign : 0;
            nz = thin === 2 ? sign : 0;
            d = 0;
          } else {
            nx /= d;
            ny /= d;
            nz /= d;
          }
          // Normal and contact point back in world coordinates.
          const [, tilt] = cells[cell];
          let [wy, wz] = rotX(ny, nz, tilt);
          [wy, wz] = rotX(wy, wz, h.angle);
          const ry = b.p[1] - hive.pivot,
            rz = b.p[2];
          const wv = [0, -h.rate * rz, h.rate * ry];
          contact(b, nx, wy, wz, b.r - d, wv, 0.35, 0.06);
          if (Math.abs(h.rate) > 0.05) b.asleep = false;
        }
      }
    }
  }
  function robotContacts(b) {
    for (const r of robots) {
      if (b.launcher === r && t < b.clearAt) continue;
      const dx = b.p[0] - r.x,
        dz = b.p[2] - r.z;
      if (dx * dx + dz * dz > 400) continue;
      const [rx, rz] = right(r),
        [fx, fz] = ahead(r);
      const lx = dx * rx + dz * rz,
        lz = dx * fx + dz * fz,
        ly = b.p[1];
      // Intake: the spinning tubes pull in anything in front, low and centred.
      if (
        r.intake &&
        r.held.length + r.feeding.length < 4 &&
        Math.abs(lx) < 7.4 &&
        lz > HALF - 3 &&
        lz < HALF + b.r + 1.6 &&
        ly < b.r + 1.2 &&
        !(b.kind === "nectar" && b.color !== r.side)
      ) {
        b.state = "held";
        b.robot = r;
        b.u = 0.06;
        b.target = 0.62 - 0.085 * (r.held.length + r.feeding.length);
        b.grab = { at: t, from: [...b.p] };
        b.v = [0, 0, 0];
        r.held.push(b);
        claimed.delete(b);
        return;
      }
      const qx = clamp(lx, -HALF, HALF),
        qz = clamp(lz, -HALF, HALF),
        qy = clamp(ly, 0, ROBOT_TOP);
      let nx = lx - qx,
        ny = ly - qy,
        nz = lz - qz;
      let d = hypot(nx, ny, nz);
      if (d >= b.r) continue;
      if (d < 1e-6) {
        // Inside the footprint: push out of the nearest side.
        const out = [HALF - Math.abs(lx), HALF - Math.abs(lz)];
        if (out[0] < out[1]) [nx, nz, d] = [Math.sign(lx) || 1, 0, -out[0]];
        else [nx, nz, d] = [0, Math.sign(lz) || 1, -out[1]];
        ny = 0;
      } else {
        nx /= d;
        ny /= d;
        nz /= d;
      }
      const wx = nx * rx + nz * fx,
        wz = nx * rz + nz * fz;
      const vx = r.vx + r.w * dz,
        vz = r.vz - r.w * dx;
      contact(b, wx, ny, wz, b.r - d, [vx, 0, vz], 0.3, 0.15);
    }
  }
  function flowerCatch(b) {
    for (const stack of stacks) {
      const dx = b.p[0] - stack.x,
        dz = b.p[2] - stack.z,
        d = hypot(dx, dz);
      if (d > 7) continue;
      if (d < 2.6 && b.p[1] < 24 && b.p[1] > 19 && b.v[1] < 0) {
        b.state = "flower";
        b.flower = stack;
        b.drop = { at: t, from: [...b.p] };
        stack.pieces.push(b);
        say("flower", { side: b.color === "yellow" ? null : b.color, kind: b.kind });
        return true;
      }
      // The flower's pipes and rings as a solid column.
      if (b.p[1] < 23) capsule(b, stack.x, 0, stack.z, stack.x, 22, stack.z, 2.9);
    }
    return false;
  }
  const grid = new Map();
  const cellKey = (x, z) => Math.floor(x / 5) * 4096 + Math.floor(z / 5);
  function physics(dt) {
    const free = balls.filter((b) => b.state === "free");
    for (const b of free) {
      if (b.asleep) {
        // A resting ball only needs attention when a robot comes close.
        if (!robots.some((r) => (r.x - b.p[0]) * (r.x - b.p[0]) + (r.z - b.p[2]) * (r.z - b.p[2]) < 484))
          continue;
        b.asleep = false;
        b.still = 0;
      }
      b.v[1] -= G * dt;
      const drag = exp(-0.05 * dt);
      for (let k = 0; k < 3; k++) {
        b.v[k] *= drag;
        b.p[k] += b.v[k] * dt;
      }
      let supported = false;
      if (b.p[1] < b.r) {
        contact(b, 0, 1, 0, b.r - b.p[1], undefined, 0.45, 0.35);
        supported = true;
      }
      // Rolling resistance on foam tiles.
      if (supported) {
        const s = hypot(b.v[0], b.v[2]);
        if (s > 0) {
          const k = Math.max(0, s - (7 + 0.5 * s) * dt) / s;
          b.v[0] *= k;
          b.v[2] *= k;
        }
        b.w[0] = b.v[2] / b.r;
        b.w[1] = 0;
        b.w[2] = -b.v[0] / b.r;
      }
      const edge = 72 - b.r;
      if (b.p[0] > edge) contact(b, -1, 0, 0, b.p[0] - edge, undefined, 0.5, 0.25);
      if (b.p[0] < -edge) contact(b, 1, 0, 0, -edge - b.p[0], undefined, 0.5, 0.25);
      if (b.p[2] > edge) contact(b, 0, 0, -1, b.p[2] - edge, undefined, 0.5, 0.25);
      if (b.p[2] < -edge) contact(b, 0, 0, 1, -edge - b.p[2], undefined, 0.5, 0.25);
      if (Math.abs(b.p[0]) < 40 && Math.abs(b.p[2]) < 40) {
        for (const c of structure) capsule(b, c[0], c[1], c[2], c[3], c[4], c[5], c[6]);
        hiveContacts(b);
      }
      robotContacts(b);
      if (b.state !== "free") continue;
      if (Math.abs(Math.abs(b.p[2]) - 68.5) < 8 && flowerCatch(b)) continue;
      // Robots and posts can pin a ball against the wall, but never push it through.
      b.p[0] = clamp(b.p[0], -edge, edge);
      b.p[2] = clamp(b.p[2], -edge, edge);
      const speed = hypot(b.v[0], b.v[1], b.v[2]);
      if (speed < 1.5 && (supported || b.p[1] < 30)) b.still += dt;
      else b.still = 0;
      // Pieces resting in a still cell or on the floor go to sleep.
      if (b.still > 0.5) {
        b.asleep = true;
        b.v = [0, 0, 0];
      }
    }
    // Ball against ball, from each moving ball through a 5 in. grid.
    const live = balls.filter((b) => b.state === "free");
    grid.clear();
    for (const b of live) {
      const key = cellKey(b.p[0], b.p[2]);
      const list = grid.get(key);
      if (list) list.push(b);
      else grid.set(key, [b]);
    }
    for (const a of live) {
      if (a.asleep) continue;
      const gx = Math.floor(a.p[0] / 5),
        gz = Math.floor(a.p[2] / 5);
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++) {
          const list = grid.get((gx + i) * 4096 + gz + j);
          if (!list) continue;
          for (const b of list) {
            if (b === a || (!b.asleep && b.id < a.id)) continue;
            const dx = b.p[0] - a.p[0],
              dy = b.p[1] - a.p[1],
              dz = b.p[2] - a.p[2];
            const d = hypot(dx, dy, dz),
              reach = a.r + b.r;
            if (d >= reach || d < 1e-6) continue;
            const nx = dx / d,
              ny = dy / d,
              nz = dz / d;
            const ia = a.asleep ? 0 : 1 / a.m,
              ib = b.asleep ? 0 : 1 / b.m;
            const share = (reach - d) / (ia + ib || 1);
            a.p[0] -= nx * share * ia;
            a.p[1] -= ny * share * ia;
            a.p[2] -= nz * share * ia;
            b.p[0] += nx * share * ib;
            b.p[1] += ny * share * ib;
            b.p[2] += nz * share * ib;
            // Never through the floor.
            if (a.p[1] < a.r) a.p[1] = a.r;
            if (b.p[1] < b.r) b.p[1] = b.r;
            const vn = (b.v[0] - a.v[0]) * nx + (b.v[1] - a.v[1]) * ny + (b.v[2] - a.v[2]) * nz;
            if (vn < 0) {
              if (-vn > 6) a.asleep = b.asleep = false;
              const j = (-(1 + (-vn > 10 ? 0.4 : 0)) * vn) / (ia + ib || 1);
              a.v[0] -= nx * j * ia;
              a.v[1] -= ny * j * ia;
              a.v[2] -= nz * j * ia;
              b.v[0] += nx * j * ib;
              b.v[1] += ny * j * ib;
              b.v[2] += nz * j * ib;
            }
          }
        }
    }
    // Free balls spin as they roll or fly.
    for (const b of live) {
      if (b.asleep) continue;
      const [wx, wy, wz] = b.w,
        q = b.q;
      const [x, y, z, w] = q,
        h = dt / 2;
      q[0] = x + h * (wx * w + wy * z - wz * y);
      q[1] = y + h * (wy * w + wz * x - wx * z);
      q[2] = z + h * (wz * w + wx * y - wy * x);
      q[3] = w - h * (wx * x + wy * y + wz * z);
      const n = hypot(q[0], q[1], q[2], q[3]);
      q[0] /= n;
      q[1] /= n;
      q[2] /= n;
      q[3] /= n;
    }
  }

  function heldBalls(dt) {
    for (const r of robots) {
      r.angles[0] += (r.intake ? 11 : 0) * dt;
      r.angles[1] += (r.held.length || r.feeding.length ? 9 : 0) * dt;
      r.angles[2] += r.fly * 21 * dt;
      for (const b of r.held) {
        // Move along the inside of the robot toward the stored position.
        b.u += clamp(b.target - b.u, -0.9 * dt, 0.9 * dt);
      }
      for (const b of [...r.feeding]) {
        const age = t - b.feed.start;
        b.u = b.feed.from + (1 - b.feed.from) * smooth(age / 0.28);
        if (age < 0.28) continue;
        // Release: full speed along the exit tangent, aimed at the target.
        r.feeding.splice(r.feeding.indexOf(b), 1);
        const p = inside(r, 1, b.kind);
        const [tx, ty, tz] = b.feed.target;
        const dist = hypot(tx - p[0], tz - p[2]);
        const noise = b.feed.flower ? 0.004 : 0.012;
        const speed = (launchSpeed(dist, ty - p[1]) ?? 200) * (1 + (rand() - 0.5) * 2 * noise);
        const e = ELEV;
        const heading = atan2(tz - p[2], tx - p[0]) + (rand() - 0.5) * 2 * noise;
        b.state = "free";
        b.robot = null;
        b.launcher = r;
        b.clearAt = t + 0.35;
        b.asleep = false;
        b.still = 0;
        b.p = p;
        b.v = [
          speed * cos(e) * cos(heading) + r.vx,
          speed * sin(e),
          speed * cos(e) * sin(heading) + r.vz,
        ];
        // Backspin from the flywheel, about the horizontal axis across the shot.
        const spin = 40;
        b.w = [sin(heading) * spin, 0, -cos(heading) * spin];
        say("shot", { robot: r.id, side: r.side, kind: b.kind, flower: b.feed.flower });
      }
    }
  }

  function hivesStep(dt) {
    for (const side of ["red", "blue"]) {
      const h = hives[side];
      if (h.start !== null) {
        const age = t - h.start;
        const prev = h.angle;
        h.angle = swing(h.from, h.to, age);
        h.rate = (h.angle - prev) / dt;
        if (age > 1.1 && !h.scored) {
          h.scored = true;
          h.tips++;
          say("tip", { side, points: 20, count: h.tips });
          if (humanQueue[side].length < 1 && t < ENDGAME) humanQueue[side].push(t + 1.4);
        }
        if (age > 2) {
          h.start = null;
          h.angle = h.to;
          h.rate = 0;
        }
        continue;
      }
      // Weight of slow pieces resting in the raised cell.
      let load = 0;
      for (const b of balls) {
        if (b.state !== "free" || Math.abs(b.p[0] - hiveX[side]) > hive.w) continue;
        const [lx, ly, lz] = worldToCell(side, h.angle, h.up, ...b.p);
        if (
          Math.abs(lx) < hive.w &&
          ly > -hive.h &&
          ly < hive.h &&
          Math.abs(lz) < hive.d &&
          hypot(...b.v) < 25
        )
          load += b.m;
      }
      h.load = load;
      h.heavy = load >= THRESHOLD ? h.heavy + dt : 0;
      if (h.heavy > 0.25) {
        h.start = t;
        h.from = h.angle;
        h.up = 1 - h.up;
        h.to = rest(h.up);
        h.scored = false;
        for (const b of balls)
          if (b.state === "free" && Math.abs(b.p[0] - hiveX[side]) < 16) b.asleep = false;
      }
    }
  }

  // Human players enter one nectar after each tip, then the rest in the last minute.
  const carrying = { red: null, blue: null };
  function humansStep() {
    for (const side of ["red", "blue"]) {
      if (t >= ENDGAME && !humanQueue[side].endgame) {
        humanQueue[side].endgame = true;
        const left = balls.filter((b) => b.state === "rack" && b.rack === side).length;
        for (let i = 0; i < left; i++) humanQueue[side].push(ENDGAME + 1.5 + i * 3.2);
      }
      const job = carrying[side];
      if (!job && humanQueue[side].length && t >= humanQueue[side][0]) {
        humanQueue[side].shift();
        const b = balls.find((x) => x.state === "rack" && x.rack === side);
        if (b) {
          b.state = "human";
          carrying[side] = { ball: b, start: t, from: [...b.p] };
          loadsDone.push({ side, start: +t.toFixed(3), ball: b.id });
        }
      }
      if (job) {
        const age = t - job.start;
        const hand = handPoint(side, age, job.from);
        job.ball.p = hand;
        if (age >= HAND_TIME) {
          const b = job.ball;
          b.state = "free";
          b.asleep = false;
          b.v = [side === "blue" ? -10 : 10, -6, 0];
          b.rack = null;
          carrying[side] = null;
          say("load", { side });
        }
      }
    }
  }

  // ---- Main loop ---------------------------------------------------------
  const frames = Math.round(END * FPS) + 1;
  const B = balls.length,
    R = robots.length;
  const out = {
    fps: FPS,
    frames,
    kinds: balls.map((b) => b.kind),
    colors: balls.map((b) => b.color),
    pos: new Float32Array(frames * B * 3),
    rot: new Float32Array(frames * B * 4),
    robots: new Float32Array(frames * R * 10),
    hives: new Float32Array(frames * 2),
    loads: loadsDone,
    events,
    teams: robots.map((r) => ({ team: r.team, side: r.side })),
  };
  function record(f) {
    for (const b of balls) {
      let p = b.p;
      if (b.state === "held") {
        p = inside(b.robot, b.u, b.kind);
        if (b.grab && t - b.grab.at < 0.2) {
          const k = smooth((t - b.grab.at) / 0.2);
          p = p.map((c, i) => b.grab.from[i] + (c - b.grab.from[i]) * k);
        }
      } else if (b.state === "flower") p = flowerPosition(b);
      out.pos.set(p, (f * B + b.id) * 3);
      out.rot.set(b.q, (f * B + b.id) * 4);
    }
    for (const r of robots)
      out.robots.set(
        [r.x, r.z, r.yaw, ...r.angles.slice(0, 3), ...r.angles.slice(3)],
        (f * R + r.id) * 10,
      );
    out.hives[f * 2] = hives.red.angle;
    out.hives[f * 2 + 1] = hives.blue.angle;
  }
  // Pieces in a flower drop onto the stack below them.
  function flowerPosition(b) {
    const stack = b.flower;
    let height = 0.4;
    for (const other of stack.pieces) {
      if (other === b) break;
      height += other.r * 2;
    }
    const rest = height + b.r;
    if (!b.drop) return [stack.x, rest, stack.z];
    const age = t - b.drop.at;
    const fall = Math.max(rest, b.drop.from[1] - 0.5 * G * age * age);
    const k = smooth(age / 0.15);
    return [
      b.drop.from[0] + (stack.x - b.drop.from[0]) * k,
      fall,
      b.drop.from[2] + (stack.z - b.drop.from[2]) * k,
    ];
  }

  const perFrame = Math.round(1 / FPS / STEP);
  let frame = 0;
  record(0);
  out.ready = 0;
  out.done = false;
  say("phase", { phase: "auto" });
  let parkedAuto = false;
  function advance() {
    for (const r of robots) {
      const paused = t >= AUTO && t < TELEOP;
      if (paused) {
        r.goal = null;
        r.intake = 0;
        continue;
      }
      while (true) {
        if (!r.task) {
          const next = r.plan.next();
          if (next.done) break;
          r.task = next.value;
          r.task.since = t;
          r.segments.push({ t: +t.toFixed(2), task: r.task.name });
        }
        if (!r.task.step(r, STEP)) break;
        r.task.end?.(r);
        r.task = null;
      }
    }
    for (const r of robots) steer(r, STEP);
    heldBalls(STEP);
    physics(STEP);
    hivesStep(STEP);
    humansStep();
    t += STEP;
    if (!parkedAuto && t >= AUTO) {
      parkedAuto = true;
      for (const r of robots)
        if (parked(r)) say("park", { robot: r.id, side: r.side, points: 5, auto: true });
      say("phase", { phase: "break" });
    }
  }
  function parked(r) {
    const [x0, x1, z0, z1] = zones.load[r.side];
    return r.x + HALF > x0 && r.x - HALF < x1 && r.z + HALF > z0 && r.z - HALF < z1;
  }
  // Run in slices so the page stays responsive. Returns true when finished.
  function run(budgetMs = 1e9) {
    const start = Date.now();
    while (frame < frames - 1) {
      for (let i = 0; i < perFrame; i++) {
        const before = t;
        advance();
        if (before < TELEOP && t >= TELEOP) say("phase", { phase: "teleop" });
        if (before < ENDGAME && t >= ENDGAME) say("phase", { phase: "endgame" });
      }
      record(++frame);
      out.ready = frame;
      if (Date.now() - start > budgetMs) return false;
    }
    if (!out.final) finish();
    out.done = true;
    return true;
  }
  function finish() {
    t = END;
    for (const r of robots) if (parked(r)) say("park", { robot: r.id, side: r.side, points: 5 });
    for (const side of ["red", "blue"]) {
      const h = hives[side];
      const count = balls.filter((b) => {
        if (b.state !== "free") return false;
        const [lx, ly, lz] = worldToCell(side, h.angle, h.up, ...b.p);
        return Math.abs(lx) < hive.w && ly > -hive.h && ly < hive.h && Math.abs(lz) < hive.d;
      }).length;
      if (count) say("cell", { side, count, points: 2 * count });
    }
    for (const [i, stack] of stacks.entries()) {
      const nectar = stack.pieces.filter((b) => b.kind === "nectar");
      if (!nectar.length) continue;
      const owner = nectar[nectar.length - 1].color;
      let height = 0.4;
      const scoring = stack.pieces.filter((b) => {
        const y = height + b.r;
        height += 2 * b.r;
        return y > 7 && y < 21.5;
      }).length;
      say("flowerOwned", { side: owner, flower: i, count: scoring, points: 2 * scoring });
      say("bottomNectar", { side: nectar[0].color, flower: i, points: 5 });
    }
    out.final = true;
    out.segments = robots.map((r) => r.segments);
    out.score = scoreAt(out.events, END + 1);
  }
  out.run = run;
  return out;
}

export function scoreAt(events, time) {
  const score = { red: 0, blue: 0, tips: { red: 0, blue: 0 } };
  for (const e of events) {
    if (e.t > time || !e.points || !e.side) continue;
    score[e.side] += e.points;
    if (e.type === "tip") score.tips[e.side]++;
  }
  return score;
}

// The human player's hand: lift the nectar from the rack, carry it to the
// wall, lean over and set it down in the loading zone.
export const HAND_TIME = 2.4;
export function handPoint(side, age, from = null) {
  const { rack, stand, drop } = humans[side];
  const start = from ?? [rack[0], 33.5, rack[1]];
  const lift = [start[0], 44, start[2]];
  const carry = [stand[0] + (drop[0] - stand[0]) * 0.45, 40, stand[1] + (drop[1] - stand[1]) * 0.45];
  const over = [drop[0], 15, drop[1]];
  const keys = [
    [0, start],
    [0.45, lift],
    [1.3, carry],
    [HAND_TIME, over],
  ];
  const i = Math.max(
    0,
    keys.findLastIndex(([k]) => k <= age),
  );
  if (i >= keys.length - 1) return [...over];
  const [t0, a] = keys[i],
    [t1, b] = keys[i + 1];
  const k = smooth((age - t0) / (t1 - t0));
  return a.map((c, j) => c + (b[j] - c) * k);
}
