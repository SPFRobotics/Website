import * as T from "./vendor/three.module.min.js";
import {
  loadRobot,
  gamePiece,
  piecePosition,
  studio,
  radii,
  launchers,
  exitDirection,
  FEED,
  rampPoint,
} from "./cad.js";
import { createFx } from "./tour-fx.js";

const SLIDE = 0.13;
const wheels = ["wheelFrontLeft", "wheelRearLeft", "wheelFrontRight", "wheelRearRight"];
// Camera for each chapter: azimuth, elevation, distance, target, highlighted parts.
export const shots = {
  full: [34, 17, 1.5, [0, 0.2, 0], []],
  wedges: [24, 40, 1.23, [0.025, 0.13, 0.09], ["wedges", "roller", "tubing", "intake"]],
  intake: [58, 7, 0.87, [0.025, 0.12, 0.13], ["roller", "tubing", "intake", "wedges"]],
  transfer: [62, 52, 1.32, [0.015, 0.17, -0.025], ["liftHigh", "liftLow", "liftFront", "transfer"]],
  launcher: [
    -60,
    30,
    1.36,
    [-0.01, 0.18, -0.045],
    ["launcher", "flyA", "flyB", "gatePollen", "gateNectar"],
  ],
  flower: [66, 11, 2.32, [0, 0.25, -0.035], ["flower"]],
  camera: [-65, 26, 0.68, [0, 0.32, -0.08], ["vision"]],
  hubs: [93, 15, 1.04, [0.09, 0.24, -0.045], ["electronics"]],
  drive: [-62, 12, 1.48, [-0.04, 0.15, -0.02], wheels],
  // The last chapter: the whole robot, free to spin, zoom and explore.
  explore: [30, 20, 1.5, [0, 0.2, 0], []],
};
const chapterOf = {
  roller: "intake",
  tubing: "intake",
  intake: "intake",
  wedges: "wedges",
  liftLow: "transfer",
  liftHigh: "transfer",
  liftFront: "transfer",
  transfer: "transfer",
  flyA: "launcher",
  flyB: "launcher",
  launcher: "launcher",
  gatePollen: "launcher",
  gateNectar: "launcher",
  flower: "flower",
  vision: "camera",
  electronics: "hubs",
};
for (const w of wheels) chapterOf[w] = "drive";

// One trip through the robot: seconds against position on the path. The
// path has one control point per step (see cad.js), so step n is at
// u = FEED * n / 10. The ball waits at its gate (step 9) until it opens.
const step = (n) => (FEED * n) / 10;
const route = [
  [0, 0],
  [0.45, step(1)],
  [0.8, step(2)],
  [1.1, step(3)],
  [1.35, step(4)],
  [1.75, step(5)],
  [2.05, step(6)],
  [2.3, step(7)],
  [2.5, step(8)],
  [2.7, step(9)],
  [3.35, step(9)],
  [3.6, step(10)],
  [3.8, 1],
];
const RELEASE = 3.8,
  TRIP = RELEASE + 1.05;
