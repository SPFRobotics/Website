// Both scenes use the same Three.js module. All robot geometry and paths are in
// metres, Y up, intake facing +Z. The field converts to inches at its boundary.
import * as T from "./vendor/three.module.min.js";
import { GLTFLoader } from "./vendor/GLTFLoader.js";
import { MeshoptDecoder } from "./vendor/meshopt_decoder.js";
import { RoomEnvironment } from "./vendor/RoomEnvironment.js";

export function studio(renderer, scene, intensity = 0.65) {
  const pmrem = new T.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, 0.04).texture;
  scene.environmentIntensity = intensity;
  room.dispose();
  pmrem.dispose();
  renderer.toneMapping = T.NeutralToneMapping;
}

// The CAD export stores one flat colour per part in a small palette texture.
// Turn each palette colour into a finish: aluminium, steel, black plastic,
// coloured plastic or clear polycarbonate.
function finishes(map) {
  const image = map?.image;
  if (!image?.width) return null;
  const c = document.createElement("canvas");
  c.width = image.width;
  c.height = image.height;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(image, 0, 0);
  const src = g.getImageData(0, 0, c.width, c.height).data;
  const out = new Uint8Array(src.length);
  const wheel = new Uint8ClampedArray(src);
  for (let i = 0; i < src.length; i += 4) {
    const [r, gr, b, a] = [src[i], src[i + 1], src[i + 2], src[i + 3]];
    const max = Math.max(r, gr, b),
      min = Math.min(r, gr, b);
    const saturation = max ? (max - min) / max : 0,
      value = max / 255;
    let rough = 0.45,
      metal = 0;
    if (a < 250) rough = 0.12;
    else if (saturation < 0.12 && value > 0.78) [rough, metal] = [0.34, 0.86];
    else if (saturation < 0.12 && value > 0.3) [rough, metal] = [0.3, 0.8];
    else if (saturation < 0.12) [rough, metal] = [0.55, 0.1];
    out[i + 1] = rough * 255;
    out[i + 2] = metal * 255;
    out[i + 3] = 255;
    // Mecanum rollers are black rubber in the photos; the CAD has them grey.
    if (saturation < 0.12) wheel.set([34, 35, 38], i);
  }
  const pbr = new T.DataTexture(out, c.width, c.height);
  pbr.needsUpdate = true;
  g.putImageData(new ImageData(wheel, c.width, c.height), 0, 0);
  const wheelMap = new T.CanvasTexture(c);
  for (const t of [pbr, wheelMap]) {
    t.magFilter = t.minFilter = T.NearestFilter;
    t.flipY = false;
    t.generateMipmaps = false;
  }
  wheelMap.colorSpace = T.SRGBColorSpace;
  return { pbr, wheelMap };
}

function label(text, fill) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 184;
  const g = c.getContext("2d");
  g.fillStyle = "white";
  g.beginPath();
  g.roundRect(0, 0, c.width, c.height, 27);
  g.fill();
  g.fillStyle = fill;
  g.beginPath();
  g.roundRect(12, 12, 488, 160, 20);
  g.fill();
  g.fillStyle = "white";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = "bold 135px Arial, sans-serif";
  if (text) g.fillText(text, 256, 100);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

// The CAD export omits the side number plates visible in the team photos.
function addPlates(model, text, fill) {
  const material = new T.MeshStandardMaterial({ map: label(text, fill), roughness: 0.62 });
  for (const direction of [-1, 1]) {
    const plate = new T.Mesh(new T.PlaneGeometry(0.198, 0.071), material);
    plate.name = "numberPlate";
    plate.rotation.y = (direction * Math.PI) / 2;
    plate.position.set(direction * 0.186, 0.257, -0.044);
    model.add(plate);
  }
  return material;
}

