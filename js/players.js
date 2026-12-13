// Drivers and human players beside the field. Each person is built facing
// local +Z, in inches, and batched by fabric colour to keep draw calls low.
// The human player's right arm reaches for the nectar it is carrying.
import * as T from "./vendor/three.module.min.js";
import { mergeGeometries } from "./vendor/BufferGeometryUtils.js";
import { humans, handPoint, HAND_TIME, smooth, AUTO, TELEOP } from "./match-sim.js";

const material = (color) => new T.MeshStandardMaterial({ color, roughness: 0.81 });
const UPPER = 12.5,
  LOWER = 13.5;

function person(blue, index, feeder) {
  const root = new T.Group();
  const body = new T.Group(); // pivots at the hips to lean
  body.position.y = 33;
  root.add(body);
  const shirt = blue ? 0x1747bf : 0xc12536;
  const skin = [0x9c5b38, 0xf3ba87, 0xc98257, 0xd59063, 0x874932, 0xf2c096][index];
  const hair = [0x281c1b, 0x693f2b, 0x201c23, 0x3b2019, 0x211922, 0x623829][index];
  const jeans = 0x1d2639,
    white = 0xf0f2f6;
  const parts = new Map();
  function put(geo, color, x, y, z, rx = 0) {
    geo.rotateX(rx);
    geo.translate(x, y, z);
    if (!parts.has(color)) parts.set(color, []);
    parts.get(color).push(geo);
  }
  const oval = (color, x, y, z, w, h, d, rx = 0) =>
    put(new T.SphereGeometry(1, 16, 12).scale(w, h, d), color, x, y, z, rx);
  function limb(color, start, end, a, b) {
    const from = new T.Vector3(...start),
      to = new T.Vector3(...end),
      axis = to.clone().sub(from);
    const cylinder = new T.CylinderGeometry(b, a, axis.length(), 12);
    cylinder.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize()),
    );
    put(cylinder, color, ...from.lerp(to, 0.5).toArray());
  }
  function batch(parent, offsetY = 0) {
    for (const [color, geos] of parts) {
      const merged = mergeGeometries(geos);
      merged.translate(0, offsetY, 0);
      const obj = new T.Mesh(merged, material(color));
      obj.castShadow = true;
      parent.add(obj);
    }
    parts.clear();
  }
  // Legs stay planted on the root.
  for (const s of [-1, 1]) {
    const x = s * 5,
      z = s * 1.6;
    oval(white, x, 1.2, z + 1.8, 2.9, 1.15, 5.7);
    oval(jeans, x, 2.5, z + 1.8, 2.8, 1.95, 5.6);
    limb(jeans, [x, 3, z], [x, 17, z + 1.1], 2.4, 2.85);
    oval(jeans, x, 17, z + 1.1, 2.9, 3, 2.9);
    limb(jeans, [x, 17, z + 1.1], [s * 3.5, 33, 0], 2.9, 3.6);
  }
  batch(root);
  // Torso, head and the left arm lean with the body.
  oval(jeans, 0, 32, 0, 7.8, 5, 5);
  put(new T.CylinderGeometry(8.7, 7.8, 18.5, 16).scale(1, 1, 0.64), shirt, 0, 42.2, 0);
  oval(shirt, 0, 50.6, 0, 9.2, 4.4, 5.5);
  put(new T.CylinderGeometry(3, 2.95, 5, 12), skin, 0, 55, 0.2);
  oval(skin, 0, 60.5, 0.65, 4.3, 5.35, 4.35, 0.14);
  oval(skin, 0, 59.8, 5.05, 0.62, 0.8, 0.65);
  oval(hair, 0, 63, -0.1, 4.62, 3.85, 4.8, 0.21);
  oval(hair, 0, 60.2, -2.2, 4, 3.9, 2.7);
  if (index % 3 === 1) oval(hair, 0, 58, -5.2, 2.4, 5.4, 2.5, -0.44);
  if (index % 3 === 0) oval(shirt, 0, 63.7, 2, 4.85, 0.57, 5.6);
  put(new T.BoxGeometry(8.7, 0.45, 1.3), jeans, 0, 61.1, 4.6);
  for (const s of [-1, 1]) {
    oval(skin, s * 4, 60, 1, 0.8, 1.3, 1);
    oval(jeans, s * 1.65, 60.4, 4.7, 0.46, 0.4, 0.29);
    limb(white, [s * 3, 53, 4.05], [0, 44.7, 5.7], 0.27, 0.27);
  }
  put(new T.BoxGeometry(3.4, 4.1, 0.28), white, 0, 43.5, 5.75);
  put(new T.BoxGeometry(2.7, 1, 0.32), shirt, 0, 44.7, 5.78);
  const sides = feeder ? [-1] : [-1, 1];
  for (const s of sides) {
    oval(shirt, 7 * s, 51, 0, 3.6, 3.6, 4.1);
    limb(shirt, [7 * s, 51, 0], [9 * s, 44, 2], 3.4, 2.95);
    limb(skin, [9 * s, 43, 2], [9 * s, 40, 3], 2.4, 2.2);
    if (feeder) {
      limb(skin, [-9, 40, 3], [-8, 31, 4], 2.1, 1.55);
      oval(skin, -8, 30.5, 4, 1.9, 1.9, 2.3);
    }
  }
  if (feeder) oval(shirt, 7, 51, 0, 3.6, 3.6, 4.1);
  batch(body, -33);
  if (!feeder) {
    // Forearms and the controller rotate together at the elbows.
    const arms = new T.Group();
    arms.position.set(0, 40 - 33, 3);
    body.add(arms);
    for (const s of [-1, 1]) {
      limb(skin, [s * 9, 0, 0], [s * 3.4, 0, 8], 2.1, 1.55);
      oval(skin, s * 3.4, 0, 8, 1.9, 1.9, 2.3);
    }
    batch(arms);
    const controller = new T.Group();
    put(new T.BoxGeometry(7.3, 1.8, 4), 0x23252e, 0, 0.1, 8.4, 0.24);
    for (const x of [-1.9, 1.9]) oval(white, x, 1.4, 8, 0.6, 0.42, 0.6);
    batch(controller);
    arms.add(controller);
    return { root, body, arms, controller };
  }
  // Two-bone right arm, posed every frame.
  const skinMat = material(skin),
    sleeveMat = material(shirt);
  const upper = new T.Mesh(
    new T.CylinderGeometry(2.9, 3.3, UPPER, 12).translate(0, UPPER / 2, 0),
    sleeveMat,
  );
  const lower = new T.Mesh(
    new T.CylinderGeometry(1.55, 2.2, LOWER, 12).translate(0, LOWER / 2, 0),
    skinMat,
  );
  const hand = new T.Mesh(new T.SphereGeometry(2, 14, 10), skinMat);
  for (const m of [upper, lower, hand]) {
    m.castShadow = true;
    root.add(m);
  }
  return { root, body, upper, lower, hand };
}