// How far each gate is open, from the time on its ball's trip.
function gateOpen(time) {
  const ease = (t) => t * t * (3 - 2 * t);
  if (time < 3.05 || time > 3.95) return 0;
  if (time < 3.3) return ease((time - 3.05) / 0.25);
  if (time > 3.7) return ease((3.95 - time) / 0.25);
  return 1;
}
// Each chapter replays the part of the trip it explains, on a loop. The
// whole robot shows a pollen and a nectar together; close-ups take turns,
// pollen first. Everything runs a little slower than life.
const SPEED = 0.7;
const FLOWER_PERIOD = 6.6;
const loops = {
  full: { from: 0, to: TRIP, period: 5.4, together: true },
  wedges: { wedge: true, from: 0, to: 1.95, period: 2.6 },
  intake: { from: 0, to: 1.5, period: 2.1 },
  transfer: { from: 1.2, to: 2.75, period: 2.2 },
  launcher: { from: 2.45, to: TRIP, period: 2.8 },
  flower: { flower: true, period: FLOWER_PERIOD },
};
const kinds = ["pollen", "nectar"];
// Monotone cubic through the route keys, so the ball speeds up and slows
// down smoothly instead of switching speed at each key.
const slopes = route.map((_, i) => {
  if (i === 0) return 0;
  if (i === route.length - 1) return (route[i][1] - route[i - 1][1]) / (route[i][0] - route[i - 1][0]);
  const a = (route[i][1] - route[i - 1][1]) / (route[i][0] - route[i - 1][0]);
  const b = (route[i + 1][1] - route[i][1]) / (route[i + 1][0] - route[i][0]);
  return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
});
function along(time) {
  const i = Math.max(
    0,
    route.findLastIndex(([t]) => t <= time),
  );
  if (i >= route.length - 1) return 1;
  const [t0, u0] = route[i],
    [t1, u1] = route[i + 1],
    h = t1 - t0,
    s = (time - t0) / h;
  const s2 = s * s,
    s3 = s2 * s;
  return (
    (2 * s3 - 3 * s2 + 1) * u0 +
    (s3 - 2 * s2 + s) * h * slopes[i] +
    (-2 * s3 + 3 * s2) * u1 +
    (s3 - s2) * h * slopes[i + 1]
  );
}
const V3 = (x, y, z) => new T.Vector3(x, y, z);
// A ball rolling across the floor meets the right-hand wedge and is steered in.
function wedgePath(kind) {
  const r = radii[kind],
    join = piecePosition(0.08, kind);
  return new T.CatmullRomCurve3([
    V3(0.33, r, 0.6),
    V3(0.235, r, 0.39),
    V3(0.15, r, 0.285),
    V3(0.09, join.y, 0.23),
    join,
  ]);
}
function released(kind, seconds) {
  // Slow motion after release: the real exit speed is about 5 m/s.
  const s = seconds * 0.42;
  return piecePosition(1, kind)
    .addScaledVector(exitDirection, 4.6 * s)
    .add(V3(0, -4.9 * s * s, 0));
}
function tripPosition(kind, time) {
  return time <= RELEASE ? piecePosition(along(time), kind) : released(kind, time - RELEASE);
}
// The flower chapter, after the field element: a cage of four green pipes
// on the perimeter wall, pre-loaded with a stack of four pollen. The robot
// lowers its ramp, drives in until the plate is under the middle ring,
// pulls the bottom ball out, and the stack drops by one each time. Then it
// backs out and raises the ramp. Times in seconds of the loop.
const FLOWER = {
  period: FLOWER_PERIOD,
  lower: [0.25, 1.05],
  drive: [1.05, 2.05],
  pull: 2.15,
  // One ball leaves every gap; each takes travel to reach the intake.
  gap: 0.42,
  travel: 0.75,
  back: [4.45, 5.25],
  raise: [5.15, 5.95],
  refill: [6.0, 6.45],
  // Where the robot starts, behind its spot at the flower.
  away: -0.3,
  // The flower's centre, in robot coordinates once driven in.
  at: new T.Vector3(-0.05, 0, 0.36),
  balls: 4,
};
const smooth = (x) => {
  x = Math.min(1, Math.max(0, x));
  return x * x * (3 - 2 * x);
};
const span = (t, [a, b]) => smooth((t - a) / (b - a));
function rampAt(t) {
  return t < FLOWER.raise[0] ? span(t, FLOWER.lower) : 1 - span(t, FLOWER.raise);
}
function driveAt(t) {
  return t < FLOWER.back[0] ? span(t, FLOWER.drive) : 1 - span(t, FLOWER.back);
}
// From the bottom of the flower, up onto the plate, across it and into the
// intake.
const pullPaths = {};
function pullPath(kind) {
  if (pullPaths[kind]) return pullPaths[kind];
  const r = radii[kind],
    x = FLOWER.at.x,
    tip = rampPoint(1, kind).setX(x),
    near = rampPoint(0.1, kind).setX(x);
  const points = [
    V3(x, r + 0.001, FLOWER.at.z),
    V3(x, (r + tip.y) / 2, (FLOWER.at.z + tip.z) / 2 + 0.004),
    tip,
    near,
    piecePosition(step(2), kind),
    piecePosition(step(3), kind),
  ];
  return (pullPaths[kind] = new T.CatmullRomCurve3(points, false, "centripetal"));
}
// Where each pollen in the flower is at time t, in robot coordinates, and
// how visible it is. Ball 0 is the bottom one.
function flowerBall(i, t) {
  const r = radii.pollen,
    leave = FLOWER.pull + i * FLOWER.gap;
  if (t >= leave) {
    const f = (t - leave) / FLOWER.travel;
    if (f > 1.35) return null;
    // Slow at first while it is pried loose, then quick into the intake.
    const u = Math.min(1, f) ** 1.25;
    return { position: pullPath("pollen").getPointAt(u), fade: Math.min(1, (1.35 - f) / 0.3) };
  }
  // Each ball below that has left lets this one fall by a ball, under gravity.
  let level = i;
  for (let j = 0; j < i; j++) {
    const fall = (t - FLOWER.pull - j * FLOWER.gap - 0.12) / 0.16;
    level -= Math.min(1, Math.max(0, fall)) ** 2;
  }
  const refill = t > FLOWER.refill[0] ? span(t, FLOWER.refill) : 1;
  const position = V3(FLOWER.at.x, r + 0.001 + 2 * r * level, FLOWER.at.z);
  // Refilled from the top: the new stack drops in as it fades in.
  position.y += (1 - refill) * 0.08;
  return { position, fade: t > FLOWER.refill[0] ? refill : 1 };
}