// Smooth flywheels hide their spin, so mark both faces like a painted stripe.
function spinMarks(group, pivot) {
  const box = new T.Box3(),
    v = new T.Vector3();
  group.updateWorldMatrix(true, true);
  group.traverse((m) => {
    if (!m.isMesh) return;
    const pos = m.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      if (Math.hypot(v.x - pivot.position.x, v.y - pivot.position.y) > 0.04) box.expandByPoint(v);
    }
  });
  if (box.isEmpty()) return;
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d");
  g.translate(128, 128);
  for (const color of ["#ffffff", "#ffc629"]) {
    g.fillStyle = color;
    g.fillRect(-9, -126, 18, 70);
    g.rotate(Math.PI);
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  const material = new T.MeshStandardMaterial({ map, transparent: true, roughness: 0.5 });
  for (const [z, turn] of [
    [box.max.z + 0.0007, 0],
    [box.min.z - 0.0007, Math.PI],
  ]) {
    const disc = new T.Mesh(new T.CircleGeometry(0.046, 40), material);
    disc.position.set(0, 0, z);
    disc.rotation.y = turn;
    pivot.add(disc);
  }
}

// Surgical tubing is soft. Each tube bends back over whatever it hits, then
// springs straight again. A tube stays in the plane of its hub, so its centre
// line is a curve in (y, z) swept with a small circle.
function flexTubes({ pivot, tubes }, material) {
  const [, ay, az] = pivot;
  const RADIUS = 0.0047,
    SEG = 9,
    SIDES = 8;
  const perTube = (SEG + 1) * SIDES + 1;
  const position = new Float32Array(tubes.length * perTube * 3);
  const normal = new Float32Array(position.length);
  const index = [];
  tubes.forEach((_, t) => {
    const base = t * perTube;
    for (let k = 0; k < SEG; k++)
      for (let j = 0; j < SIDES; j++) {
        const a = base + k * SIDES + j,
          b = base + k * SIDES + ((j + 1) % SIDES);
        index.push(a, a + SIDES, b, b, a + SIDES, b + SIDES);
      }
    const tip = base + perTube - 1;
    for (let j = 0; j < SIDES; j++)
      index.push(base + SEG * SIDES + j, tip, base + SEG * SIDES + ((j + 1) % SIDES));
  });
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.BufferAttribute(position, 3).setUsage(T.DynamicDrawUsage));
  geometry.setAttribute("normal", new T.BufferAttribute(normal, 3).setUsage(T.DynamicDrawUsage));
  geometry.setIndex(index);
  const mesh = new T.Mesh(geometry, material);
  mesh.name = "tubing";
  mesh.frustumCulled = false;
  mesh.castShadow = mesh.receiveShadow = true;
  const bend = new Float32Array(tubes.length),
    speed = new Float32Array(tubes.length);
  const ys = new Float32Array(SEG + 1),
    zs = new Float32Array(SEG + 1);
  // Centre line for one tube at hub angle a with bend b (trailing the spin).
  function line(tube, a, b) {
    const [, start, near, far] = tube;
    const phi = start + a,
      step = (far - near) / SEG;
    ys[0] = ay - near * Math.sin(phi);
    zs[0] = az + near * Math.cos(phi);
    for (let k = 1; k <= SEG; k++) {
      const u = (k - 0.5) / SEG,
        p = phi - b * (2 * u - u * u);
      ys[k] = ys[k - 1] - step * Math.sin(p);
      zs[k] = zs[k - 1] + step * Math.cos(p);
    }
  }
  function blocked(x, spheres) {
    for (let k = 2; k <= SEG; k++) {
      if (ys[k] < RADIUS) return true;
      for (const s of spheres) {
        const dx = x - s.x,
          reach = s.r + RADIUS;
        const dy = ys[k] - s.y,
          dz = zs[k] - s.z;
        if (dy * dy + dz * dz < reach * reach - dx * dx) return true;
      }
    }
    return false;
  }
  function write(t, x) {
    let o = t * perTube * 3;
    for (let k = 0; k <= SEG; k++) {
      const n = Math.min(k, SEG - 1);
      let ty = ys[n + 1] - ys[n],
        tz = zs[n + 1] - zs[n];
      const len = Math.hypot(ty, tz) || 1;
      ty /= len;
      tz /= len;
      for (let j = 0; j < SIDES; j++) {
        const psi = (j / SIDES) * Math.PI * 2,
          c = Math.cos(psi),
          s = Math.sin(psi);
        // Cross-section axes: the in-plane normal (0, tz, -ty) and the hub axis.
        const nx = s,
          ny = c * tz,
          nz = -c * ty;
        normal[o] = nx;
        normal[o + 1] = ny;
        normal[o + 2] = nz;
        position[o++] = x + RADIUS * nx;
        position[o++] = ys[k] + RADIUS * ny;
        position[o++] = zs[k] + RADIUS * nz;
      }
      if (k === SEG) {
        normal[o] = 0;
        normal[o + 1] = ty;
        normal[o + 2] = tz;
        position[o++] = x;
        position[o++] = ys[k] + ty * RADIUS * 0.7;
        position[o++] = zs[k] + tz * RADIUS * 0.7;
      }
    }
  }
  // spheres: [{x, y, z, r}] in robot coordinates. dt in seconds.
  function update(angle, spheres = [], dt = 1 / 60) {
    const time = Math.min(Math.max(dt, 0), 0.1);
    const steps = Math.max(1, Math.ceil(time * 120)),
      h = time / steps;
    tubes.forEach((tube, t) => {
      const x = tube[0];
      let goal = 0;
      const near = spheres.filter(
        (s) =>
          Math.abs(x - s.x) < s.r + RADIUS && Math.hypot(s.y - ay, s.z - az) < tube[3] + s.r + RADIUS,
      );
      if (near.length) {
        line(tube, angle, 0);
        while (goal < 2.6 && blocked(x, near)) line(tube, angle, (goal += 0.08));
      }
      for (let i = 0; i < steps; i++) {
        speed[t] += (420 * (goal - bend[t]) - 13 * speed[t]) * h;
        bend[t] += speed[t] * h;
        if (bend[t] < goal) {
          bend[t] = goal;
          speed[t] = Math.max(speed[t], 0);
        }
      }
      line(tube, angle, bend[t]);
      write(t, x);
    });
    geometry.attributes.position.needsUpdate = geometry.attributes.normal.needsUpdate = true;
  }
  update(0);
  return { mesh, update };
}

