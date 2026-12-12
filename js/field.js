import * as T from "./vendor/three.module.min.js";
import { V, buildArena } from "./arena.js";
import { studio, loadRobot, piecePosition, gamePiece, radii } from "./cad.js";
import {
  loads,
  tips,
  redTips,
  robotPose,
  hiveAngle,
  unit,
  smooth,
  angleLimit,
  AUTO,
  TELEOP,
} from "./match.js";

const inches = 1 / 0.0254;
const gravity = 386.1; // inches/s²
const airTime = 0.85;
const up = new T.Vector3(0, 1, 0);
const axle = new T.Vector3(1, 0, 0);
const fixedSlots = [
  [-6, -2],
  [0, -2],
  [6, -2],
  [-3, 2],
  [3, 2],
];

function worldPoint(pose, point) {
  return point.multiplyScalar(inches).applyAxisAngle(up, pose.yaw).add(V(pose.x, pose.y));
}
function pickupPoint(load, piece) {
  const p = piecePosition(0, piece.kind);
  p.x = piece.offset / inches;
  p.y = radii[piece.kind];
  return worldPoint({ ...load, yaw: load.face }, p);
}

// Transform a ball in a basket from local coordinates to world coordinates.
// Use the same arm and tilt as the visible model, including while it tips.
function basketPoint(x, side, angle, slot, height, roll = 0) {
  const [dx, dz] = fixedSlots[slot];
  const origin = V(x, 72, 43.95);
  const arm = new T.Vector3(0, 0, -side * 17);
  const seat = new T.Vector3(dx, height, T.MathUtils.lerp(dz, -side * 4.1, roll));
  seat.applyAxisAngle(axle, -side * angleLimit);
  return seat.add(arm).applyAxisAngle(axle, angle).add(origin);
}

// Sum ballistic motion between contacts. Subsequent hops lose energy.
function bounce(height, t, restitution) {
  if (t <= 0) return height;
  const impact = Math.sqrt((2 * height) / gravity);
  if (t < impact) return height - (gravity * t * t) / 2;
  t -= impact;
  let velocity = gravity * impact * restitution;
  while (velocity > 2) {
    if (t < (2 * velocity) / gravity) return velocity * t - (gravity * t * t) / 2;
    t -= (2 * velocity) / gravity;
    velocity *= restitution;
  }
  return 0;
}

function afterRelease(t, shot) {
  const { start, launch, side, slot, tip, r, x, schedule } = shot;
  const age = t - launch;
  if (age < airTime) {
    const u = unit(age / airTime);
    const rim = basketPoint(x, side, side * angleLimit, slot, 7 + r);
    const point = start.clone().lerp(rim, u);
    point.y += 0.5 * gravity * age * (airTime - age);
    return point;
  }
  // Pieces roll along the low wall before crossing the open rim.
  const spill = t - tip - 1.38 - slot * 0.045;
  if (spill < 0) {
    const drop = age - airTime;
    // A short compression and rebound after the ball clears the lip.
    const height = -7 + r + bounce(14, drop * 2.1, 0.27);
    const roll = unit((spill + 0.86) / 0.86);
    return basketPoint(
      x,
      side,
      hiveAngle(t, schedule),
      slot,
      height + 14 * roll * roll,
      smooth(roll * 2),
    );
  }
  const exit = basketPoint(x, side, hiveAngle(t - spill, schedule), slot, 7 + r, 1);
  const range = 1 - Math.exp(-1.6 * spill);
  exit.y = r + bounce(exit.y - r, spill, 0.39);
  exit.z -= side * (15 + 3 * slot) * range;
  exit.x += (slot - 2) * range * (x === 83 ? 4 : 3);
  return exit;
}

function blueShot(load, piece) {
  const { kind, launch, slot } = piece;
  const start = worldPoint(robotPose(launch), piecePosition(1, kind));
  return {
    start,
    launch,
    slot,
    side: load.side,
    tip: load.tip,
    x: 83,
    schedule: tips,
    r: radii[kind] * inches,
  };
}
function blueBall(t, load, piece, shot, hand, pose, releasePoint) {
  const { launch, kind, offset } = piece;
  const { pickup, release } = load;
  if (t >= launch) return afterRelease(t, shot);
  if (t < pickup) {
    const target = pickupPoint(load, piece);
    if (kind !== "nectar") return target;
    if (t <= release) return hand;
    // At release the blue player's hand is over the loading zone.
    const age = t - release;
    const point = releasePoint.clone();
    point.lerp(target, 1 - Math.exp(-5 * age));
    point.y = shot.r + bounce(releasePoint.y - shot.r, age, 0.32);
    return point;
  }
  const picked = unit((t - pickup) / 0.36);
  const enter = Math.max(pickup + 0.36, launch - 0.84);
  const feed = unit((t - enter) / (launch - enter));
  const inside = piecePosition(0.28 * picked + 0.72 * feed, kind);
  // Keep the balls side by side until the transfer takes one.
  inside.x = T.MathUtils.lerp(offset / inches, inside.x, smooth(feed * 3));
  if (picked < 1) {
    inside.y += (radii[kind] - radii.pollen) * (1 - picked);
  }
  return worldPoint(pose, inside);
}

