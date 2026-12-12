// Run with Node 22.12+ from the repository root. No browser or install needed.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  AUTO,
  TELEOP,
  END,
  tips,
  loads,
  robotPose,
  pointsAt,
  hiveAngle,
  angleLimit,
  commentary,
} from "../js/match.js";
import { piecePosition } from "../js/cad.js";

assert.equal(pointsAt(AUTO), 2);
assert.equal(pointsAt(END) - pointsAt(TELEOP), 4);
assert.equal(pointsAt(END) * 20, 120);
assert.deepEqual(robotPose(TELEOP), robotPose(AUTO));

for (const [i, tip] of tips.entries()) {
  const dir = i % 2 ? 1 : -1;
  assert.ok(Math.abs(hiveAngle(tip, tips) - dir * angleLimit) < 0.001);
  assert.ok(Math.abs(hiveAngle(tip + 2, tips) + dir * angleLimit) < 0.01);
  const batches = loads.filter((l) => l.tip === tip);
  assert.equal(batches.length, 2);
  for (const load of batches) {
    assert.ok(load.pieces.length <= 4);
    if (load.human) assert.ok(load.release + 1 < load.pickup);
    for (const piece of load.pieces) {
      assert.ok(piece.launch > load.pickup);
      assert.ok(piece.launch + 0.85 < tip);
    }
  }
}

// Sample all frames, including transitions between pickups and shots.
let prior = robotPose(0);
for (let frame = 0; frame <= END * 60; frame++) {
  const t = frame / 60;
  const pose = robotPose(t);
  const { x, y, yaw } = pose;
  const radius = 8.95 * (Math.abs(Math.cos(yaw)) + Math.abs(Math.sin(yaw)));
  assert.ok(
    x - radius >= 0 && y - radius >= 0 && x + radius <= 144 && y + radius <= 144,
    "Wall contact at " + t,
  );
  assert.ok(y + radius < 47.3 || x - radius > 96.5 || x + radius < 47.5, "Hive frame contact at " + t);
  assert.ok(Math.hypot(x - prior.x, y - prior.y) < 1.5, "Robot jump at " + t);
  assert.ok(commentary(t)[1]);
  prior = pose;
}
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
console.log("Season timings, robot clearance, game pieces and CAD groups passed.");
