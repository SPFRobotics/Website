// Both scenes use the same Three.js module. All robot geometry and paths are in
// metres, Y up, intake facing +Z. The field converts to inches at its boundary.
import * as T from "./vendor/three.module.min.js";
import { GLTFLoader } from "./vendor/GLTFLoader.js";
import { MeshoptDecoder } from "./vendor/meshopt_decoder.js";
import { RoomEnvironment } from "./vendor/RoomEnvironment.js";

export function studio(renderer, scene) {
  const pmrem = new T.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, 0.04).texture;
  scene.environmentIntensity = 0.65;
  room.dispose();
  pmrem.dispose();
  renderer.toneMapping = T.NeutralToneMapping;
}

// Rotation centres measured from the CAD, grouped by tools/rig-robot.mjs.
const axles = {
  roller: [0, 0.132, 0.132],
  liftLow: [0, 0.161, -0.054],
  liftHigh: [0, 0.236, -0.053],
  liftFront: [0, 0.198, 0.012],
  flyA: [-0.031, 0.217, -0.071],
  flyB: [-0.024, 0.186, -0.166],
  wheelFrontLeft: [0, 0.052, 0.088],
  wheelFrontRight: [0, 0.052, 0.088],
  wheelRearLeft: [0, 0.052, -0.175],
  wheelRearRight: [0, 0.052, -0.175],
};

// The CAD export omits the side number plates visible in the team photos.
function addPlates(model) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 184;
  const g = c.getContext("2d");
  g.fillStyle = "white";
  g.beginPath();
  g.roundRect(0, 0, c.width, c.height, 27);
  g.fill();
  g.fillStyle = "#1847b2";
  g.beginPath();
  g.roundRect(12, 12, 488, 160, 20);
  g.fill();
  g.fillStyle = "white";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = "bold 135px Arial, sans-serif";
  g.fillText("17670", 256, 100);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  const material = new T.MeshStandardMaterial({ map, alphaTest: 0.5, roughness: 0.62 });
  for (const direction of [-1, 1]) {
    const plate = new T.Mesh(new T.PlaneGeometry(0.198, 0.071), material);
    plate.name = "numberPlate";
    plate.rotation.y = (direction * Math.PI) / 2;
    plate.position.set(direction * 0.186, 0.257, -0.044);
    model.add(plate);
  }
}

export async function loadRobot(url) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const { scene: model } = await loader.loadAsync(url);
  const pivots = new Map(),
    surfaces = [];
  // Keep moving parts attached to their own real axles. Re-parenting is
  // done before scaling the match model into field units.
  for (const part of [...model.children]) {
    const name = part.name;
    if (axles[name]) {
      const pivot = new T.Group();
      pivot.position.set(...axles[name]);
      model.add(pivot);
      pivot.attach(part);
      pivots.set(name, pivot);
    }
    part.traverse((m) => {
      if (!m.isMesh) return;
      const mat = (m.material = m.material.clone());
      const glass = mat.transparent;
      mat.roughness = glass ? 0.26 : 0.44;
      mat.metalness = glass ? 0.04 : 0.38;
      mat.envMapIntensity = 1.1;
      if (name === "wedges") mat.color.set("#3965ff");
      if (name === "electronics") mat.color.set("#50546a");
      if (name.startsWith("wheel")) mat.color.set("#f5c949");
      if (name === "roller") mat.color.set("#393a45");
      m.castShadow = !glass;
      m.receiveShadow = true;
      surfaces.push({ name, mat, glass, base: mat.color.clone() });
    });
  }
  addPlates(model);
  function spin(seconds, distance = 0) {
    for (const [name, pivot] of pivots) {
      if (name.startsWith("wheel")) pivot.rotation.x = distance / 0.052;
      else if (name.startsWith("fly")) pivot.rotation.z = -seconds * 19;
      else pivot.rotation.x = seconds * (name === "roller" || name === "liftFront" ? 9 : -9);
    }
  }
  // Dim occluding chassis parts so a ball remains readable in the cutaway.
  function isolate(names) {
    for (const plate of model.children.filter((child) => child.name === "numberPlate"))
      plate.visible = !names.length;
    for (const { name, mat, glass, base } of surfaces) {
      const ghost = names.length > 0 && !names.includes(name);
      mat.transparent = ghost || glass;
      mat.depthWrite = !glass;
      mat.opacity = ghost ? 0.17 : 1;
      mat.color.set(ghost ? "#8599e0" : base);
      mat.emissive.set(!ghost && names.length ? "#211805" : "#000000");
    }
  }
  return { model, spin, isolate };
}

export const radii = { pollen: 0.0356, nectar: 0.0457 };
const vector = (x, y, z) => new T.Vector3(x, y, z);
const feed = new T.CatmullRomCurve3([
  vector(0.056, 0.036, 0.34),
  vector(0.056, 0.036, 0.2),
  vector(0.063, 0.043, 0.135),
  vector(0.085, 0.05, 0.062),
  vector(0.086, 0.089, 0.005),
  vector(0.086, 0.162, -0.021),
  vector(0.086, 0.237, -0.021),
  vector(0.076, 0.295, -0.045),
  vector(0.064, 0.286, -0.071),
  vector(0.056, 0.213, -0.071),
  vector(0.035, 0.158, -0.071),
  vector(-0.031, 0.133, -0.071),
]);

// The path through the opaque CAD is illustrative. The same release point
// is used to start the match trajectory, so the ball never jumps at handoff.
export function piecePosition(u, kind) {
  const r = radii[kind];
  if (u < 0.73) {
    const p = feed.getPointAt(Math.max(0, u / 0.73));
    p.y += (r - radii.pollen) * (1 - (2 * u) / 0.73);
    return p;
  }
  const radius = 0.0484 + r;
  const angle = Math.PI * (1.5 - 0.58 * Math.min(1, (u - 0.73) / 0.27));
  return vector(-0.031 + radius * Math.cos(angle), 0.217 + radius * Math.sin(angle), -0.071);
}

export function gamePiece(kind, detailed = false) {
  const color = kind === "pollen" ? "#ffcc15" : "#2160ff";
  const mat = new T.MeshStandardMaterial({
    color,
    roughness: 0.53,
    emissive: color,
    emissiveIntensity: 0.07,
  });
  if (detailed) {
    // Recessed spots follow the ball as it turns.
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 256;
    const g = c.getContext("2d");
    g.fillStyle = "white";
    g.fillRect(0, 0, c.width, c.height);
    for (let row = 1; row < 7; row++) {
      const y = row / 7,
        span = Math.sin(Math.PI * y),
        count = Math.round(10 * span);
      for (let j = 0; j < count; j++) {
        const x = ((j + (row % 2 ? 0.25 : 0.75)) / count) * c.width;
        g.beginPath();
        g.ellipse(x, y * c.height, 9 / span, 9, 0, 0, Math.PI * 2);
        g.fillStyle = "#414555";
        g.fill();
        g.lineWidth = 2;
        g.strokeStyle = "#ddd";
        g.stroke();
      }
    }
    mat.map = new T.CanvasTexture(c);
    mat.map.colorSpace = T.SRGBColorSpace;
    mat.bumpMap = mat.map;
    mat.bumpScale = 0.001;
  }
  return new T.Mesh(new T.SphereGeometry(radii[kind], detailed ? 56 : 16, detailed ? 36 : 10), mat);
}
