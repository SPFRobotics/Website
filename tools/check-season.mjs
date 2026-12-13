// Run with Node 22.12+ from the repository root. No browser or install needed.
// Simulates the match the season page plays and checks that it is sound.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { simulate, sizes, HALF, ROBOT_TOP, RAILS, RAIL_END, END, AUTO } from "../js/match-sim.js";
import { story, clock } from "../js/match-story.js";
import { piecePosition } from "../js/cad.js";

const started = performance.now();
const match = simulate();
match.run();
const seconds = (performance.now() - started) / 1000;
const { frames, fps, kinds, pos, robots, events, score } = match;
const B = kinds.length,
  R = 4;
assert.equal(B, 56, "Game piece count");
assert.equal(kinds.filter((k) => k === "nectar").length, 16, "Nectar count");

// The match should look like a real one: several tips a side, every robot
// shooting, and both human players busy.
assert.ok(score.tips.blue >= 3 && score.tips.red >= 3, "Tips: " + JSON.stringify(score.tips));
for (let r = 0; r < R; r++) {
  const shots = events.filter((e) => e.type === "shot" && e.robot === r).length;
  assert.ok(shots >= 15, `Robot ${r} took only ${shots} shots`);
}
for (const side of ["red", "blue"]) assert.ok(events.some((e) => e.type === "load" && e.side === side));
assert.ok(
  events.some((e) => e.type === "flower" && e.side),
  "Nobody scored a flower",
);
assert.equal(events.filter((e) => e.type === "leave").length, 4, "Every robot leaves the wall");

for (let f = 0; f < frames; f++) {
  const poses = [];
  for (let r = 0; r < R; r++) {
    const o = (f * R + r) * 10;
    const [x, z, yaw] = [robots[o], robots[o + 1], robots[o + 2]];
    const ext = HALF * (Math.abs(Math.cos(yaw)) + Math.abs(Math.sin(yaw)));
    assert.ok(
      Math.abs(x) + ext <= 72.01 && Math.abs(z) + ext <= 72.01,
      `Robot ${r} in the wall at ${f / fps}`,
    );
    for (const rail of RAILS) {
      const d = Math.hypot(x - rail, Math.max(0, Math.abs(z) - RAIL_END));
      assert.ok(d > 11, `Robot ${r} in the hive frame at ${f / fps}`);
    }
    if (f) {
      const p = (o - R * 10) | 0;
      assert.ok(Math.hypot(x - robots[p], z - robots[p + 1]) < 2.5, `Robot ${r} jumped at ${f / fps}`);
    }
    poses.push({ x, z, yaw });
  }
  for (let a = 0; a < R; a++)
    for (let b = a + 1; b < R; b++)
      assert.ok(
        Math.hypot(poses[a].x - poses[b].x, poses[a].z - poses[b].z) > 17.5,
        `Robots ${a} and ${b} overlap at ${f / fps}`,
      );
  const inside = [0, 0, 0, 0];
  for (let i = 0; i < B; i++) {
    const o = (f * B + i) * 3;
    const [x, y, z] = [pos[o], pos[o + 1], pos[o + 2]];
    assert.ok(Number.isFinite(x + y + z), "Bad position");
    assert.ok(y >= sizes[kinds[i]] - 0.3, `Ball ${i} under the floor at ${f / fps}`);
    assert.ok(Math.abs(x) < 90 && Math.abs(z) < 73, `Ball ${i} left the field at ${f / fps}`);
    for (const [r, p] of poses.entries()) {
      const dx = x - p.x,
        dz = z - p.z;
      const lx = dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw),
        lz = dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw);
      if (Math.abs(lx) < 5 && Math.abs(lz) < 5 && y > 4 && y < ROBOT_TOP) inside[r]++;
    }
  }
  for (const n of inside) assert.ok(n <= 4, `A robot holds ${n} pieces at ${f / fps}`);
}

const plot = story(match);
for (let t = 0; t <= END; t += 0.25) {
  assert.ok(plot.beat(t).text, "Commentary at " + t);
  assert.match(clock(t).text, /^\d:\d\d$/);
  assert.ok(plot.rate(t) > 0.2 && plot.rate(t) < 3);
}
assert.equal(clock(0).text, "0:30");
assert.equal(clock(AUTO + 8).text, "2:00");

for (const kind of ["pollen", "nectar"]) {
  let prev = piecePosition(0, kind);
  for (let i = 1; i <= 1000; i++) {
    const point = piecePosition(i / 1000, kind);
    assert.ok(point.distanceTo(prev) < 0.003, "Path discontinuity at " + i);
    prev = point;
  }
}

for (const name of ["tour", "field"]) {
  const file = readFileSync("models/robot-" + name + ".glb");
  assert.equal(file.toString("ascii", 0, 4), "glTF");
  const gltf = JSON.parse(file.toString("utf8", 20, 20 + file.readUInt32LE(12)));
  const nodes = gltf.nodes.map((n) => n.name);
  for (const part of [
    "roller",
    "tubing",
    "liftHigh",
    "liftLow",
    "flyA",
    "flyB",
    "wheelFrontRight",
    "wheelRearLeft",
  ]) {
    assert.ok(nodes.includes(part), part + " missing from " + name);
  }
}
console.log(
  `Match simulated in ${seconds.toFixed(1)} s: red ${score.red}, blue ${score.blue}, tips ${score.tips.red}/${score.tips.blue}. ` +
    "Clearances, piece counts, commentary and CAD groups passed.",
);