// The flower: an original model built from the field element's published
// measurements (in metres).
function flowerModel() {
  const group = new T.Group();
  const black = new T.MeshStandardMaterial({ color: "#1b1d24", roughness: 0.7 }),
    green = new T.MeshStandardMaterial({ color: "#3fbf4f", roughness: 0.45 }),
    metal = new T.MeshStandardMaterial({ color: "#b9bfca", roughness: 0.35, metalness: 0.6 }),
    wall = new T.MeshStandardMaterial({
      color: "#8e96a8",
      roughness: 0.6,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
  // A flat ring from inner to outer radius, bottom at y.
  const ring = (inner, outer, height, y) => {
    const shape = [
      new T.Vector2(inner, 0),
      new T.Vector2(outer, 0),
      new T.Vector2(outer, height),
      new T.Vector2(inner, height),
      new T.Vector2(inner, 0),
    ];
    const mesh = new T.Mesh(new T.LatheGeometry(shape, 48), black);
    mesh.position.y = y;
    return mesh;
  };
  const middle = 0.1,
    top = 0.546;
  // Lower ring: a plate on the tiles with a hole the bottom ball sits in.
  group.add(ring(0.0355, 0.07, 0.01, 0));
  group.add(ring(0.05, 0.064, 0.012, middle - 0.006));
  group.add(ring(0.05, 0.064, 0.012, top - 0.012));
  // Four green pipes make the cage between the middle and upper rings.
  const pipe = new T.CylinderGeometry(0.011, 0.011, top - middle, 16);
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2,
      mesh = new T.Mesh(pipe, green);
    mesh.position.set(Math.cos(a) * 0.057, (top + middle) / 2, Math.sin(a) * 0.057);
    group.add(mesh);
  }
  // The square post on the wall side, from the lower ring to the middle.
  const post = new T.Mesh(new T.BoxGeometry(0.025, middle, 0.025), metal);
  post.position.set(0, middle / 2, 0.075);
  // The backstop guide on top, toward the wall.
  const guide = new T.Mesh(
    new T.CylinderGeometry(0.064, 0.064, 0.032, 32, 1, true, -Math.PI / 2, Math.PI),
    new T.MeshStandardMaterial({ color: "#1b1d24", roughness: 0.7, side: T.DoubleSide }),
  );
  guide.position.y = top + 0.016;
  // A stretch of the perimeter wall behind it.
  const panel = new T.Mesh(new T.BoxGeometry(0.7, 0.31, 0.012), wall);
  panel.position.set(0, 0.155, 0.1);
  group.add(post, guide, panel);
  group.traverse((m) => {
    if (m.isMesh && m !== panel) m.castShadow = m.receiveShadow = true;
  });
  group.visible = false;
  return group;
}

function floor(light) {
  const group = new T.Group();
  const catcher = new T.Mesh(
    new T.PlaneGeometry(4, 4),
    new T.ShadowMaterial({ color: "#02041c", opacity: 0.34 }),
  );
  catcher.rotation.x = -Math.PI / 2;
  catcher.receiveShadow = true;
  const grid = new T.Mesh(
    new T.PlaneGeometry(4, 4),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader:
        `varying vec2 p;
        varying vec4 clip;
        void main() {
          p = position.xy;
          clip = projectionMatrix * modelViewMatrix * vec4(position, 1.);
          gl_Position = clip;
        }`,
      fragmentShader: `varying vec2 p;
        varying vec4 clip;
        float lines(float size, float width) {
          vec2 g = abs(fract(p / size - .5) - .5) / fwidth(p / size);
          return 1. - min(min(g.x, g.y) / width, 1.);
        }
        void main() {
          float fade = 1. - smoothstep(.35, 1.45, length(p));
          // Only the floor grid softens at the canvas edges.
          vec2 edge = abs(clip.xy / clip.w);
          fade *= 1. - smoothstep(.72, 1., max(edge.x, edge.y));
          float a = max(lines(.1, 1.) * .16, lines(.6, 1.6) * .42) * fade;
          gl_FragColor = vec4(.62, .7, 1., a);
        }`,
    }),
  );
  grid.rotation.x = -Math.PI / 2;
  grid.position.y = 0.0005;
  const blob = new T.Mesh(
    new T.PlaneGeometry(0.86, 0.8),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader:
        "varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader:
        "varying vec2 v; void main(){ gl_FragColor = vec4(.01, .01, .06, .62 * (1. - smoothstep(.1, .5, length(v - .5)))); }",
    }),
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.001;
  if (!light) group.add(grid, catcher);
  group.add(blob);
  return { group, blob };
}