// Place a cylinder (built along +Y from its base) between two points.
const UP = new T.Vector3(0, 1, 0);
function span(m, a, b) {
  m.position.copy(a);
  m.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize());
}

export function addPlayers(scene, data) {
  const drivers = [
    ["red", -96, 9],
    ["red", -97, -23],
    ["blue", 95, 12],
    ["blue", 96, -20],
  ].map(([side, x, z], i) => {
    const p = person(side === "blue", [0, 1, 3, 4][i], false);
    p.root.position.set(x, 0, z);
    p.root.scale.setScalar([1.04, 0.95, 1, 0.97][i]);
    p.side = side;
    p.robot = side === "blue" ? i - 2 : i + 2;
    scene.add(p.root);
    return p;
  });
  const feeders = {};
  for (const side of ["red", "blue"]) {
    const p = person(side === "blue", side === "blue" ? 5 : 2, true);
    scene.add(p.root);
    feeders[side] = p;
  }
  const loads = data.loads;
  const B = data.kinds.length;
  const v = new T.Vector3(),
    shoulder = new T.Vector3(),
    elbow = new T.Vector3(),
    target = new T.Vector3();

  function poseFeeder(side, time, frame) {
    const p = feeders[side];
    const { stand, rack, drop } = humans[side];
    const toField = side === "blue" ? -1 : 1;
    // The job in progress, if any: carry from the rack, then recover.
    const job = loads.findLast(
      (l) => l.side === side && l.start <= time && time < l.start + HAND_TIME + 1.2,
    );
    const age = job ? time - job.start : 99;
    // Feet: beside the rack to pick up, then step to the wall.
    const home = [stand[0] - toField * 2, stand[1]];
    const pick = [rack[0] - toField * 1, rack[1] + (side === "blue" ? 11 : -11)];
    const wall = [drop[0] - toField * 13, drop[1]];
    const toPick = job ? smooth((age + 0.6) / 0.6) : 0;
    const toWall = job ? smooth((age - 0.45) / 0.85) - smooth((age - HAND_TIME - 0.2) / 1) : 0;
    let fx = home[0] + (pick[0] - home[0]) * toPick * (1 - toWall),
      fz = home[1] + (pick[1] - home[1]) * toPick * (1 - toWall);
    fx += (wall[0] - fx) * toWall;
    fz += (wall[1] - fz) * toWall;
    if (job && age > HAND_TIME + 0.2) {
      const back = smooth((age - HAND_TIME - 0.2) / 1);
      fx = wall[0] + (home[0] - wall[0]) * back;
      fz = wall[1] + (home[1] - wall[1]) * back;
    }
    p.root.position.set(fx, 0, fz);
    // Hand target: the carried ball, or a relaxed hand at the side.
    let hold = null;
    if (job && age < HAND_TIME) {
      const f = Math.min(frame, data.ready);
      const i = (f * B + job.ball) * 3;
      hold = target.set(data.pos[i], data.pos[i + 1], data.pos[i + 2]);
    }
    const yawTo = hold ? Math.atan2(hold.x - fx, hold.z - fz) : Math.atan2(toField, 0);
    let dy = yawTo - p.root.rotation.y;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    p.root.rotation.y += dy * (hold ? 1 : 0.15);
    // Lean in to reach low over the wall.
    const reachDown = hold ? T.MathUtils.clamp((42 - hold.y) / 26, 0, 1) : 0;
    const reachOut = hold
      ? T.MathUtils.clamp((Math.hypot(hold.x - fx, hold.z - fz) - 10) / 14, 0, 1)
      : 0;
    p.body.rotation.x =
      0.62 * Math.max(reachDown, reachOut) * (hold ? 1 : 0) + 0.02 * Math.sin(time * 0.8);
    p.root.updateMatrixWorld(true);
    shoulder.set(9, 51 - 33, 0).applyMatrix4(p.body.matrixWorld);
    if (!hold) {
      // Rest the arm at the side.
      hold = target.set(10.5, 30 - 33, 5).applyMatrix4(p.body.matrixWorld);
    } else {
      // The palm sits just under the ball.
      hold = target.clone();
      hold.y -= 1.6;
    }
    // Two-bone IK with the elbow bending down and out.
    const d = Math.min(shoulder.distanceTo(hold), UPPER + LOWER - 0.01);
    const dir = v.copy(hold).sub(shoulder).normalize();
    const end = shoulder.clone().addScaledVector(dir, d);
    const a = (UPPER * UPPER - LOWER * LOWER + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, UPPER * UPPER - a * a));
    const pole = new T.Vector3(0, -1, 0).addScaledVector(dir, dir.y).normalize();
    const out = new T.Vector3(
      Math.cos(p.root.rotation.y),
      0,
      -Math.sin(p.root.rotation.y),
    ).multiplyScalar(0.5);
    pole.add(out).normalize();
    elbow.copy(shoulder).addScaledVector(dir, a).addScaledVector(pole, h);
    p.root.worldToLocal(shoulder);
    p.root.worldToLocal(elbow);
    p.root.worldToLocal(end);
    span(p.upper, shoulder, elbow);
    span(p.lower, elbow, end);
    p.hand.position.copy(end);
  }

  function update(time, frame, robots) {
    for (const [i, p] of drivers.entries()) {
      // Controllers come up when driving starts.
      const hands = smooth((time - AUTO - 1.5 - i * 0.3) / 2.5);
      p.arms.rotation.x = 0.95 * (1 - hands) + hands * (0.1 + 0.05 * Math.sin(time * 2.1 + i));
      p.controller.visible = hands > 0.35;
      // Watch their robot.
      const r = robots[p.robot];
      const look = Math.atan2(r.x - p.root.position.x, r.z - p.root.position.z);
      const base = p.side === "blue" ? -Math.PI / 2 : Math.PI / 2;
      let d = look - base;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      p.root.rotation.y = base + T.MathUtils.clamp(d, -0.6, 0.6) * 0.7;
      p.body.rotation.x = 0.04 + 0.05 * hands + 0.012 * Math.sin(time * 0.7 + i);
      p.body.rotation.z = 0.02 * Math.sin(time * 0.5 + i * 2);
    }
    poseFeeder("red", time, frame);
    poseFeeder("blue", time, frame);
  }
  return { update };
}