const xray = new T.MeshBasicMaterial({
  color: "#ffc629",
  transparent: true,
  opacity: 0.16,
  depthWrite: false,
  depthFunc: T.GreaterDepth,
  blending: T.AdditiveBlending,
});
const dimmed = new T.Color("#566091");
// Small moving parts that should stay visible through the frame when selected.
const seeThrough = new Set(["roller", "liftLow", "liftHigh", "liftFront", "flyA", "flyB"]);
const tints = {
  wedges: "#3d64ff",
  electronics: "#50546a",
  roller: "#3fae5a",
  tubing: "#2a2c33",
};

// The camera in the CAD export is a rough box with a scrambled texture.
// Draw the Limelight 3A in its place: dark face, bronze sides, lens, LEDs
// and the name. Its pose was measured from the export: 72 x 48 x 17 mm,
// tilted up and facing the robot's left side.
const lime = {
  center: new T.Vector3(0.0098, 0.3622, -0.0833),
  right: new T.Vector3(0, 0, 1),
  up: new T.Vector3(0.759, 0.652, 0),
  out: new T.Vector3(-0.652, 0.759, 0),
  size: [0.0721, 0.0482, 0.0171],
};
function insideLime(p) {
  const d = p.clone().sub(lime.center);
  return (
    Math.abs(d.dot(lime.right)) < 0.039 &&
    Math.abs(d.dot(lime.up)) < 0.027 &&
    Math.abs(d.dot(lime.out)) < 0.013
  );
}
// Drop the export's camera triangles, keeping the mount it sits on.
function trimCamera(mesh) {
  const g = mesh.geometry,
    pos = g.attributes.position,
    index = g.index?.array;
  if (!index) return;
  mesh.updateWorldMatrix(true, false);
  const world = [];
  const v = new T.Vector3();
  for (let i = 0; i < pos.count; i++)
    world.push(insideLime(v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld)));
  const keep = [];
  for (let i = 0; i < index.length; i += 3)
    if (!(world[index[i]] && world[index[i + 1]] && world[index[i + 2]]))
      keep.push(index[i], index[i + 1], index[i + 2]);
  g.setIndex(keep);
}
function wordmark() {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = "#f4f4f2";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = "500 96px Arial, sans-serif";
  g.letterSpacing = "30px";
  g.fillText("LIMELIGHT", 527, 68);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}
