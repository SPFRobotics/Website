// Plays back a recorded match: the CAD robot for every team, each game
// piece where the physics left it, the hives, the people, and a camera that
// keeps the important part of the field in view.
import * as T from "./vendor/three.module.min.js";
import { buildArena } from "./arena.js";
import { addPlayers } from "./players.js";
import { studio, loadRobot, gamePiece } from "./cad.js";
import { sizes, hive, hiveX, smooth } from "./match-sim.js";

const IN = 1 / 0.0254;
const clamp = T.MathUtils.clamp;
const colors = { yellow: "#ffcc15", red: "#e3343c", blue: "#2160ff" };
const looks = [
  // 17670 and its partner on blue, two opponents on red.
  { plate: ["17670", "#1847b2"], colors: {} },
  { plate: ["", "#1847b2"], colors: { wedges: "#5b86ff", electronics: "#3c4050" } },
  { plate: ["", "#c8202e"], colors: { wedges: "#e0383e", roller: "#c8c9cf" } },
  { plate: ["", "#c8202e"], colors: { wedges: "#ff6a3d", electronics: "#3c4050" } },
];

// Read the recording at any time, blending neighbouring frames.
function reader(data) {
  const { fps } = data,
    B = data.kinds.length,
    R = data.teams.length;
  // Only frames the simulation has finished.
  function at(time) {
    const last = Math.max(0, data.ready);
    const f = clamp(time * fps, 0, last);
    const i = Math.floor(f);
    return [i, Math.min(i + 1, last), f - i];
  }
  const lerp = (a, b, k) => a + (b - a) * k;
  return {
    B,
    R,
    frame: (time) => Math.round(clamp(time * fps, 0, Math.max(0, data.ready))),
    ball(id, time, v) {
      const [i, j, k] = at(time),
        a = (i * B + id) * 3,
        b = (j * B + id) * 3,
        p = data.pos;
      // Don't blend across a teleport (a pickup or a load).
      const jump = Math.abs(p[b] - p[a]) + Math.abs(p[b + 2] - p[a + 2]) > 40;
      const s = jump ? Math.round(k) : k;
      return v.set(lerp(p[a], p[b], s), lerp(p[a + 1], p[b + 1], s), lerp(p[a + 2], p[b + 2], s));
    },
    spin(id, time, q) {
      const [i, j, k] = at(time),
        a = (i * B + id) * 4,
        b = (j * B + id) * 4,
        r = data.rot;
      const qa = new T.Quaternion(r[a], r[a + 1], r[a + 2], r[a + 3]);
      return q.copy(qa).slerp(new T.Quaternion(r[b], r[b + 1], r[b + 2], r[b + 3]), k);
    },
    robot(id, time, out = {}) {
      const [i, j, k] = at(time),
        a = (i * R + id) * 10,
        b = (j * R + id) * 10,
        r = data.robots;
      out.x = lerp(r[a], r[b], k);
      out.z = lerp(r[a + 1], r[b + 1], k);
      const turn = Math.atan2(Math.sin(r[b + 2] - r[a + 2]), Math.cos(r[b + 2] - r[a + 2]));
      out.yaw = r[a + 2] + turn * k;
      out.intake = lerp(r[a + 3], r[b + 3], k);
      out.lift = lerp(r[a + 4], r[b + 4], k);
      out.fly = lerp(r[a + 5], r[b + 5], k);
      out.wheels = [0, 1, 2, 3].map((w) => lerp(r[a + 6 + w], r[b + 6 + w], k));
      return out;
    },
    hive(side, time) {
      const [i, j, k] = at(time),
        s = side === "red" ? 0 : 1;
      return lerp(data.hives[i * 2 + s], data.hives[j * 2 + s], k);
    },
  };
}

