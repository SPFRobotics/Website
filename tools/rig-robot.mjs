// Turn the upright web export into an animatable CAD model. Units are metres.
// Run after prepare-robot-model.mjs. Uses the same npm packages.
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

// Classify connected surfaces, never individual triangles. The named groups
// let the tour spin axles, isolate the intake and see behind the side plates.
function mechanism(x, y, z, size) {
  if (Math.abs(x) > 0.18 && y < 0.106 && size < 0.11) {
    const axle = z > 0 ? "Front" : "Rear";
    return "wheel" + axle + (x > 0 ? "Right" : "Left");
  }
  if (Math.abs(x) < 0.128 && Math.hypot(y - 0.132, z - 0.132) < 0.066 && size < 0.26) return "roller";
  if (Math.abs(z + 0.071) < 0.018 && Math.hypot(x + 0.031, y - 0.217) < 0.047 && size < 0.104)
    return "flyA";
  if (Math.abs(z + 0.166) < 0.018 && Math.hypot(x + 0.024, y - 0.186) < 0.058 && size < 0.125)
    return "flyB";
  if (x > 0.035 && x < 0.136 && size < 0.115) {
    if (Math.hypot(y - 0.161, z + 0.054) < 0.022) return "liftLow";
    if (Math.hypot(y - 0.236, z + 0.053) < 0.022) return "liftHigh";
    if (Math.hypot(y - 0.198, z - 0.012) < 0.022) return "liftFront";
  }
  if (y > 0.32 && Math.abs(x) < 0.056 && Math.abs(z + 0.085) < 0.068) return "vision";
  if (x > 0.119 && x < 0.175 && y > 0.206 && z < 0.11 && size < 0.17) return "electronics";
  if (y < 0.125 && z > 0.126 && Math.abs(x) > 0.135) return "wedges";
  if (y < 0.23 && z > 0.072 && Math.abs(x) < 0.148) return "intake";
  if (x > 0.03 && x < 0.144 && y > 0.095 && z < 0.05 && z > -0.139) return "transfer";
  if (x < 0.026 && y > 0.102 && z < 0.009 && size < 0.265) return "launcher";
  return "frame";
}

function split(prim) {
  const xyz = prim.getAttribute("POSITION").getArray(),
    ix = prim.getIndices().getArray();
  const parents = Int32Array.from({ length: xyz.length / 3 }, (_, i) => i);
  function find(i) {
    while (parents[i] !== i) {
      parents[i] = parents[parents[i]];
      i = parents[i];
    }
    return i;
  }
  for (let i = 0; i < ix.length; i += 3) {
    const r = find(ix[i]);
    parents[find(ix[i + 1])] = r;
    parents[find(ix[i + 2])] = r;
  }
  const bounds = new Map();
  for (let i = 0; i < parents.length; i++) {
    const r = find(i);
    if (!bounds.has(r)) bounds.set(r, [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
    const b = bounds.get(r);
    for (let j = 0; j < 3; j++) {
      b[j] = Math.min(b[j], xyz[3 * i + j]);
      b[j + 3] = Math.max(b[j + 3], xyz[3 * i + j]);
    }
  }
  const groups = new Map(),
    parts = new Map();
  for (const [r, [a, b, c, d, e, f]] of bounds) {
    const name = mechanism((a + d) / 2, (b + e) / 2, (c + f) / 2, Math.max(d - a, e - b, f - c));
    if (!groups.has(name)) groups.set(name, []);
    parts.set(r, groups.get(name));
  }
  for (let i = 0; i < ix.length; i += 3) parts.get(find(ix[i])).push(ix[i], ix[i + 1], ix[i + 2]);
  return groups;
}

for (const n of root.listNodes()) n.dispose();
for (const m of root.listMeshes()) m.dispose();
const named = new Map();
for (const primitives of batches.values()) {
  const merged = joinPrimitives(primitives);
  for (const [name, ids] of split(merged)) {
    if (!ids.length) continue;
    const accessor = doc
      .createAccessor()
      .setType("SCALAR")
      .setArray(new Uint32Array(ids))
      .setBuffer(root.listBuffers()[0]);
    const part = compactPrimitive(merged.clone().setIndices(accessor));
    if (!named.has(name)) {
      const mesh = doc.createMesh(name);
      named.set(name, mesh);
      scene.addChild(doc.createNode(name).setMesh(mesh));
    }
    named.get(name).addPrimitive(part);
    console.log(name, ids.length / 3);
  }
}
await doc.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: "high" }));
await io.write(output, doc);
