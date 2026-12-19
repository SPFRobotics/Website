// Atmosphere for the robot tour: drifting pollen, glowing trails behind
// the balls, a flash at each launch, and part labels pinned to the model.
import * as T from "./vendor/three.module.min.js";
import { exitDirection, launchers, radii, sortingBar } from "./cad.js";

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

// Hints in metres in the resting CAD pose. Bind each one to the nearest
// triangle on that part once, before the hinges and wheels start moving.
const notes = {
  full: [
    ["roller", "Intake", [0, 0.132, 0.138]],
    ["flyB", "Pollen launcher", launchers.pollen],
    ["flyA", "Nectar launcher", launchers.nectar],
  ],
  wedges: [["wedges", "Blue wedges", [0.19, 0.05, 0.2]]],
  intake: [
    ["roller", "Green hub", [-0.06, 0.132, 0.138]],
    ["tubing", "Surgical tubing", [0.099, 0.132, 0.138]],
  ],
  transfer: [
    ["liftLow", "Tubing rollers", [0.11, 0.16, -0.054]],
    [
      "transfer",
      "Sorting bar",
      new T.Vector3(...sortingBar.from).lerp(new T.Vector3(...sortingBar.to), 0.45),
    ],
  ],
  launcher: [
    ["gateNectar", "Nectar gate", [0.012, 0.13, -0.073]],
    ["gatePollen", "Pollen gate", [0.03, 0.13, -0.164]],
    ["flyA", "Nectar flywheel", launchers.nectar],
  ],
  flower: [["flower", "Flower ramp", [0.1, 0.368, 0.147]]],
  camera: [["vision", "Limelight camera", [0.007, 0.375, -0.087]]],
  hubs: [["electronics", "Control and Expansion Hubs", [0.17, 0.27, -0.06]]],
  drive: [["wheelFrontLeft", "Mecanum wheel", [-0.224, 0.052, 0.089]]],
};

function bindAnchor(meshes, part, hint) {
  const target = Array.isArray(hint) ? new T.Vector3(...hint) : new T.Vector3().copy(hint);
  const face = new T.Triangle();
  const point = new T.Vector3();
  let best = Infinity,
    anchor;
  for (const mesh of meshes) {
    if (mesh.userData.part !== part) continue;
    // Use the index: the ramp shares a position buffer with the fixed frame.
    const { index, attributes } = mesh.geometry;
    const { position } = attributes;
    const count = index ? index.count : position.count;
    for (let i = 0; i < count; i += 3) {
      const a = index ? index.getX(i) : i;
      const b = index ? index.getX(i + 1) : i + 1;
      const c = index ? index.getX(i + 2) : i + 2;
      face.a.fromBufferAttribute(position, a).applyMatrix4(mesh.matrixWorld);
      face.b.fromBufferAttribute(position, b).applyMatrix4(mesh.matrixWorld);
      face.c.fromBufferAttribute(position, c).applyMatrix4(mesh.matrixWorld);
      face.closestPointToPoint(target, point);
      const distance = point.distanceToSquared(target);
      if (!Number.isFinite(distance) || distance >= best) continue;
      best = distance;
      anchor = { mesh, point: mesh.worldToLocal(point.clone()) };
    }
  }
  return anchor;
}

