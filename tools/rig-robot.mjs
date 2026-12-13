// Turn the upright web export into an animatable CAD model. Units are metres:
// x is left/right, y is up and z points toward the intake. Run after
// prepare-robot-model.mjs. Uses the same npm packages.
//
//   node tools/rig-robot.mjs models/robot-web.glb models/robot-tour.glb 0.0017
//
// Each moving part becomes its own named node. The node's extras record the
// axle it turns on, measured from the part itself, so js/cad.js never guesses.
// The intake's surgical tubing is exported separately with one entry per tube,
// so the browser can bend each tube as it hits the floor or a ball.
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import {
  compactPrimitive,
  dequantize,
  joinPrimitives,
  meshopt,
  prune,
  transformPrimitive,
} from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";

const [input, output, tolerance = "0.0017"] = process.argv.slice(2);
if (!input || !output)
  throw new Error("Usage: node tools/rig-robot.mjs models/robot-web.glb models/robot-tour.glb");
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
const doc = await io.read(input);
await doc.transform(dequantize());
const root = doc.getRoot(),
  scene = root.listScenes()[0];
const batches = new Map();

// Group the repeated CAD parts before export, so the browser draws a few
// assemblies instead of submitting a draw call for every screw and roller.
for (const mesh of root.listMeshes()) {
  const nodes = root.listNodes().filter((n) => n.getMesh() === mesh);
  for (const p of mesh.listPrimitives()) {
    const pos = p.getAttribute("POSITION");
    const extent = MeshoptSimplifier.getScale(pos.getArray(), 3) * nodes[0].getWorldScale()[0];
    if (extent < 0.009) continue;
    const [indices] = MeshoptSimplifier.simplifyWithAttributes(
      new Uint32Array(p.getIndices().getArray()),
      pos.getArray(),
      3,
      p.getAttribute("NORMAL").getArray(),
      3,
      [0.001, 0.001, 0.001],
      null,
      0,
      Math.min(0.15, (Number(tolerance) * 0.45) / extent),
      ["Prune", "Permissive"],
    );
    if (!indices.length) continue;
    p.setIndices(
      doc.createAccessor().setType("SCALAR").setArray(indices).setBuffer(root.listBuffers()[0]),
    );
    for (const node of nodes) {
      const copy = compactPrimitive(p.clone());
      transformPrimitive(copy, node.getWorldMatrix());
      const material = p.getMaterial();
      if (!batches.has(material)) batches.set(material, []);
      batches.get(material).push(copy);
    }
  }
}

// Rough axle positions find the moving parts. `at` is the axle's position in
// the plane it turns in: [y, z] for parts on an x axle, [x, y] for a z axle.
// The exported pivot is then measured from the parts that were found.
const WHEEL = 0.056;
const spinners = {
  roller: { axis: 0, at: [0.1325, 0.133] },
  liftLow: { axis: 0, at: [0.1605, -0.054] },
  liftHigh: { axis: 0, at: [0.2365, -0.053] },
  liftFront: { axis: 0, at: [0.198, 0.013] },
  flyA: { axis: 2, at: [-0.028, 0.211] },
  flyB: { axis: 2, at: [-0.028, 0.193] },
  wheelFrontLeft: { axis: 0, at: [0.052, 0.089] },
  wheelFrontRight: { axis: 0, at: [0.052, 0.089] },
  wheelRearLeft: { axis: 0, at: [0.052, -0.175] },
  wheelRearRight: { axis: 0, at: [0.052, -0.175] },
};
// Distance of a point from a spinner's axle line, in the plane it turns in.
function radius(name, x, y, z) {
  const { axis, at } = spinners[name];
  return axis === 0 ? Math.hypot(y - at[0], z - at[1]) : Math.hypot(x - at[0], y - at[1]);
}