function addPieces(scene, releasePoint) {
  const prototypes = { pollen: gamePiece("pollen"), nectar: gamePiece("nectar") };
  function make(kind) {
    const m = prototypes[kind].clone();
    m.scale.setScalar(inches);
    m.castShadow = true;
    scene.add(m);
    return m;
  }
  for (const x of [16, 41, 65, 87, 107]) {
    for (const y of [107, 111, 115]) make("pollen").position.copy(V(x, y, 1.4));
  }
  const blue = loads.flatMap((load) =>
    load.pieces.map((piece) => ({
      load,
      piece,
      shot: blueShot(load, piece),
      mesh: make(piece.kind),
    })),
  );
  const red = redTips.flatMap((tip, index) =>
    fixedSlots.map((_, slot) => ({
      start: V(25, 62, 17),
      launch: tip - 1.17 - (4 - slot) * 1.24,
      tip,
      slot,
      side: index ? 1 : -1,
      x: 61,
      schedule: redTips,
      r: 1.4,
      mesh: make("pollen"),
    })),
  );
  const trail = Array.from({ length: 11 }, (_, i) => {
    const dot = new T.Mesh(
      new T.SphereGeometry(0.55 - i * 0.032, 8, 6),
      new T.MeshBasicMaterial({ transparent: true, opacity: 0.81 - i * 0.05 }),
    );
    scene.add(dot);
    return dot;
  });
  return function update(t, hand, pose) {
    for (const dot of trail) dot.visible = false;
    for (const { mesh, load, piece, shot } of blue) {
      const appear = piece.kind === "nectar" ? load.release - 1.2 : load.human ? load.from - 1 : 0;
      // Hide old rolled-out balls once they leave the active scoring area.
      mesh.visible = t >= appear && t < shot.tip + 11;
      if (!mesh.visible) continue;
      mesh.position.copy(blueBall(t, load, piece, shot, hand, pose, releasePoint));
      mesh.rotation.x = Math.min(shot.tip + 3 - load.pickup, Math.max(0, t - load.pickup)) * 12;
      const age = t - shot.launch;
      if (age >= 0 && age < airTime) {
        trail.forEach((dot, i) => {
          const dt = (i + 1) * 0.023;
          dot.visible = age > dt;
          if (!dot.visible) return;
          dot.material.color.copy(mesh.material.color);
          dot.position.copy(afterRelease(t - dt, shot));
        });
      }
    }
    for (const shot of red) {
      shot.mesh.visible = t >= shot.launch && t < shot.tip + 10;
      if (shot.mesh.visible) shot.mesh.position.copy(afterRelease(t, shot));
    }
  };
}

function otherTeams(bots, time) {
  const clock = time - T.MathUtils.clamp(time - AUTO, 0, TELEOP - AUTO);
  function pose(i, x, y, angle, travel) {
    const { g, wheels, roller, fly } = bots[i];
    g.position.copy(V(x, y));
    g.rotation.y = angle;
    wheels.forEach((w) => (w.rotation.z = -travel / 2.1));
    roller.rotation.z = travel;
    fly.rotation.z = clock * 6;
  }
  const gather = redTips.reduce(
    (k, t) => k + smooth((time - t + 13) / 5) - smooth((time - t - 1) / 5),
    0,
  );
  const motion = Math.sin(clock * 0.24);
  pose(0, 23 + 7 * gather, 62 + motion * (1 - gather) * 19, 0.3 * (1 - gather), motion * 19);
  pose(1, 23 + 8 * Math.sin(clock * 0.15), 116 - 7 * motion, 0.5, 8 * motion);
  pose(3, 115 + 7 * motion, 104 + 10 * Math.cos(clock * 0.18), -1.5, 12 * motion);
}

export async function createField(box, url) {
  const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  const canvas = renderer.domElement;
  canvas.setAttribute(
    "aria-label",
    "Team 17670 on blue collects pollen and nectar and tips the hive six times.",
  );
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene();
  scene.background = new T.Color("#172044");
  const robot = await loadRobot(url);
  robot.model.scale.setScalar(inches);
  scene.add(robot.model);
  studio(renderer, scene);
  scene.environmentIntensity = 0.37;
  const { bots3, hives3, players } = buildArena(renderer, scene);
  const pieces = addPieces(scene, players.releasePoint);
  const camera = new T.PerspectiveCamera(34, 1, 1, 1000);
  const direction = new T.Vector3(0.36, 0.63, 1).normalize();
  box.prepend(canvas);
  let width = 0,
    height = 0;
  function draw(t) {
    if (width !== box.clientWidth || height !== box.clientHeight) {
      width = box.clientWidth;
      height = box.clientHeight;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    }
    hives3[1].rotation.x = hiveAngle(t, tips);
    hives3[0].rotation.x = hiveAngle(t, redTips);
    const pose = robotPose(t);
    robot.model.position.copy(V(pose.x, pose.y));
    robot.model.rotation.y = pose.yaw;
    robot.spin(t - T.MathUtils.clamp(t - AUTO, 0, TELEOP - AUTO), pose.travel / inches);
    otherTeams(bots3, t);
    pieces(t, players.update(t), pose);

    // A slow push in from the stands. Hold the same side of the field so
    // the audience can track blue even when the robot turns.
    const focus = document.documentElement.classList.contains("calm")
      ? 0
      : loads.reduce((v, l) => v + smooth((t - l.pickup) / 2) - smooth((t - l.tip - 1) / 2), 0) / 2;
    const center = new T.Vector3(4 + 17 * focus, 18 + 2 * focus, 6 + 12 * focus);
    camera.position
      .copy(center)
      .addScaledVector(
        direction,
        Math.max(310, 455 / camera.aspect) * (1 - (camera.aspect < 1.5 ? 0.07 : 0.125) * focus),
      );
    camera.lookAt(center);
    renderer.render(scene, camera);
    return V(pose.x, pose.y, 20).project(camera);
  }
  return { draw };
}
