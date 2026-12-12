// Turns the Onshape GLB export into the small, upright model the season page uses.
//
//   npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
//   node tools/prepare-robot-model.mjs models/robot.glb models/robot-web.glb
//
// What it does, and why:
//   - drops loose parts that sit far away from the robot (the export had a stray plate), so the
//     viewer frames the robot instead of empty space
//   - turns repeated parts back into plain parts and merges each part's pieces, so the browser
//     draws ~60 things instead of ~5,000 (and the viewer measures the model correctly)
//   - simplifies the mesh just below what you can see (459 MB CAD -> about 17 MB)
//   - stands it upright (Onshape is Z-up, the web is Y-up), centres it, puts its wheels on y = 0
//   - names the top node "Robot": js/robot.js looks for it to light up one mechanism at a time
//
// If the robot changes a lot, the camera spots and highlight boxes in js/robot.js (the `at` on each
// step) may need moving too. They are in metres: x is left/right, y is up, z is toward the front.
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { uninstance, join, prune, dedup, meshopt, getBounds, weld, simplify } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import fs from "node:fs";

const [input, output, detail = "0.001"] = process.argv.slice(2);
if (!input || !output) { console.log("usage: node tools/prepare-robot-model.mjs <export.glb> <out.glb> [simplify error, default 0.001]"); process.exit(1); }
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
const doc = await io.read(input), scene = doc.getRoot().listScenes()[0];

await doc.transform(uninstance(), join({ keepMeshes: true, keepNamed: false }));

// loose parts: anything whose centre is far outside where the robot's parts cluster
const centre = b => b.min.map((v, i) => (v + b.max[i]) / 2);
const parts = scene.listChildren().map(n => ({ n, b: getBounds(n) })).filter(p => Number.isFinite(p.b.min[0]));
const mid = [0, 1, 2].map(i => parts.map(p => centre(p.b)[i]).sort((a, b) => a - b)[parts.length >> 1]);
const size = Math.max(...[0, 1, 2].map(i => { const s = parts.map(p => centre(p.b)[i]).sort((a, b) => a - b); return s[Math.floor(s.length * .9)] - s[Math.floor(s.length * .1)]; }));
for (const { n, b } of parts) if (Math.hypot(...centre(b).map((v, i) => v - mid[i])) > size * 3) { console.log("dropping loose part:", n.getName() || "(unnamed)"); n.dispose(); }

if (+detail) await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 0, error: +detail }));

const robot = doc.createNode("Robot").setRotation([-Math.SQRT1_2, 0, 0, Math.SQRT1_2]);
for (const n of scene.listChildren()) { scene.removeChild(n); robot.addChild(n); }
scene.addChild(robot);
const b = getBounds(scene);
robot.setTranslation([-(b.min[0] + b.max[0]) / 2, -b.min[1], -(b.min[2] + b.max[2]) / 2]);

await doc.transform(prune(), dedup(), meshopt({ encoder: MeshoptEncoder, level: "high" }));
await io.write(output, doc);
const s = getBounds(scene);
console.log(`${output}: ${(fs.statSync(output).size / 1e6).toFixed(1)} MB, ${(s.max[0] - s.min[0]).toFixed(3)} x ${(s.max[1] - s.min[1]).toFixed(3)} x ${(s.max[2] - s.min[2]).toFixed(3)} m`);