function ball(kind) {
  const mesh = gamePiece(kind, true);
  mesh.castShadow = true;
  mesh.material.transparent = true;
  // Where the ball is hidden by the robot, draw a tinted silhouette instead.
  const ghost = new T.Mesh(
    mesh.geometry,
    new T.MeshBasicMaterial({
      color: kind === "pollen" ? "#ffd84a" : "#7fb0ff",
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      depthFunc: T.GreaterDepth,
    }),
  );
  ghost.renderOrder = 4;
  mesh.add(ghost);
  mesh.visible = false;
  mesh.userData.last = null;
  return mesh;
}

export async function createViewer(stage, url, { calm, onFailure, onPick, label }) {
  const light = window.RR_LIGHT;
  const renderer = new T.WebGLRenderer({
    alpha: true,
    antialias: !light,
    powerPreference: light ? "low-power" : "default",
  });
  renderer.shadowMap.enabled = !light;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute("role", "img");
  canvas.setAttribute(
    "aria-label",
    "Team 17670 robot. Yellow dashes trace pollen shots and blue dashes trace nectar shots. Drag or use the arrow keys to rotate. Select a part to learn about it.",
  );
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(32, 1, 0.01, 10);
  const robot = await loadRobot(url, { flex: true, marks: true });
  scene.add(robot.model);
  studio(renderer, scene, 0.72);
  scene.add(new T.HemisphereLight("#ffffff", "#6573b6", 0.85));
  const key = new T.DirectionalLight("#fff3df", 2.3);
  key.position.set(1.1, 2.6, 1.7);
  key.castShadow = !light;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, {
    left: -0.5,
    right: 0.5,
    top: 0.5,
    bottom: -0.5,
    near: 0.5,
    far: 6,
  });
  key.shadow.normalBias = 0.0015;
  key.shadow.bias = -0.0002;
  key.shadow.radius = 4;
  const rim = new T.DirectionalLight("#9fbcff", 2.6);
  rim.position.set(-2, 1.2, -2.2);
  const fill = new T.DirectionalLight("#ffffff", 0.55);
  fill.position.set(-1.5, 0.6, 2);
  scene.add(key, rim, fill);
  const ground = floor(light);
  scene.add(ground.group);

  const balls = { pollen: ball("pollen"), nectar: ball("nectar") };
  scene.add(balls.pollen, balls.nectar);
  const flower = flowerModel(),
    stack = Array.from({ length: FLOWER.balls }, () => ball("pollen"));
  scene.add(flower, ...stack);
  // A dashed route for each piece: they share the intake and the lift,
  // then split to their own launchers.
  const routes = kinds.map((kind) => {
    const points = [];
    for (let i = 0; i <= 160; i++) points.push(piecePosition(i / 160, kind));
    const release = points.length - 1;
    for (let i = 1; i <= 24; i++) points.push(released(kind, i * 0.05));
    const line = new T.Line(
      new T.BufferGeometry().setFromPoints(points),
      new T.LineDashedMaterial({
        color: kind === "pollen" ? "#ffd65a" : "#8fb6ff",
        dashSize: 0.012,
        gapSize: 0.009,
        transparent: true,
        opacity: 0,
        depthTest: false,
        depthWrite: false,
      }),
    );
    line.computeLineDistances();
    line.renderOrder = 2;
    scene.add(line);
    return { kind, line, release };
  });

  let chapter = "full",
    chosen = [],
    playing = true,
    visible = false,
    pending = 0,
    stamp = 0,
    clock = 0,
    chapterTime = 0,
    lastTouch = -1e9,
    zoomed = false;
  const mech = { intake: 0, lift: 0, fly: 0, wheels: [0, 0, 0, 0] };
  let ramp = 0,
    rampLevel = 0,
    drive = 1;
  // The sphere around the CAD bounds fits from every orbit angle. Use the
  // shorter canvas dimension for the field of view, leaving a gutter for labels.
  const bounds = new T.Box3().setFromObject(robot.model, true).getBoundingSphere(new T.Sphere());
  const halfAngle = T.MathUtils.degToRad(cam.fov / 2) * 0.88;
  const fit = Math.max(shots.full[2], bounds.radius / Math.sin(halfAngle));
  const target = bounds.center.clone(),
    desired = target.clone();
  let [theta, phi] = shots.full;
  let radius = fit;
  let az = theta,
    el = phi,
    distance = radius,
    spinVelocity = 0;
  const fx = createFx({ scene, renderer, robot, cam, stage, light, routes });
  fx.setChapter(chapter);
  let size = [1, 1],
    flight = null,
    kick = 0;
  // Mouse position over the stage, for a little parallax.
  const look = { x: 0, y: 0, sx: 0, sy: 0 };

  // Rolling: turn each ball by the distance it moved, about the axis
  // perpendicular to its motion and the surface it is pressed against.
  const axis = new T.Vector3(),
    step = new T.Quaternion(),
    contact = new T.Vector3(),
    move = new T.Vector3();
  function roll(mesh, kind, position, surface) {
    const last = mesh.userData.last;
    if (last) {
      move.subVectors(position, last);
      const d = move.length();
      if (d > 1e-6 && d < 0.05) {
        axis.crossVectors(surface, move).normalize();
        step.setFromAxisAngle(axis, d / radii[kind]);
        mesh.quaternion.premultiply(step);
      }
    }
    mesh.userData.last = (last ?? new T.Vector3()).copy(position);
    mesh.position.copy(position);
  }
  function surfaceAt(u, kind, position) {
    // Everything before the launcher rolls on a floor.
    if (u < FEED) return contact.set(0, 1, 0);
    const l = launchers[kind];
    return contact.set(l.x - position.x, l.y - position.y, 0).normalize();
  }
  const wedgeCurves = { pollen: wedgePath("pollen"), nectar: wedgePath("nectar") };
  // A ball keeps its round shape: it fades rather than shrinks.
  function show(mesh, fade) {
    mesh.visible = fade > 0.02;
    mesh.userData.fade = fade;
    mesh.material.opacity = fade;
    mesh.children[0].material.opacity = 0.55 * fade;
  }
  function hide(mesh) {
    mesh.visible = false;
    mesh.userData.last = mesh.userData.time = null;
  }
  const open = { pollen: 0, nectar: 0 };
  function placeBalls() {
    const loop = loops[chapter];
    open.pollen = open.nectar = 0;
    flower.visible = !!loop?.flower;
    if (loop?.flower) {
      // Calm: a still frame, driven in with the bottom ball partway out.
      const t = calm() ? FLOWER.pull + 0.3 : chapterTime % loop.period;
      ramp = rampAt(t);
      drive = driveAt(t);
      const offset = (1 - drive) * FLOWER.away;
      flower.position.copy(FLOWER.at);
      for (const mesh of Object.values(balls)) hide(mesh);
      stack.forEach((mesh, i) => {
        const where = flowerBall(i, t);
        if (!where) return hide(mesh);
        // Balls still in the flower stay put while the robot moves.
        const pulled = t >= FLOWER.pull + i * FLOWER.gap;
        if (pulled) where.position.z += offset;
        show(mesh, where.fade);
        roll(mesh, "pollen", where.position, contact.set(0, 1, 0));
      });
      return;
    }
    for (const mesh of stack) hide(mesh);
    ramp = 0;
    drive = 1;
    for (const kind of kinds) {
      const mesh = balls[kind];
      if (!loop) {
        hide(mesh);
        continue;
      }
      const span = loop.to - loop.from;
      // Together: nectar half a period behind. Taking turns: nectar runs
      // in every other cycle.
      const cycle = loop.together ? loop.period : loop.period * 2;
      const delay = kind === "pollen" ? 0 : loop.period / (loop.together ? 2 : 1);
      // Calm: a still frame with both pieces partway along their routes.
      const local = calm()
        ? span * (kind === "pollen" ? 0.5 : 0.78)
        : chapterTime < delay
          ? -1
          : (chapterTime - delay) % cycle;
      if (local < 0 || local > span) {
        hide(mesh);
        continue;
      }
      let position,
        u = 0;
      // Fade in and out at the ends of the loop; the ball keeps its size.
      const fade = Math.min(1, local / 0.18, (span - local) / 0.18 + (loop.to >= TRIP ? 1 : 0));
      if (loop.wedge) {
        if (local < 1.15) position = wedgeCurves[kind].getPointAt(local / 1.15);
        else {
          u = 0.08 + ((local - 1.15) / 0.8) * 0.2;
          position = piecePosition(u, kind);
        }
      } else {
        const time = loop.from + local;
        u = time <= RELEASE ? along(time) : 1.1;
        position = tripPosition(kind, time);
        open[kind] = calm() ? 0 : gateOpen(time);
        // The moment a ball leaves its flywheel: flash and a small jolt.
        const before = mesh.userData.time;
        mesh.userData.time = time;
        if (!calm() && before != null && before < RELEASE && time >= RELEASE) {
          fx.launch(kind, piecePosition(1, kind));
          kick = 1;
        }
      }
      show(mesh, fade);
      roll(mesh, kind, position, surfaceAt(u, kind, position));
    }
  }

  function animate(dt) {
    const still = calm();
    if (!still && playing) {
      chapterTime += dt * SPEED;
      mech.intake += 8 * dt;
      mech.lift += 7.5 * dt;
      mech.fly += 17 * dt;
    }
    // Drive: slide sideways and back. Mecanum wheels turn in opposite pairs.
    let slide = 0;
    if (chapter === "drive" && !still)
      slide = SLIDE * Math.sin(chapterTime * 1.25) * Math.min(1, chapterTime / 0.8);
    const w = (slide - robot.model.position.x) / 0.052;
    robot.model.position.x = ground.blob.position.x = slide;
    mech.wheels[0] += w;
    mech.wheels[3] += w;
    mech.wheels[1] -= w;
    mech.wheels[2] -= w;
    placeBalls();
    // Flower: drive in and back out. Elsewhere, ease back to the centre.
    const z = robot.model.position.z,
      goal = (1 - drive) * FLOWER.away,
      next = chapter === "flower" || still ? goal : z + (goal - z) * (1 - Math.exp(-dt * 6));
    robot.model.position.z = ground.blob.position.z = next;
    for (let i = 0; i < 4; i++) mech.wheels[i] += (next - z) / 0.052;
    robot.drive(mech);
    // The ramp's two servos ease it toward the wanted angle.
    rampLevel = still ? ramp : rampLevel + (ramp - rampLevel) * (1 - Math.exp(-dt * 10));
    robot.setRamp(rampLevel);
    robot.setGates(open);
    const spheres = [];
    for (const kind of kinds) {
      const mesh = balls[kind];
      // The ball dropped from the ramp passes over the intake: keep the
      // tubes from reaching for it.
      if (mesh.visible && chapter !== "flower")
        spheres.push({
          x: mesh.position.x,
          y: mesh.position.y,
          z: mesh.position.z,
          r: radii[kind],
        });
    }
    robot.flex(spheres, dt);
    // Route lines fade in and out with their chapters.
    const shown = ["full", "intake", "transfer", "launcher"].includes(chapter) ? 0.9 : 0;
    let fading = false;
    for (const { line } of routes) {
      const m = line.material;
      m.opacity = still ? shown : m.opacity + (shown - m.opacity) * (1 - Math.exp(-dt * 6));
      if (Math.abs(m.opacity - shown) < 0.01) m.opacity = shown;
      else fading = true;
      line.visible = m.opacity > 0;
    }
    const busy = fx.update(dt, still, balls, ...size);
    // True while anything is still fading, so rendering continues when calm.
    return robot.fade(still ? Infinity : dt) || fading || busy;
  }

  function request() {
    if (visible && !pending) pending = requestAnimationFrame(render);
  }
  // Rest: after a while with nobody scrolling or pointing at the robot, stop
  // drawing frames until they come back.
  const REST = light ? 12 : 25;
  let lastActive = 0,
    resting = false;
  function wake() {
    lastActive = clock;
    if (resting) {
      resting = false;
      stamp = 0;
    }
    request();
  }
  // Quality: start at up to 1.5 pixels per CSS pixel, and drop to 1 if frames
  // come slowly, so slower computers stay smooth.
  let quality = light ? 1 : 1.5,
    slowFrames = 0,
    frames = 0;
  function measure(dt) {
    if (quality <= 1 || ++frames < 30) return;
    slowFrames = dt > 0.028 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
    if (slowFrames > 40) {
      quality = 1;
      resize();
    }
  }
  function render(now) {
    pending = 0;
    if (!visible) return;
    // Limit GPU work on high-refresh touch screens, including during a drag.
    if (stamp && now - stamp < 1000 / (light ? 30 : 60) - 1) return request();
    const dt = stamp ? Math.min(0.05, (now - stamp) / 1000) : 1 / 60;
    stamp = now;
    const still = calm();
    clock += dt;
    if (!still && !pointers.size && Math.abs(spinVelocity) > 0.5) {
      az += spinVelocity * dt;
      spinVelocity *= Math.exp(-dt * 3.2);
    }
    // The whole robot turns slowly until someone takes over.
    if (playing && !still && !pointers.size && clock - lastTouch > 4)
      az += ({ full: 5, explore: 7 }[chapter] ?? 0) * dt;
    // Between chapters the camera flies on an arc: it eases out, rises and
    // pulls back a little mid-way, then settles on the new part.
    let lift = 0,
      push = 0;
    if (flight && !still && !grab) {
      flight.t += dt / flight.length;
      const p = Math.min(1, flight.t),
        e = p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2,
        arc = Math.sin(Math.PI * e);
      const [t0, p0, r0, g0] = flight.from;
      theta = t0 + (az - t0) * e;
      phi = p0 + (el - p0) * e;
      radius = r0 + (distance - r0) * e;
      target.lerpVectors(g0, desired, e);
      lift = arc * flight.lift;
      push = arc * flight.push;
      if (p >= 1) flight = null;
    } else {
      flight = null;
      const k = still ? 1 : 1 - Math.exp(-dt * 7);
      theta += k * (az - theta);
      phi += k * (el - phi);
      radius += k * (distance - radius);
      target.lerp(desired, k);
    }
    const ease = still ? 1 : 1 - Math.exp(-dt * 2.5);
    look.sx += ((still ? 0 : look.x) - look.sx) * ease;
    look.sy += ((still ? 0 : look.y) - look.sy) * ease;
    kick *= Math.exp(-dt * 9);
    const moving =
      Math.abs(az - theta) +
        Math.abs(el - phi) +
        Math.abs(radius - distance) * 50 +
        target.distanceTo(desired) * 80 >
      0.015;
    cam.position
      .setFromSphericalCoords(
        (radius / Math.min(cam.aspect, 1)) * (1 + push - 0.018 * kick),
        T.MathUtils.degToRad(90 - Math.min(86, phi + lift - look.sy * 3)),
        T.MathUtils.degToRad(theta - look.sx * 5),
      )
      .add(target);
    cam.lookAt(target);
    const fading = animate(dt);
    renderer.render(scene, cam);
    measure(dt);
    resting = !still && !moving && !fading && !pointers.size && clock - lastActive > REST;
    if (!resting && ((!still && playing) || moving || fading || flight)) request();
  }

  // Start a flight from where the camera is now to az, el and distance.
  function fly(length) {
    const span =
      Math.abs(az - theta) +
      Math.abs(el - phi) +
      Math.abs(distance - radius) * 60 +
      target.distanceTo(desired) * 150;
    flight =
      calm() || span < 4
        ? null
        : {
            from: [theta, phi, radius, target.clone()],
            t: 0,
            length: length ?? 1.05 + Math.min(0.75, span / 160),
            lift: Math.min(16, span * 0.12),
            push: Math.min(0.25, span / 300),
          };
  }
  function fitRobot() {
    desired.copy(bounds.center);
    distance = fit;
    if (chapter === "flower") {
      desired.z += FLOWER.away / 2;
      distance += Math.abs(FLOWER.away) / (2 * Math.sin(halfAngle));
    }
    if (chapter === "drive") distance += SLIDE / Math.sin(halfAngle);
  }
  function frame(length) {
    const shot = shots[chapter];
    // Take the short way round, however far the robot has been spun.
    az = shot[0] + 360 * Math.round((theta - shot[0]) / 360);
    [, el, distance] = shot;
    zoomed = false;
    if (chapter === "full" || chapter === "explore") fitRobot();
    else desired.fromArray(shot[3]);
    spinVelocity = 0;
    fly(length);
    request();
  }
  function setChapter(id) {
    if (id === chapter) return;
    wake();
    chapter = id;
    chapterTime = 0;
    chosen = [];
    robot.isolate(shots[id][4], !calm());
    fx.setChapter(id);
    tip.hidden = true;
    stage.classList.toggle("exploring", id === "explore");
    if (id === "explore") hint.hidden = false;
    for (const kind of kinds) balls[kind].userData.last = null;
    frame();
  }
  function resume() {
    playing = true;
    wake();
  }
  function pause() {
    playing = false;
    request();
  }

  // Pointer input: drag to turn (with momentum), pinch or buttons to zoom,
  // hover to preview a part, click a part to open its chapter.
  const hint = stage.querySelector(".hint");
  const tip = document.createElement("span");
  tip.className = "pick-tip";
  tip.hidden = true;
  stage.append(tip);
  const pointers = new Map();
  let grab = null,
    pinch = null,
    moved = 0,
    lastPick = 0,
    picked = null;
  const ray = new T.Raycaster(),
    ndc = new T.Vector2();
  function pick(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, cam);
    const hit = ray.intersectObjects(robot.pickable, false)[0];
    return hit ? (chapterOf[hit.object.userData.part] ?? null) : null;
  }
  function showTip(id, e) {
    const r = stage.getBoundingClientRect();
    tip.textContent = label(id);
    tip.style.left = T.MathUtils.clamp(e.clientX - r.left, 0, r.width - tip.offsetWidth - 20) + "px";
    tip.style.top = Math.max(e.clientY - r.top, tip.offsetHeight * 1.3 + 4) + "px";
  }
  function preview(id, e) {
    picked = id;
    robot.hover(id ? shots[id][4] : []);
    canvas.style.cursor = id ? "pointer" : "";
    // A part chosen while exploring keeps its label until another is chosen.
    if (!id && chosen.length) return request();
    tip.hidden = !id;
    if (id) showTip(id, e);
    request();
  }
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    lastTouch = clock;
    moved = 0;
    spinVelocity = 0;
    flight = null;
    hint.hidden = true;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { gap: Math.hypot(a.x - b.x, a.y - b.y), distance };
      grab = null;
    } else grab = { x: e.clientX, y: e.clientY, az, el, t: performance.now(), vx: 0 };
  };
  canvas.onpointermove = (e) => {
    if (!pointers.has(e.pointerId)) {
      if (e.pointerType === "mouse" && performance.now() - lastPick > 90) {
        lastPick = performance.now();
        preview(pick(e), e);
      }
      return;
    }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    lastTouch = clock;
    if (pinch && pointers.size === 2) {
      zoomed = true;
      const [a, b] = [...pointers.values()];
      distance = T.MathUtils.clamp(
        (pinch.distance * pinch.gap) / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)),
        0.25,
        3,
      );
      request();
      return;
    }
    if (!grab) return;
    const next = grab.az + (grab.x - e.clientX) * 0.45;
    const now = performance.now();
    grab.vx = (next - az) / Math.max(0.008, (now - grab.t) / 1000);
    grab.t = now;
    moved = Math.max(moved, Math.abs(grab.x - e.clientX) + Math.abs(e.clientY - grab.y));
    // Return to a whole-robot orbit on drag, preserving deliberate zoom.
    if (moved >= 6 && !zoomed) fitRobot();
    az = next;
    el = T.MathUtils.clamp(grab.el + (e.clientY - grab.y) * 0.38, 0, 86);
    if (picked) preview(null, e);
    request();
  };
  canvas.onpointerup = (e) => {
    if (grab && moved < 6) {
      const id = pick(e);
      if (chapter === "explore") {
        // Exploring: light up the part where it is instead of leaving.
        chosen = id && chosen !== shots[id][4] ? shots[id][4] : [];
        robot.isolate(chosen, !calm());
        tip.hidden = !chosen.length;
        if (chosen.length) showTip(id, e);
        request();
      } else if (id) onPick(id);
    } else if (grab && performance.now() - grab.t < 90)
      spinVelocity = T.MathUtils.clamp(grab.vx, -400, 400);
  };
  canvas.onlostpointercapture = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (!pointers.size) grab = null;
    request();
  };
  canvas.onpointerleave = (e) => {
    if (!pointers.size) preview(null, e);
  };
  canvas.onkeydown = (e) => {
    const turn = { ArrowLeft: -12, ArrowRight: 12 }[e.key];
    const tilt = { ArrowUp: 8, ArrowDown: -8 }[e.key];
    if (!turn && !tilt) return;
    e.preventDefault();
    lastTouch = clock;
    if (!zoomed) fitRobot();
    az += turn || 0;
    el = T.MathUtils.clamp(el + (tilt || 0), 0, 86);
    request();
  };
  stage.querySelectorAll("[data-zoom]").forEach(
    (button) =>
      (button.onclick = () => {
        const factor = +button.dataset.zoom;
        lastTouch = clock;
        if (!factor) return frame();
        zoomed = true;
        distance = T.MathUtils.clamp(distance * factor, 0.25, 3);
        request();
      }),
  );
  function resize() {
    const w = stage.clientWidth,
      h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(quality, devicePixelRatio));
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    size = [w, h];
    fx.resize(w, h);
    request();
  }
  canvas.addEventListener("webglcontextlost", onFailure, { once: true });
  stage.querySelector(".poster").replaceWith(canvas);
  stage.querySelector(".tools").hidden = hint.hidden = false;
  new ResizeObserver(resize).observe(stage);
  resize();
  stage.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    const r = stage.getBoundingClientRect();
    look.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    look.y = ((e.clientY - r.top) / r.height) * 2 - 1;
    wake();
  });
  stage.addEventListener("pointerdown", wake);
  addEventListener("scroll", () => visible && resting && wake(), { passive: true });
  stage.addEventListener("wheel", wake, { passive: true });
  canvas.addEventListener("keydown", wake);
  stage.addEventListener("pointerleave", () => (look.x = look.y = 0));
  return {
    setChapter,
    resume,
    pause,
    reset: frame,
    get playing() {
      return playing;
    },
    setVisible(v) {
      visible = v;
      stamp = 0;
      if (v) wake();
    },
  };
}