function limelight() {
  const [w, h, depth] = lime.size,
    bevel = 0.0012,
    corner = 0.003;
  const shape = new T.Shape();
  const x = w / 2 - bevel,
    y = h / 2 - bevel;
  shape.moveTo(-x + corner, -y);
  shape.lineTo(x - corner, -y);
  shape.quadraticCurveTo(x, -y, x, -y + corner);
  shape.lineTo(x, y - corner);
  shape.quadraticCurveTo(x, y, x - corner, y);
  shape.lineTo(-x + corner, y);
  shape.quadraticCurveTo(-x, y, -x, y - corner);
  shape.lineTo(-x, -y + corner);
  shape.quadraticCurveTo(-x, -y, -x + corner, -y);
  const body = new T.ExtrudeGeometry(shape, {
    depth: depth - 2 * bevel,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 6,
  });
  body.translate(0, 0, -(depth - 2 * bevel) / 2);
  const face = new T.MeshStandardMaterial({ color: "#26272b", roughness: 0.5, metalness: 0.55 }),
    bronze = new T.MeshStandardMaterial({ color: "#b08a64", roughness: 0.32, metalness: 0.9 }),
    black = new T.MeshStandardMaterial({ color: "#060607", roughness: 0.7, metalness: 0 }),
    gloss = new T.MeshStandardMaterial({ color: "#07080b", roughness: 0.06, metalness: 0.2 }),
    ring = new T.MeshStandardMaterial({ color: "#45464c", roughness: 0.28, metalness: 0.85 });
  const group = new T.Group();
  group.add(new T.Mesh(body, [face, bronze]));
  const front = depth / 2 + 0.0002;
  const disc = (radius, material, u, v, z = 0) => {
    const m = new T.Mesh(new T.CircleGeometry(radius, 32), material);
    m.position.set(u, v, front + z);
    group.add(m);
    return m;
  };
  // Screw holes in the corners.
  for (const [u, v] of [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ])
    disc(0.0017, black, u * 0.0312, v * 0.0193);
  // Lens: a metal barrel with glass in it.
  const barrel = new T.Mesh(new T.CylinderGeometry(0.0062, 0.0066, 0.003, 40), ring);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(-0.004, 0.006, front + 0.0015);
  group.add(barrel);
  disc(0.0047, gloss, -0.004, 0.006, 0.0031);
  disc(
    0.0022,
    new T.MeshStandardMaterial({ color: "#0d1430", roughness: 0.04, metalness: 0.3 }),
    -0.004,
    0.006,
    0.0032,
  );
  // Two illumination LEDs and the blue status light.
  disc(0.0018, ring, 0.0105, 0.0108);
  disc(0.0012, gloss, 0.0105, 0.0108, 0.0001);
  disc(0.0018, ring, 0.0105, 0.0012);
  disc(0.0012, gloss, 0.0105, 0.0012, 0.0001);
  disc(0.001, new T.MeshBasicMaterial({ color: "#5aa2ff" }), 0.0168, 0.006);
  const name = new T.Mesh(
    new T.PlaneGeometry(0.054, 0.0068),
    new T.MeshBasicMaterial({ map: wordmark(), transparent: true, depthWrite: false }),
  );
  name.position.set(0, -0.0128, front + 0.0001);
  group.add(name);
  group.matrix.makeBasis(lime.right, lime.up, lime.out).setPosition(lime.center);
  group.matrix.decompose(group.position, group.quaternion, group.scale);
  group.traverse((m) => (m.userData.own = true));
  return group;
}