export async function createField(box, data, urls) {
  const light = window.RR_LIGHT;
  const renderer = new T.WebGLRenderer({
    antialias: !light,
    powerPreference: light ? "low-power" : "high-performance",
  });
  const canvas = renderer.domElement;
  canvas.setAttribute(
    "aria-label",
    "A simulated BIOBUZZ match. Team 17670 is the blue robot with the honey ring around it.",
  );
  canvas.setAttribute("role", "img");
  // Light mode (js/device.js) draws at one pixel per CSS pixel and skips the shadows.
  renderer.setPixelRatio(Math.min(devicePixelRatio, light ? 1 : 1.5));
  renderer.shadowMap.enabled = !light;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene();
  scene.background = new T.Color("#171c33");
  scene.fog = new T.Fog("#171c33", 380, 820);
  studio(renderer, scene, 0.42);
  const { hives } = buildArena(renderer, scene);
  const read = reader(data);

  // ---- Robots -------------------------------------------------------------
  const robots = await Promise.all(
    looks.map(async (look) => {
      const robot = await loadRobot(urls.robot, look);
      robot.model.scale.setScalar(IN);
      scene.add(robot.model);
      return robot;
    }),
  );
  const poses = robots.map(() => ({}));
  // A honey ring under 17670.
  const ring = new T.Mesh(
    new T.RingGeometry(14, 15.6, 64),
    new T.MeshBasicMaterial({ color: "#ffc629", transparent: true, opacity: 0.9, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.renderOrder = 2;
  const glow = new T.Mesh(
    new T.CircleGeometry(15, 48),
    new T.MeshBasicMaterial({ color: "#ffc629", transparent: true, opacity: 0.16, depthWrite: false }),
  );
  glow.rotation.x = -Math.PI / 2;
  const marker = new T.Group();
  marker.add(ring, glow);
  scene.add(marker);

  // ---- Game pieces --------------------------------------------------------
  const looksFor = new Map();
  function pieceMaterial(kind, color) {
    const key = kind + color;
    if (!looksFor.has(key)) {
      const m = gamePiece(kind, true, colors[color]).material;
      m.map.anisotropy = 4;
      looksFor.set(key, m);
    }
    return looksFor.get(key);
  }
  const geometry = {
    pollen: new T.SphereGeometry(sizes.pollen, 28, 18),
    nectar: new T.SphereGeometry(sizes.nectar, 28, 18),
  };
  const balls = data.kinds.map((kind, id) => {
    const m = new T.Mesh(geometry[kind], pieceMaterial(kind, data.colors[id]));
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  });
  // Fading dots behind every piece in flight.
  const TRAIL = 14;
  const trail = new T.InstancedMesh(
    new T.SphereGeometry(0.62, 10, 8),
    new T.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false }),
    24 * TRAIL,
  );
  trail.frustumCulled = false;
  trail.count = 0;
  scene.add(trail);

  const people = addPlayers(scene, data);

  // ---- Camera ------------------------------------------------------------
  const camera = new T.PerspectiveCamera(30, 1, 2, 1600);
  const tips = data.events.filter((e) => e.type === "tip");
  const view = { mode: "broadcast", yaw: 0, pitch: 0, zoom: 1 };
  const eye = new T.Vector3(),
    look = new T.Vector3(),
    wantEye = new T.Vector3(),
    wantLook = new T.Vector3();
  let snap = true;
  const tmp = new T.Vector3();
  // Our robot, averaged over a second so the camera doesn't twitch.
  function settledRobot(time) {
    let x = 0,
      z = 0,
      n = 0;
    const pose = {};
    for (let k = -1; k <= 1; k += 0.2) {
      read.robot(0, time + k, pose);
      x += pose.x;
      z += pose.z;
      n++;
    }
    return tmp.set(x / n, 0, z / n).clone();
  }
  function direct(time, calm) {
    const ours = settledRobot(time);
    // Pull toward a hive for a few seconds around each tip.
    let pull = 0,
      pullX = 0;
    if (!calm)
      for (const tip of tips) {
        const w = smooth((time - tip.t + 3.2) / 1.4) * (1 - smooth((time - tip.t - 1.6) / 1.4));
        if (w > pull) {
          pull = w;
          pullX = hiveX[tip.side];
        }
      }
    const aspect = camera.aspect;
    // Narrow screens crop the people at the sides rather than shrink the field.
    const fit = aspect < 1 ? 1.4 : aspect < 1.4 ? 1.12 : 1;
    if (view.mode === "overhead") {
      wantLook.set(0, 0, 2);
      wantEye.set(0, 330 * fit, 70 * fit);
    } else if (view.mode === "follow") {
      // From the audience side, where nobody stands, a little toward the
      // middle so the hive stays in the background.
      wantLook.set(ours.x * 0.85, 9, ours.z * 0.85);
      wantLook.lerp(new T.Vector3(pullX, 30, 0), pull * 0.4);
      wantEye.set(clamp(ours.x * 0.7, -46, 46), 64 * fit, Math.max(ours.z, -20) + 96 * fit);
    } else {
      // Broadcast: the stands' view of the whole field.
      wantLook.set(ours.x * 0.18, 10, 4 + ours.z * 0.08);
      wantLook.lerp(new T.Vector3(pullX, 34, 0), pull * 0.55);
      const dist = (calm ? 300 : 300 - 70 * pull) * fit;
      wantEye.copy(wantLook).add(new T.Vector3(0.06, 0.6, 1).normalize().multiplyScalar(dist));
    }
    // Drag to orbit, wheel or pinch to zoom.
    tmp.copy(wantEye).sub(wantLook);
    const sph = new T.Spherical().setFromVector3(tmp);
    sph.theta += view.yaw;
    sph.phi = clamp(sph.phi - view.pitch, 0.12, 1.45);
    sph.radius = clamp(sph.radius * view.zoom, 60, 700);
    wantEye.copy(wantLook).add(tmp.setFromSpherical(sph));
  }

  // ---- Input ---------------------------------------------------------------
  const pointers = new Map();
  let pinch = 0,
    touched = 0;
  canvas.style.touchAction = "pan-y";
  canvas.addEventListener("pointerdown", (e) => {
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    canvas.setPointerCapture(e.pointerId);
    touched = performance.now();
  });
  canvas.addEventListener("pointermove", (e) => {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d0 = Math.hypot(a[0] - b[0], a[1] - b[1]);
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      const [c, d] = [...pointers.values()];
      const d1 = Math.hypot(c[0] - d[0], c[1] - d[1]);
      if (pinch && d0) view.zoom = clamp((view.zoom * d0) / d1, 0.35, 2.2);
      pinch = 1;
    } else {
      view.yaw -= (e.clientX - last[0]) * 0.006;
      view.pitch += (e.clientY - last[1]) * 0.004;
      view.pitch = clamp(view.pitch, -0.6, 0.9);
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
    }
    touched = performance.now();
  });
  const release = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = 0;
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener(
    "wheel",
    (e) => {
      if (!e.shiftKey && !e.ctrlKey) return;
      e.preventDefault();
      view.zoom = clamp(view.zoom * Math.exp((e.deltaY || e.deltaX) * 0.0012), 0.35, 2.2);
      touched = performance.now();
    },
    { passive: false },
  );
  box.prepend(canvas);

  // ---- Draw ---------------------------------------------------------------
  let width = 0,
    height = 0;
  const v = new T.Vector3(),
    q = new T.Quaternion(),
    prev = new T.Vector3();
  const color = new T.Color(),
    matrix = new T.Matrix4();
  function draw(time, dt, { calm = false } = {}) {
    if (width !== box.clientWidth || height !== box.clientHeight) {
      width = box.clientWidth;
      height = box.clientHeight;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      snap = true;
    }
    const frame = read.frame(time);
    for (const side of ["red", "blue"]) hives[side].pivot.rotation.x = read.hive(side, time);
    for (const [i, robot] of robots.entries()) {
      const p = read.robot(i, time, poses[i]);
      robot.model.position.set(p.x, 0, p.z);
      robot.model.rotation.y = p.yaw;
      robot.drive(calm ? { wheels: p.wheels } : p);
    }
    marker.position.set(poses[0].x, 0.12, poses[0].z);
    const beat = calm ? 0 : 0.5 + 0.5 * Math.sin(performance.now() / 380);
    ring.material.opacity = 0.65 + 0.3 * beat;
    glow.material.opacity = 0.1 + 0.08 * beat;

    let n = 0;
    for (const [id, m] of balls.entries()) {
      read.ball(id, time, m.position);
      read.spin(id, time, m.quaternion);
      if (light || calm || n >= trail.instanceMatrix.count / TRAIL) continue;
      // In flight: fast and off the ground.
      read.ball(id, time - 1 / 30, prev);
      const speed = prev.distanceTo(m.position) * 30;
      if (speed < 70 || m.position.y < sizes[data.kinds[id]] + 3) continue;
      color.set(colors[data.colors[id]]);
      for (let k = 1; k <= TRAIL; k++) {
        read.ball(id, time - k * 0.022, v);
        const s = 1 - k / (TRAIL + 2);
        matrix.makeScale(s, s, s).setPosition(v);
        trail.setMatrixAt(n * TRAIL + k - 1, matrix);
        trail.setColorAt(n * TRAIL + k - 1, color);
      }
      n++;
    }
    trail.count = n * TRAIL;
    trail.instanceMatrix.needsUpdate = true;
    if (trail.instanceColor) trail.instanceColor.needsUpdate = true;

    people.update(time, frame, poses);

    direct(time, calm);
    const k = snap ? 1 : 1 - Math.exp(-dt * (performance.now() - touched < 400 ? 14 : 2.6));
    eye.lerp(wantEye, k);
    look.lerp(wantLook, k);
    snap = false;
    camera.position.copy(eye);
    camera.lookAt(look);
    renderer.render(scene, camera);
    const moving = eye.distanceTo(wantEye) > 0.05;

    // Screen positions for the HTML labels, in -1..1.
    const tag = v.set(poses[0].x, 19, poses[0].z).project(camera);
    const hivePoints = {};
    for (const side of ["red", "blue"]) {
      const p = new T.Vector3(hiveX[side], hive.pivot + 30, 0).project(camera);
      hivePoints[side] = { x: p.x, y: p.y };
    }
    return { tag: { x: tag.x, y: tag.y, z: tag.z }, hives: hivePoints, moving };
  }
  return {
    draw,
    setView(mode) {
      view.mode = mode;
      view.yaw = view.pitch = 0;
      view.zoom = 1;
    },
    get view() {
      return view.mode;
    },
    snap() {
      snap = true;
    },
  };
}