// Classify whole parts, never individual triangles. `part` has the bounds of
// one connected piece and the closest and farthest it comes to each axle.
function mechanism(part) {
  const [x, y, z] = part.centre,
    [sx, sy, sz] = part.extent,
    size = Math.max(sx, sy, sz);
  const reach = (name) => part.reach(name);
  // Drive wheels: the hub and every mecanum roller sit inside the wheel's circle.
  if (Math.abs(x) > 0.175 && y < 0.11) {
    const name = "wheel" + (z > -0.043 ? "Front" : "Rear") + (x > 0 ? "Right" : "Left");
    if (reach(name)[1] < WHEEL) return name;
  }
  // Intake: printed hubs and the shaft turn; each piece of tubing is its own entry.
  if (Math.abs(x) < 0.16) {
    const [near, far] = reach("roller");
    if (far < 0.008 && sx > 0.2) return "roller";
    if (Math.abs(x) < 0.128 && far < 0.036) return "roller";
    if (Math.abs(x) < 0.128 && sx < 0.015 && near < 0.036 && far < 0.11 && Math.max(sy, sz) < 0.085)
      return "tubing";
    // The ring at the open end of a tube: as wide as the tubing, far from the hub.
    if (Math.abs(x) < 0.128 && sx > 0.007 && sx < 0.011 && size < 0.012 && near > 0.06 && far < 0.1)
      return "tubing";
  }
  if (Math.abs(z + 0.071) < 0.018 && reach("flyA")[1] < 0.052 && size < 0.104) return "flyA";
  if (Math.abs(z + 0.166) < 0.06 && reach("flyB")[1] < 0.052 && size < 0.125) return "flyB";
  if (x > 0.035 && x < 0.136 && size < 0.115) {
    for (const lift of ["liftLow", "liftHigh", "liftFront"]) if (reach(lift)[1] < 0.034) return lift;
  }
  if (y > 0.32 && Math.abs(x) < 0.056 && Math.abs(z + 0.085) < 0.068) return "vision";
  if (x > 0.119 && x < 0.175 && y > 0.206 && z < 0.11 && size < 0.17) return "electronics";
  if (y < 0.125 && z > 0.126 && Math.abs(x) > 0.135) return "wedges";
  if (y < 0.23 && z > 0.072 && Math.abs(x) < 0.148) return "intake";
  if (x > 0.03 && x < 0.144 && y > 0.095 && z < 0.05 && z > -0.139) return "transfer";
  if (x < 0.026 && y > 0.102 && z < 0.009 && size < 0.265) return "launcher";
  return "frame";
}

// Split a primitive into physical parts: triangles that share vertices. The
// export keeps touching parts separate, so this never merges a bolted plate
// into the frame it is fastened to.
function split(prim) {
  const xyz = prim.getAttribute("POSITION").getArray(),
    ix = prim.getIndices().getArray(),
    count = xyz.length / 3;
  const parents = Int32Array.from({ length: count }, (_, i) => i);
  function find(i) {
    while (parents[i] !== i) {
      parents[i] = parents[parents[i]];
      i = parents[i];
    }
    return i;
  }
  const join = (a, b) => (parents[find(a)] = find(b));
  for (let i = 0; i < ix.length; i += 3) {
    join(ix[i], ix[i + 1]);
    join(ix[i + 1], ix[i + 2]);
  }
  const members = new Map();
  for (let i = 0; i < count; i++) {
    const r = find(i);
    if (!members.has(r)) members.set(r, []);
    members.get(r).push(i);
  }
  const groups = new Map(),
    owner = new Map();
  for (const [r, list] of members) {
    const lo = [Infinity, Infinity, Infinity],
      hi = [-Infinity, -Infinity, -Infinity];
    for (const i of list)
      for (let j = 0; j < 3; j++) {
        lo[j] = Math.min(lo[j], xyz[3 * i + j]);
        hi[j] = Math.max(hi[j], xyz[3 * i + j]);
      }
    const cache = new Map();
    const part = {
      lo,
      hi,
      centre: lo.map((v, j) => (v + hi[j]) / 2),
      extent: lo.map((v, j) => hi[j] - v),
      points: list,
      reach(name) {
        if (!cache.has(name)) {
          let near = Infinity,
            far = 0;
          for (const i of list) {
            const d = radius(name, xyz[3 * i], xyz[3 * i + 1], xyz[3 * i + 2]);
            near = Math.min(near, d);
            far = Math.max(far, d);
          }
          cache.set(name, [near, far]);
        }
        return cache.get(name);
      },
    };
    const name = mechanism(part);
    if (!groups.has(name)) groups.set(name, { triangles: [], parts: [] });
    groups.get(name).parts.push(part);
    owner.set(r, groups.get(name).triangles);
  }
  for (let i = 0; i < ix.length; i += 3) owner.get(find(ix[i])).push(ix[i], ix[i + 1], ix[i + 2]);
  return { groups, xyz };
}

for (const n of root.listNodes()) n.dispose();
for (const m of root.listMeshes()) m.dispose();
const named = new Map(),
  found = new Map();
for (const primitives of batches.values()) {
  const merged = joinPrimitives(primitives);
  const { groups, xyz } = split(merged);
  for (const [name, { triangles, parts }] of groups) {
    if (!triangles.length) continue;
    const accessor = doc
      .createAccessor()
      .setType("SCALAR")
      .setArray(new Uint32Array(triangles))
      .setBuffer(root.listBuffers()[0]);
    const part = compactPrimitive(merged.clone().setIndices(accessor));
    if (!named.has(name)) {
      const mesh = doc.createMesh(name);
      named.set(name, mesh);
      scene.addChild(doc.createNode(name).setMesh(mesh));
      found.set(name, []);
    }
    named.get(name).addPrimitive(part);
    for (const p of parts) found.get(name).push({ ...p, xyz });
  }
}