export function createFx({ scene, renderer, robot, cam, stage, light, routes }) {
  const scale = { value: 600 };
  const field = light ? null : dust(scale);
  if (field) scene.add(field);

  // Trails: the last positions of each ball, shrinking and fading.
  const LENGTH = 26;
  const trails = {};
  const effects = light ? [] : ["pollen", "nectar"];
  for (const kind of effects) {
    const points = sprites(LENGTH, glow(kind), scale);
    points.material.uniforms.strength.value = 0.7;
    scene.add(points);
    trails[kind] = { points, history: [] };
  }

  // Launch flash: a burst of light and sparks along the exit direction.
  const SPARKS = 18;
  const bursts = effects.map((kind) => {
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

  robot.model.updateMatrixWorld(true);
  const surfaces = [];
  robot.model.traverseVisible((mesh) => {
    if (mesh.isMesh && mesh.userData.part) surfaces.push(mesh);
  });
  const chapters = new Map();
  for (const [id, entries] of Object.entries(notes)) {
    chapters.set(
      id,
      entries.map(([part, text, hint], i) => ({
        text,
        anchor:
          part === "tubing" && robot.tubing
            ? { mesh: robot.model, point: robot.tubing.bearing }
            : bindAnchor(surfaces, part, hint),
        bottom: id === "full" ? i === 0 : ["flower", "drive", "wedges"].includes(id) || i === 2,
      })),
    );
  }
  const layer = document.createElement("div");
  layer.className = "callouts";
  layer.setAttribute("aria-hidden", "true");
  stage.append(layer);
  const shots = routes.map(({ kind, line, release }) => {
    const tag = document.createElement("span");
    tag.className = "shot-label";
    tag.style.color = "#" + line.material.color.getHexString();
    tag.textContent = kind === "pollen" ? "Pollen shot" : "Nectar shot";
    return { line, release, tag };
  });
  let labels = [];
  let shooting = false;
  function setNotes(id) {
    robot.tubing?.highlight(id === "intake");
    layer.replaceChildren();
    shooting = id === "full" || id === "launcher";
    for (const { line, release, tag } of shots) {
      // Intake and transfer show the route inside the machine, before release.
      line.geometry.setDrawRange(0, shooting ? Infinity : release + 1);
      if (shooting) layer.append(tag);
    }
    labels = [];
    for (const { text, anchor, bottom } of chapters.get(id) ?? []) {
      if (!anchor) continue;
      const el = document.createElement("div");
      el.className = "callout";
      el.hidden = true;
      el.innerHTML = '<i class="dot"></i><i class="lead"></i><b></b>';
      const tag = el.querySelector("b");
      tag.textContent = text;
      layer.append(el);
      labels.push({ el, tag, anchor, bottom });
    }
  }

  const screen = new T.Vector3();
  const prev = new T.Vector3();
  // Intersect the released portion of the dashed line with a row above
  // the mechanism labels. Both the line and label use the same camera.
  function shotX({ line, release }, row) {
    const p = line.geometry.attributes.position;
    prev.fromBufferAttribute(p, release).project(cam);
    for (let i = release + 1; i < p.count; i++) {
      screen.fromBufferAttribute(p, i).project(cam);
      if (Math.abs(screen.z) > 1) break;
      if (prev.y < row && screen.y >= row)
        return T.MathUtils.lerp(prev.x, screen.x, (row - prev.y) / (screen.y - prev.y));
      prev.copy(screen);
    }
    return NaN;
  }
  function placeShots(width, height, y) {
    const row = 1 - 2 * y / height;
    for (const s of shots) {
      s.x = (shotX(s, row) + 1) * width * 0.5;
      s.width ??= s.tag.offsetWidth;
    }
    const [a, b] = shots;
    const left = a.x < b.x ? a : b;
    const right = left === a ? b : a;
    if (left.x > left.width + 18 && right.x < width - right.width - 18) {
      positionShot(left, left.x - left.width - 10, y, true);
      positionShot(right, right.x + 10, y, false);
    } else {
      // Near an edge, move the pair into the clear space beside the paths.
      // When neither path reaches this row, leave a centred colour key.
      const total = a.width + b.width + 14;
      let start = (width - total) / 2;
      if (left.x <= left.width + 18) start = width - total - 8;
      else if (right.x >= width - right.width - 18) start = 8;
      positionShot(a, start, y, false);
      positionShot(b, start + a.width + 14, y, false);
    }
  }
  function positionShot({ tag }, x, y, before) {
    tag.classList.toggle("before", before);
    tag.style.transform = `translate3d(${x.toFixed(1)}px,${y}px,0)`;
  }
  function place(width, height) {
    cam.updateMatrixWorld();
    const reach = Math.min(104, Math.min(width, height) * 0.19);
    const controlsAbove = innerWidth > 900 && innerHeight > 500;
    let top = controlsAbove ? 90 : 20;
    if (shooting) {
      const row = controlsAbove ? Math.max(92, height * 0.16) : Math.min(40, height * 0.09);
      placeShots(width, height, row);
      top = row + 32;
    }
    for (const l of labels) {
      const { mesh, point } = l.anchor;
      mesh.localToWorld(screen.copy(point)).project(cam);
      l.x = (screen.x * 0.5 + 0.5) * width;
      l.y = (-screen.y * 0.5 + 0.5) * height;
      l.el.hidden = Math.abs(screen.z) > 1 || l.x < 5 || l.y < 5 || l.x > width - 5 || l.y > height - 5;
    }
    for (const l of labels) {
      if (l.el.hidden) continue;
      const { x, y } = l;
      // Match the order on screen so the two launchers' lines don't cross as we orbit.
      const other = labels.find((b) => b !== l && b.bottom === l.bottom);
      // A single label stays put while the mechanism swings through the centre.
      const left = other ? x < other.x : (l.left ??= x < width / 2);
      // Run the leader under the opaque tag so it meets the border at any angle.
      const half = (l.width ??= l.tag.offsetWidth) / 2;
      const edge = half + 10;
      const offset = half + reach * 0.56;
      let cx = T.MathUtils.clamp(x + (left ? -offset : offset), edge, width - edge);
      if (other && !other.el.hidden) {
        const bound = width / 2;
        cx = left ? Math.min(cx, bound - half - 4) : Math.max(cx, bound + half + 4);
      }
      const ex = cx - x;
      let ey = l.bottom ? reach : -reach;
      if (y + ey < top || y + ey > height - 23) ey *= -1;
      ey = T.MathUtils.clamp(y + ey, top, height - 23) - y;
      l.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      l.el.style.setProperty("--len", Math.hypot(ex, ey).toFixed(1) + "px");
      l.el.style.setProperty("--angle", Math.atan2(ey, ex).toFixed(3) + "rad");
      l.el.style.setProperty("--ex", ex.toFixed(1) + "px");
      l.el.style.setProperty("--ey", ey.toFixed(1) + "px");
    }
  }

  let time = 0;
  return {
    resize(width, height) {
      scale.value = renderer.domElement.height / (2 * Math.tan(T.MathUtils.degToRad(cam.fov / 2)));
      for (const label of labels) label.width = null;
      for (const shot of shots) shot.width = null;
      place(width, height);
    },
    launch(kind, origin) {
      if (light) return;
      const burst = bursts.find((b) => b.kind === kind);
      burst.age = 0;
      burst.origin.copy(origin);
      burst.points.visible = true;
    },
    setChapter: setNotes,
    // Called every frame after the balls move.
    update(dt, still, balls, width, height) {
      if (!still) time += dt;
      if (field) field.material.uniforms.time.value = time;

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
      return bursts.some((b) => b.points.visible);
    },
  };
}