// options.flex draws bending tubes instead of the rigid CAD tubing.
// options.marks paints the flywheels. options.plate sets the side plates.
// options.colors replaces part colours, e.g. { wedges: "#d8333b" }.
export async function loadRobot(url, options = {}) {
  const { flex = false, marks = false, plate = ["17670", "#1847b2"], colors = {} } = options;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const { scene: model } = await loader.loadAsync(url);
  let maps, tubing;
  const pivots = new Map(),
    parts = new Map(),
    surfaces = [],
    pickable = [];
  // Keep moving parts attached to their own real axles. Re-parenting is
  // done before scaling the match model into field units.
  for (const part of [...model.children]) {
    const name = part.name;
    parts.set(name, part);
    if (part.userData.pivot) {
      const pivot = new T.Group();
      pivot.name = name + "Axle";
      pivot.position.fromArray(part.userData.pivot);
      pivot.userData.axis = part.userData.axis;
      model.add(pivot);
      pivot.attach(part);
      pivots.set(name, pivot);
    }
    // The tour's close-up gets a proper camera.
    if (flex && name === "vision") {
      part.traverse((m) => m.isMesh && trimCamera(m));
      part.attach(limelight());
    }
    part.traverse((m) => {
      if (!m.isMesh) return;
      if (m.userData.own) {
        m.castShadow = true;
        m.userData.part = name;
        pickable.push(m);
        for (const mat of [m.material].flat())
          surfaces.push({ name, mat, glass: !!mat.map, base: mat.color.clone() });
        return;
      }
      maps ??= finishes(m.material.map);
      const mat = (m.material = m.material.clone());
      const glass = mat.transparent;
      if (maps) {
        mat.roughnessMap = mat.metalnessMap = maps.pbr;
        mat.roughness = mat.metalness = 1;
        if (name.startsWith("wheel")) mat.map = maps.wheelMap;
      } else {
        mat.roughness = glass ? 0.26 : 0.44;
        mat.metalness = glass ? 0.04 : 0.38;
      }
      mat.envMapIntensity = 1.1;
      const tint = colors[name] ?? tints[name];
      if (tint) mat.color.set(tint);
      m.castShadow = !glass;
      m.receiveShadow = true;
      m.userData.part = name;
      if (!glass) pickable.push(m);
      surfaces.push({ name, mat, glass, base: mat.color.clone() });
      if (!glass && seeThrough.has(name)) {
        const ghost = new T.Mesh(m.geometry, xray);
        ghost.visible = false;
        ghost.renderOrder = 3;
        ghost.userData.ghostOf = name;
        m.add(ghost);
      }
    });
    if (marks && name.startsWith("fly")) spinMarks(part, pivots.get(name));
  }
  const rigid = parts.get("tubing");
  if (flex && rigid?.userData.tubes) {
    rigid.visible = false;
    const mat = new T.MeshStandardMaterial({ color: "#1c1d22", roughness: 0.38, metalness: 0 });
    tubing = flexTubes(rigid.userData, mat);
    tubing.mesh.userData.part = "tubing";
    model.add(tubing.mesh);
    pickable.push(tubing.mesh);
    surfaces.push({ name: "tubing", mat, glass: false, base: mat.color.clone() });
    const ghost = new T.Mesh(tubing.mesh.geometry, xray);
    ghost.visible = false;
    ghost.renderOrder = 3;
    ghost.frustumCulled = false;
    ghost.userData.ghostOf = "tubing";
    tubing.mesh.add(ghost);
  }
  const plateMaterial = addPlates(model, ...plate);
  const sign = { liftFront: 1, liftLow: -1, liftHigh: -1 };
  const wheelOrder = ["wheelFrontLeft", "wheelFrontRight", "wheelRearLeft", "wheelRearRight"];
  let intakeAngle = 0;
  // Angles in radians. wheels: [frontLeft, frontRight, rearLeft, rearRight].
  function drive({ intake = 0, lift = 0, fly = 0, wheels = null }) {
    intakeAngle = intake;
    for (const [name, pivot] of pivots) {
      if (name.startsWith("wheel")) {
        if (wheels) pivot.rotation.x = wheels[wheelOrder.indexOf(name)];
      } else if (pivot.userData.axis === "z") pivot.rotation.z = -fly;
      else if (name === "roller" || name === "tubing") pivot.rotation.x = intake;
      else pivot.rotation.x = (sign[name] ?? 1) * lift;
    }
  }
  function spin(seconds, distance = 0) {
    const w = distance / 0.052;
    drive({ intake: seconds * 9, lift: seconds * 9, fly: seconds * 19, wheels: [w, w, w, w] });
  }
  let focus = [],
    hovered = [],
    fading = false;
  // Each surface eases toward dimmed (1) or lit (0) over about half a
  // second, so highlights fade between chapters instead of snapping.
  // dt = Infinity jumps straight there.
  function paint(dt = Infinity) {
    const k = dt === Infinity ? 1 : 1 - Math.exp(-dt * 7);
    fading = false;
    for (const surface of surfaces) {
      const { name, mat, glass, base } = surface;
      const want = focus.length > 0 && !focus.includes(name) ? 1 : 0;
      let level = (surface.level ?? want) + (want - (surface.level ?? want)) * k;
      if (Math.abs(want - level) < 0.004) level = want;
      else fading = true;
      surface.level = level;
      mat.color.copy(base);
      if (!glass) mat.color.lerp(dimmed, 0.62 * level);
      mat.envMapIntensity = 1.1 - 0.55 * level;
      mat.emissive?.set(
        hovered.includes(name) ? "#4a3a10" : focus.length && !want ? "#160f02" : "#000000",
      );
    }
    model.traverse((m) => {
      if (m.userData.ghostOf) m.visible = focus.includes(m.userData.ghostOf);
    });
  }
  return {
    model,
    pivots,
    pickable,
    plateMaterial,
    drive,
    spin,
    // Fade everything except the named parts, and let those show through.
    // With fade, call fade(dt) every frame until it returns false.
    isolate(names, fade = false) {
      focus = names;
      for (const p of model.children.filter((child) => child.name === "numberPlate"))
        p.visible = !names.length;
      paint(fade ? 0 : Infinity);
      fading ||= fade;
    },
    fade(dt) {
      if (fading) paint(dt);
      return fading;
    },
    hover(names) {
      if (names.join() === hovered.join()) return;
      hovered = names;
      paint(0);
    },
    // Bend the tubes against balls ({x, y, z, r} in metres) and the floor.
    flex(spheres, dt) {
      tubing?.update(intakeAngle, spheres, dt);
    },
  };
}

