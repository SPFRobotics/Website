// Atmosphere for the robot tour: drifting pollen, glowing trails behind
// the balls, a flash at each launch, a scan line that builds the robot when
// it first comes into view, and part labels pinned to the model.
import * as T from "./vendor/three.module.min.js";
import { exitDirection, launchers, radii, rampPoint, sortingBar } from "./cad.js";

const honey = new T.Color("#ffc629"),
  sky = new T.Color("#8fb6ff");
const glow = (kind) => (kind === "pollen" ? honey : sky);

// Soft round sprites. Each point carries its own size (in metres) and alpha.
const pointVertex = `
  attribute float size;
  attribute float alpha;
  uniform float scale;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = scale * size / -mv.z;
    vAlpha = alpha;
  }`;
const pointFragment = `
  uniform vec3 color;
  uniform float strength;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - .5);
    float a = smoothstep(.5, .0, d);
    gl_FragColor = vec4(color + a * a * .35, a * a * vAlpha * strength);
  }`;
function sprites(count, color, scale) {
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute("size", new T.BufferAttribute(new Float32Array(count), 1));
  geometry.setAttribute("alpha", new T.BufferAttribute(new Float32Array(count), 1));
  const points = new T.Points(
    geometry,
    new T.ShaderMaterial({
      uniforms: { color: { value: color.clone() }, scale, strength: { value: 1 } },
      vertexShader: pointVertex,
      fragmentShader: pointFragment,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: T.AdditiveBlending,
    }),
  );
  points.frustumCulled = false;
  points.renderOrder = 5;
  return points;
}