// The tubing is inserted straight into the hubs, so every tube points away
// from the intake's axle. Where their centre lines cross is the axle.
function tubeAxis(part) {
  let cy = 0,
    cz = 0,
    yy = 0,
    yz = 0,
    zz = 0;
  const n = part.points.length;
  for (const i of part.points) {
    cy += part.xyz[3 * i + 1] / n;
    cz += part.xyz[3 * i + 2] / n;
  }
  for (const i of part.points) {
    const dy = part.xyz[3 * i + 1] - cy,
      dz = part.xyz[3 * i + 2] - cz;
    yy += dy * dy;
    yz += dy * dz;
    zz += dz * dz;
  }
  const angle = 0.5 * Math.atan2(2 * yz, yy - zz);
  return { centre: [cy, cz], along: [Math.cos(angle), Math.sin(angle)] };
}
const bodies = (found.get("tubing") || []).filter((p) => p.reach("roller")[1] - p.reach("roller")[0] > 0.04);
if (bodies.length > 3) {
  // Least squares: the point closest to every tube's centre line.
  let a = 0,
    b = 0,
    c = 0,
    u = 0,
    v = 0;
  for (const part of bodies) {
    const { centre, along } = tubeAxis(part);
    const ny = -along[1],
      nz = along[0],
      k = ny * centre[0] + nz * centre[1];
    a += ny * ny;
    b += ny * nz;
    c += nz * nz;
    u += ny * k;
    v += nz * k;
  }
  const det = a * c - b * b;
  spinners.roller.at = [(c * u - b * v) / det, (a * v - b * u) / det];
}

// Measure every other axle from the full-size pieces that turn on it (the
// wheel, the paddles, the hubs), not the screws, which sit off to one side.
const node = (name) => scene.listChildren().find((n) => n.getName() === name);
for (const [name, { axis }] of Object.entries(spinners)) {
  if (!node(name)) continue;
  let at = spinners[name].at;
  const parts = (found.get(name) || []).filter((p) => Math.max(...p.extent) >= 0.02);
  if (name !== "roller" && parts.length) {
    const lo = [Infinity, Infinity, Infinity],
      hi = [-Infinity, -Infinity, -Infinity];
    for (const p of parts)
      for (let j = 0; j < 3; j++) {
        lo[j] = Math.min(lo[j], p.lo[j]);
        hi[j] = Math.max(hi[j], p.hi[j]);
      }
    const mid = lo.map((value, j) => (value + hi[j]) / 2);
    at = axis === 0 ? [mid[1], mid[2]] : [mid[0], mid[1]];
  }
  at = at.map((value) => +value.toFixed(4));
  spinners[name].at = at;
  const pivot = axis === 0 ? [0, ...at] : [...at, 0];
  node(name).setExtras({ pivot, axis: axis === 0 ? "x" : "z" });
  console.log(name.padEnd(16), "pivot", pivot.join(", "));
}

// One entry per tube: where along the shaft it sits, the angle it points at
// when the intake is at rest (0 = toward the front, increasing the way the
// intake turns), and how far from the axle it starts and ends. A tube's outer
// and inner walls and its end ring are one entry.
const tubing = node("tubing");
if (tubing) {
  const [ay, az] = spinners.roller.at;
  const tubes = [];
  for (const part of bodies) {
    let far = 0,
      near = Infinity,
      tip = 0;
    for (const i of part.points) {
      const d = Math.hypot(part.xyz[3 * i + 1] - ay, part.xyz[3 * i + 2] - az);
      if (d > far) [far, tip] = [d, i];
      near = Math.min(near, d);
    }
    const angle = Math.atan2(-(part.xyz[3 * tip + 1] - ay), part.xyz[3 * tip + 2] - az);
    const same = tubes.find(
      (t) =>
        Math.abs(t[0] - part.centre[0]) < 0.004 &&
        Math.abs(Math.atan2(Math.sin(t[1] - angle), Math.cos(t[1] - angle))) < 0.3,
    );
    if (same) {
      same[2] = Math.min(same[2], near);
      same[3] = Math.max(same[3], far);
    } else tubes.push([part.centre[0], angle, near, far]);
  }
  const rounded = tubes.map((t) => t.map((value) => +value.toFixed(4))).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  tubing.setExtras({ pivot: [0, ay, az], axis: "x", tubes: rounded });
  console.log("tubing          ", rounded.length, "tubes");
}

for (const [name, mesh] of named) {
  let triangles = 0;
  for (const p of mesh.listPrimitives()) triangles += p.getIndices().getCount() / 3;
  console.log(name.padEnd(16), triangles, "triangles");
}
await doc.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: "high" }));
await io.write(output, doc);