export const radii = { pollen: 0.0356, nectar: 0.0457 };
// The two measured launchers: flywheel axle and wheel radius. Pollen goes
// to the wheel in the middle of the robot (flyA), alliance nectar to the
// wider wheel at the back (flyB). Each ball is squeezed a few millimetres
// against the curved hood as it wraps around its wheel.
export const launchers = {
  pollen: { x: -0.0278, y: 0.2114, z: -0.071, r: 0.048 },
  nectar: { x: -0.028, y: 0.1929, z: -0.164, r: 0.048 },
};
export const flywheel = launchers.pollen;
export const squeeze = 0.004;
const vector = (x, y, z) => new T.Vector3(x, y, z);
// Both pieces share the intake and the lift, then split at the top.
const shared = [
  vector(0.056, 0.036, 0.34),
  vector(0.056, 0.036, 0.2),
  vector(0.063, 0.043, 0.135),
  vector(0.085, 0.05, 0.062),
  vector(0.086, 0.089, 0.005),
  vector(0.086, 0.162, -0.021),
  vector(0.086, 0.237, -0.021),
];
const under = (kind) => {
  const l = launchers[kind];
  return vector(l.x, l.y - l.r - radii[kind] + squeeze, l.z);
};
const feeds = {
  pollen: new T.CatmullRomCurve3([
    ...shared,
    vector(0.076, 0.295, -0.045),
    vector(0.064, 0.286, -0.071),
    vector(0.056, 0.213, -0.071),
    vector(0.035, 0.158, -0.071),
    under("pollen"),
  ]),
  nectar: new T.CatmullRomCurve3([
    ...shared,
    vector(0.08, 0.292, -0.06),
    vector(0.07, 0.286, -0.12),
    vector(0.058, 0.215, -0.164),
    vector(0.035, 0.145, -0.164),
    under("nectar"),
  ]),
};

// The path through the opaque CAD is illustrative. The same release point
// is used to start the match trajectory, so the ball never jumps at handoff.
export function piecePosition(u, kind) {
  const r = radii[kind],
    l = launchers[kind];
  if (u < 0.73) {
    const p = feeds[kind].getPointAt(Math.max(0, u / 0.73));
    // The bigger nectar rolls on the floor too, then joins its own route.
    p.y += (r - radii.pollen) * Math.max(0, 1 - u / 0.3);
    return p;
  }
  const radius = l.r + r - squeeze;
  const angle = Math.PI * (1.5 - 0.58 * Math.min(1, (u - 0.73) / 0.27));
  return vector(l.x + radius * Math.cos(angle), l.y + radius * Math.sin(angle), l.z);
}
// Direction of travel as the ball leaves the launcher (robot coordinates).
export const exitDirection = vector(Math.sin(0.08 * Math.PI), Math.cos(0.08 * Math.PI), 0);

export function gamePiece(kind, detailed = false, color = kind === "pollen" ? "#ffcc15" : "#2160ff") {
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