// Pollen dust: a few hundred specks rising slowly around the robot.
function dust(scale) {
  const count = 150,
    position = new Float32Array(count * 3),
    seed = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const r = 0.22 + Math.random() ** 0.7 * 1.15,
      a = Math.random() * Math.PI * 2;
    position.set([Math.cos(a) * r, Math.random(), Math.sin(a) * r], i * 3);
    seed.set([Math.random(), Math.random(), Math.random(), Math.random() < 0.72 ? 0 : 1], i * 4);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.BufferAttribute(position, 3));
  geometry.setAttribute("seed", new T.BufferAttribute(seed, 4));
  const material = new T.ShaderMaterial({
    uniforms: { time: { value: 0 }, scale, fade: { value: 1 } },
    vertexShader: `
      attribute vec4 seed;
      uniform float time, scale;
      varying float vAlpha, vBlue;
      void main() {
        vec3 p = position;
        p.y = mod(p.y + time * (.012 + .03 * seed.x), 1.) * .95 - .04;
        p.x += sin(time * .31 + seed.y * 6.28) * .035;
        p.z += cos(time * .27 + seed.z * 6.28) * .035;
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = scale * (.0035 + .0065 * seed.z) / -mv.z;
        float edge = smoothstep(-.04, .12, p.y) * (1. - smoothstep(.62, .9, p.y));
        vAlpha = edge * (.45 + .55 * sin(time * 1.3 + seed.x * 40.));
        vBlue = seed.w;
      }`,
    fragmentShader: `
      uniform float fade;
      varying float vAlpha, vBlue;
      void main() {
        float d = length(gl_PointCoord - .5);
        float a = smoothstep(.5, 0., d);
        vec3 c = mix(vec3(1., .8, .3), vec3(.56, .72, 1.), vBlue);
        gl_FragColor = vec4(c, a * a * max(vAlpha, 0.) * fade * .85);
      }`,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  const points = new T.Points(geometry, material);
  points.frustumCulled = false;
  return points;
}

// The scan: a glowing sheet with a bright ring, rising through the robot.
function scanSheet() {
  const sheet = new T.Mesh(
    new T.PlaneGeometry(1.3, 1.3),
    new T.ShaderMaterial({
      uniforms: { strength: { value: 0 } },
      vertexShader:
        "varying vec2 v; void main(){ v = uv - .5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: `
        uniform float strength;
        varying vec2 v;
        void main() {
          float d = length(v);
          float ring = exp(-pow((d - .27) / .004, 2.)) + .3 * exp(-pow((d - .28) / .016, 2.));
          float fill = (1. - smoothstep(.0, .42, d)) * .22;
          float grid = step(.92, fract(v.x * 60.)) * .25 * (1. - smoothstep(.1, .3, d));
          gl_FragColor = vec4(1., .8, .26, (ring + fill + grid) * strength);
        }`,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
    }),
  );
  sheet.rotation.x = -Math.PI / 2;
  sheet.renderOrder = 6;
  return sheet;
}

// Labels for each chapter: an anchor on the model and the real part name.
// Anchors are part names, or a launcher's measured position.
const notes = {
  full: [
    ["intake", "Intake"],
    ["@pollen", "Pollen launcher"],
    ["@nectar", "Nectar launcher"],
  ],
  wedges: [["wedges", "Blue wedges"]],
  intake: [
    ["roller", "Green hub"],
    ["tubing", "Surgical tubing"],
  ],
  transfer: [
    ["liftLow", "Tubing rollers"],
    ["#bar", "Sorting bar"],
  ],
  launcher: [
    ["gateNectar", "Nectar gate"],
    ["gatePollen", "Pollen gate"],
    ["@nectar", "Nectar flywheel"],
  ],
  flower: [["#ramp", "Flower ramp"]],
  camera: [["vision", "Limelight camera"]],
  hubs: [["electronics", "Control and Expansion Hubs"]],
  drive: [["wheelFrontLeft", "Mecanum wheel"]],
};

export function createFx({ scene, renderer, robot, cam, stage, target }) {
  const scale = { value: 600 };
  const field = dust(scale);
  scene.add(field);

  // Trails: the last positions of each ball, shrinking and fading.
  const LENGTH = 26;
  const trails = {};
  for (const kind of ["pollen", "nectar"]) {
    const points = sprites(LENGTH, glow(kind), scale);
    points.material.uniforms.strength.value = 0.7;
    scene.add(points);
    trails[kind] = { points, history: [] };
  }

  // Launch flash: a burst of light and sparks along the exit direction.
  const SPARKS = 18;
  const bursts = ["pollen", "nectar"].map((kind) => {
    const points = sprites(SPARKS + 1, glow(kind), scale);
    points.visible = false;
    scene.add(points);
    const dirs = [new T.Vector3()];
    for (let i = 0; i < SPARKS; i++)
      dirs.push(
        exitDirection
          .clone()
          .multiplyScalar(0.6 + Math.random() * 0.9)
          .add(
            new T.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(
              0.9,
            ),
          ),
      );
    return { kind, points, dirs, age: 1, origin: new T.Vector3() };
  });

  // Clip the whole robot at the scan height until the entrance has played.
  const cut = new T.Plane(new T.Vector3(0, -1, 0), 10);
  renderer.localClippingEnabled = true;
  robot.model.traverse((m) => {
    if (!m.isMesh) return;
    for (const mat of [m.material].flat()) {
      mat.clippingPlanes = [cut];
      mat.clipShadows = true;
    }
  });
  const sheet = scanSheet();
  sheet.visible = false;
  scene.add(sheet);
  let scan = null;

  // Part centres for labels, measured once in the model's own space.
  robot.model.updateMatrixWorld(true);
  const boxes = new Map();
  for (const mesh of robot.pickable) {
    const name = mesh.userData.part;
    if (!boxes.has(name)) boxes.set(name, new T.Box3());
    boxes.get(name).expandByObject(mesh);
  }
  function anchor(name) {
    if (name === "#bar")
      return new T.Vector3(...sortingBar.from).lerp(new T.Vector3(...sortingBar.to), 0.45);
    // The plate lowered in front, where the robot stops at the flower.
    if (name === "#ramp") return rampPoint(0.6, "pollen").setY(0.03).setX(0.12);
    if (name[0] === "@") {
      const l = launchers[name.slice(1)];
      return new T.Vector3(l.x, l.y, l.z);
    }
    const box = boxes.get(name);
    if (!box) return null;
    const c = box.getCenter(new T.Vector3());
    // Wedges come in a pair: label the one on the right.
    if (name === "wedges") c.x = box.max.x - 0.03;
    return c;
  }
  const layer = document.createElement("div");
  layer.className = "callouts";
  layer.setAttribute("aria-hidden", "true");
  stage.append(layer);
  let labels = [];
  function setNotes(id) {
    for (const old of labels) {
      old.el.classList.remove("in");
      setTimeout(() => old.el.remove(), 400);
    }
    labels = (notes[id] ?? [])
      .map(([name, text], i) => {
        const point = anchor(name);
        if (!point) return null;
        const el = document.createElement("div");
        el.className = "callout";
        el.innerHTML = '<i class="dot"></i><i class="lead"></i><b></b>';
        el.querySelector("b").textContent = text;
        el.style.setProperty("--delay", 0.55 + i * 0.18 + "s");
        layer.append(el);
        return { el, point, dir: null };
      })
      .filter(Boolean);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => labels.forEach((l) => l.el.classList.add("in"))),
    );
  }

  const screen = new T.Vector3(),
    middle = new T.Vector3(),
    world = new T.Vector3();
  function place(width, height) {
    // The renderer only updates the camera when it draws, so do it here.
    cam.updateMatrixWorld();
    middle.copy(target).project(cam);
    const mx = (middle.x * 0.5 + 0.5) * width,
      my = (-middle.y * 0.5 + 0.5) * height;
    const taken = [];
    for (const l of labels) {
      world.copy(l.point).add(robot.model.position);
      screen.copy(world).project(cam);
      const x = (screen.x * 0.5 + 0.5) * width,
        y = (-screen.y * 0.5 + 0.5) * height;
      // Point the leader away from the middle of the robot, smoothed so it
      // swings gently as the camera turns.
      let dx = x - mx,
        dy = y - my;
      const len = Math.hypot(dx, dy) || 1;
      dx /= len;
      dy = Math.min(dy / len, -0.35);
      if (l.dir) {
        l.dir[0] += (dx - l.dir[0]) * 0.08;
        l.dir[1] += (dy - l.dir[1]) * 0.08;
      } else l.dir = [dx || 1, dy];
      const [ux, uy] = l.dir;
      const n = Math.hypot(ux, uy) || 1,
        reach = Math.min(110, width * 0.11);
      const ex = (ux / n) * reach;
      let ey = (uy / n) * reach;
      // Keep the name on the stage: flip it to the other side of its
      // leader when it would run off the edge.
      const tag = (l.tag ??= l.el.querySelector("b").offsetWidth || 150) + 10;
      let left = ex < 0;
      if (!left && x + ex + tag > width - 16) left = true;
      else if (left && x + ex - tag < 16) left = false;
      // Lift a name clear of any placed before it.
      const from = x + ex + (left ? -tag : 0);
      for (let tries = 0; tries < 4; tries++) {
        const hit = taken.find(
          (b) => Math.abs(b.y - (y + ey)) < 34 && from < b.x + b.w && b.x < from + tag,
        );
        if (!hit) break;
        ey = hit.y - 36 - y;
      }
      taken.push({ x: from, y: y + ey, w: tag });
      l.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      l.el.style.setProperty("--len", Math.hypot(ex, ey).toFixed(1) + "px");
      l.el.style.setProperty("--angle", Math.atan2(ey, ex).toFixed(3) + "rad");
      l.el.style.setProperty("--ex", ex.toFixed(1) + "px");
      l.el.style.setProperty("--ey", ey.toFixed(1) + "px");
      l.el.classList.toggle("left", left);
      l.el.hidden = screen.z > 1 || x < 0 || y < 0 || x > width || y > height;
    }
  }

  let time = 0;
  return {
    resize(width, height) {
      scale.value = renderer.domElement.height / (2 * Math.tan(T.MathUtils.degToRad(cam.fov / 2)));
      place(width, height);
    },
    // Hide the robot until the scan plays; calm shows it straight away.
    hold(calm) {
      cut.constant = calm ? 10 : -0.02;
    },
    entrance(done) {
      scan = { t: 0, done };
      sheet.visible = true;
    },
    get scanning() {
      return !!scan;
    },
    launch(kind, origin) {
      const burst = bursts.find((b) => b.kind === kind);
      burst.age = 0;
      burst.origin.copy(origin);
      burst.points.visible = true;
    },
    setChapter: setNotes,
    // Called every frame after the balls move.
    update(dt, still, balls, width, height) {
      if (!still) time += dt;
      field.material.uniforms.time.value = time;

      if (scan) {
        scan.t += still ? 10 : dt;
        const p = Math.min(1, scan.t / 2.1),
          e = p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2;
        const h = -0.03 + e * 0.56;
        cut.constant = p >= 1 ? 10 : h;
        sheet.position.y = h;
        sheet.material.uniforms.strength.value = Math.min(1, p * 6) * (1 - Math.max(0, p - 0.8) / 0.2);
        if (p >= 1) {
          scan.done?.();
          scan = null;
          sheet.visible = false;
        }
      }

      for (const kind in trails) {
        const { points, history } = trails[kind],
          mesh = balls[kind];
        if (still || !mesh.visible) history.length = 0;
        else {
          history.unshift(mesh.position.clone());
          history.length = Math.min(history.length, LENGTH);
        }
        const g = points.geometry;
        const pos = g.attributes.position.array,
          size = g.attributes.size.array,
          alpha = g.attributes.alpha.array;
        for (let i = 0; i < LENGTH; i++) {
          const h = history[i],
            f = 1 - i / LENGTH;
          if (h) pos.set([h.x, h.y, h.z], i * 3);
          // A thin streak that starts behind the ball, so the ball's own
          // outline stays round.
          const clear = h && h.distanceTo(mesh.position) > radii[kind] * 1.1;
          size[i] = clear ? radii[kind] * 0.75 * f : 0;
          alpha[i] = clear ? f * 0.5 * (mesh.userData.fade ?? 1) : 0;
        }
        g.attributes.position.needsUpdate =
          g.attributes.size.needsUpdate =
          g.attributes.alpha.needsUpdate =
            true;
      }

      for (const burst of bursts) {
        if (!burst.points.visible) continue;
        burst.age += dt / 0.55;
        if (still || burst.age >= 1) {
          burst.points.visible = false;
          continue;
        }
        const a = burst.age,
          g = burst.points.geometry;
        const pos = g.attributes.position.array,
          size = g.attributes.size.array,
          alpha = g.attributes.alpha.array;
        burst.dirs.forEach((d, i) => {
          const reach = i ? 0.16 * (1 - (1 - a) ** 3) : 0;
          pos.set(
            [burst.origin.x + d.x * reach, burst.origin.y + d.y * reach, burst.origin.z + d.z * reach],
            i * 3,
          );
          size[i] = i ? 0.012 * (1 - a) : 0.2 * (0.4 + a) * (1 - a);
          alpha[i] = i ? (1 - a) ** 1.5 : (1 - a) ** 2 * 1.4;
        });
        g.attributes.position.needsUpdate =
          g.attributes.size.needsUpdate =
          g.attributes.alpha.needsUpdate =
            true;
      }

      place(width, height);
      return !!scan || bursts.some((b) => b.points.visible);
    },
  };
}
