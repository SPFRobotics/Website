import * as T from "./vendor/three.module.min.js";
import { mergeGeometries } from "./vendor/BufferGeometryUtils.js";
import { loads, smooth, AUTO, TELEOP } from "./match.js";

// Each player is facing local +Z. Coordinate units here are inches.
// Batch rigid body parts by fabric colour to keep the draw count down.
function player(blue, index, feeder) {
  const root = new T.Group();
  const shirt = blue ? 0x1747bf : 0xc12536;
  const skin = [0x9c5b38, 0xf3ba87, 0xc98257, 0xd59063, 0x874932, 0xf2c096][index];
  const hair = [0x281c1b, 0x693f2b, 0x201c23, 0x3b2019, 0x211922, 0x623829][index];
  const jeans = 0x1d2639,
    white = 0xf0f2f6;
  const parts = new Map();
  const material = (color) => new T.MeshStandardMaterial({ color, roughness: 0.81 });
  function put(geo, color, x, y, z, rx = 0, rz = 0) {
    geo.rotateX(rx);
    geo.rotateZ(rz);
    geo.translate(x, y, z);
    if (!parts.has(color)) parts.set(color, []);
    parts.get(color).push(geo);
  }
  function oval(color, x, y, z, w, h, d, rx = 0) {
    put(new T.SphereGeometry(1, 16, 12).scale(w, h, d), color, x, y, z, rx);
  }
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
  const arms = new T.Group();
  arms.position.set(0, 40, 3);
  for (const s of [-1, 1]) {
    const x = s * 5,
      z = s * 1.6;
    oval(white, x, 1.2, z + 1.8, 2.9, 1.15, 5.7);
    oval(jeans, x, 2.5, z + 1.8, 2.8, 1.95, 5.6);
    limb(jeans, [x, 3, z], [x, 17, z + 1.1], 2.4, 2.85);
    oval(jeans, x, 17, z + 1.1, 2.9, 3, 2.9);
    limb(jeans, [x, 17, z + 1.1], [s * 3.5, 33, 0], 2.9, 3.6);
    oval(shirt, 7 * s, 51, 0, 3.6, 3.6, 4.1);
    limb(shirt, [7 * s, 51, 0], [9 * s, 44, 2], 3.4, 2.95);
    limb(white, [9 * s, 44, 2], [9 * s, 43.2, 2.1], 3, 3);
    limb(skin, [9 * s, 43, 2], [9 * s, 40, 3], 2.4, 2.2);
    oval(skin, 9 * s, 40, 3, 2.2, 2.2, 2.2);
    // Drivers hold their controllers in front. The loading player reaches
    // over the wall with a separate forearm animated below.
    if (feeder && s === 1) {
      limb(skin, [9, 40, 3], [7, 32, 7], 2.1, 1.55);
      oval(skin, 7, 32, 7, 1.9, 1.9, 2.3);
    }
    oval(skin, s * 4, 60, 1, 0.8, 1.3, 1);
    oval(jeans, s * 1.65, 60.4, 4.7, 0.46, 0.4, 0.29);
  }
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
  // Lanyard, credential and team colours.
  for (const s of [-1, 1]) limb(white, [s * 3, 53, 4.05], [0, 44.7, 5.7], 0.27, 0.27);
  put(new T.BoxGeometry(3.4, 4.1, 0.28), white, 0, 43.5, 5.75);
  put(new T.BoxGeometry(2.7, 1, 0.32), shirt, 0, 44.7, 5.78);
  function batch(parent) {
    for (const [color, geos] of parts) {
      const obj = new T.Mesh(mergeGeometries(geos), material(color));
      obj.castShadow = true;
      parent.add(obj);
    }
    parts.clear();
  }
  batch(root);
  if (!feeder) {
    root.add(arms);
    for (const sign of [-1, 1]) {
      limb(skin, [sign * 9, 0, 0], [sign * 3.4, 0, 8], 2.1, 1.55);
      oval(skin, sign * 3.4, 0, 8, 1.9, 1.9, 2.3);
      oval(skin, sign * 2.5, 1.3, 8.2, 0.77, 0.68, 1.1);
    }
    batch(arms);
    const controller = new T.Group();
    put(new T.BoxGeometry(7.3, 1.8, 4), jeans, 0, 0.1, 8.4, 0.24);
    for (const x of [-1.9, 1.9]) oval(white, x, 1.4, 8, 0.6, 0.42, 0.6);
    batch(controller);
    arms.add(controller);
    return { root, arms, controller };
  }
  const arm = new T.Group();
  arm.position.set(-9, 40, 3);
  root.add(arm);
  const forearm = new T.Mesh(new T.CylinderGeometry(1.6, 2.25, 12, 12), material(skin));
  forearm.rotation.x = Math.PI / 2;
  forearm.position.z = 6;
  const hand = new T.Mesh(new T.SphereGeometry(2, 16, 10), material(skin));
  hand.position.z = 12;
  arm.add(forearm, hand);
  const grip = new T.Object3D();
  grip.position.set(0, 0.3, 15);
  arm.add(grip);
  return { root, arm, grip };
}

export function addPlayers(scene, V) {
  const people = [
    [-24, 65],
    [-25, 97],
    [-13, 135],
    [166, 62],
    [167, 94],
    [157, 7],
  ].map(([x, y], i) => {
    const blue = i >= 3;
    const p = player(blue, i, i % 3 === 2);
    p.root.position.copy(V(x, y));
    p.root.rotation.y = blue ? -Math.PI / 2 : Math.PI / 2;
    if (!p.arm) p.root.scale.setScalar([1.04, 0.95, 1, 1, 0.97][i]);
    scene.add(p.root);
    return p;
  });
  // Both the held ball and its release use this actual hand transform.
  function update(time) {
    for (const [i, p] of people.entries()) {
      if (!p.arm) {
        p.root.rotation.y = ((i < 3 ? 1 : -1) * Math.PI) / 2 + Math.sin(time * 0.56 + i) * 0.14;
        p.root.rotation.x = 0.012 * Math.sin(time * 0.7 + i);
        const handoff = smooth((time - AUTO - 1 - i * 0.4) / 3);
        p.arms.rotation.x = 0.71 * (1 - handoff) + handoff * 0.07 * Math.sin(time * 2 + i);
        p.controller.visible = handoff > 0.3;
        const lean = smooth((time - AUTO) / 2) - smooth((time - TELEOP + 3) / 3);
        p.root.rotation.z = (i < 3 ? 1 : -1) * (0.025 + 0.045 * lean);
        continue;
      }
      const reach = loads
        .filter((l) => l.human)
        .reduce((k, l) => {
          const age = time - l.release - (i === 2 ? 2 : 0);
          return k + smooth((age + 0.55) / 0.55) - smooth(age / 0.7);
        }, 0);
      p.arm.rotation.x = -0.7 + reach * 1.15;
    }
    return people[5].grip.getWorldPosition(new T.Vector3());
  }
  const releasePoint = update(loads.find((load) => load.human).release);
  return { update, releasePoint };
}
