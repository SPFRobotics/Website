import * as T from "./vendor/three.module.min.js";
import { angleLimit } from "./match.js";
import { addPlayers } from "./players.js";

const FW = 144;

const PIV = 43.95,
  ARM = 17,
  TH = angleLimit,
  CW = 10,
  CD = 6,
  CH = 7; // hive pivot, arm, tilt; cell half-sizes
const HX = [61, 83]; // red hive, blue hive (x)
const FRAME = { x0: 47.5, x1: 96.5, y0: 47.3, y1: 96.7 }; // hive frame footprint
const FL = [
    [36, 3.5],
    [108, 3.5],
    [36, 140.5],
    [108, 140.5],
  ],
  FL_TOP = 21.5,
  FL_MID = 7;
const LOAD = [
  { x0: 0, x1: 11, y0: 121, y1: 144 },
  { x0: 133, x1: 144, y0: 0, y1: 23 },
];
const GARDEN = [
  { x0: 0, x1: 23, y0: 0, y1: 2 },
  { x0: 121, x1: 144, y0: 142, y1: 144 },
];
function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const V = (x, y, z = 0) => new T.Vector3(x - 72, z, 72 - y);

export function buildArena(renderer, scene) {
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const M = (color, o = {}) =>
    new T.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0.08, ...o });
  const mesh = (geo, mat, at, { cast = true, recv = false } = {}) => {
    const m = new T.Mesh(geo, mat);
    if (at) m.position.copy(at);
    m.castShadow = cast;
    m.receiveShadow = recv;
    return m;
  };
  const canvasTex = (w, h, draw) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    draw(c.getContext("2d"), w, h);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = aniso;
    return t;
  };
  const UP = new T.Vector3(0, 1, 0);
  function beam(a, b, r, mat) {
    const d = b.clone().sub(a),
      m = mesh(new T.BoxGeometry(r * 2, d.length(), r * 2), mat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(UP, d.normalize());
    return m;
  }

  // light
  scene.add(new T.HemisphereLight("#e8edff", "#1b1e44", 1.13));
  const sun = new T.DirectionalLight("#ffffff", 2.05);
  sun.position.set(-65, 230, 28);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.intensity = 0.6;
  Object.assign(sun.shadow.camera, {
    left: -134,
    right: 134,
    top: 105,
    bottom: -105,
    near: 20,
    far: 450,
  });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.5;
  scene.add(sun);

  // floor: foam tiles, tape, gardens
  const s = 2048 / FW;
  const floorTex = canvasTex(2048, 2048, (g) => {
    const X = (x) => x * s,
      Y = (y) => (FW - y) * s,
      rect = (x0, y0, x1, y1, c) => {
        g.fillStyle = c;
        g.fillRect(X(x0), Y(y1), (x1 - x0) * s, (y1 - y0) * s);
      };
    rect(0, 0, FW, FW, "#777e88");
    const r = rng(9);
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 6; j++)
        rect(
          i * 24 + 0.18,
          j * 24 + 0.18,
          i * 24 + 23.82,
          j * 24 + 23.82,
          `hsl(220 8% ${59 + ((i + j) % 2) * 1.1 + r() * 1.2}%)`,
        );
    g.globalAlpha = 0.05;
    for (let k = 0; k < 9000; k++) {
      g.fillStyle = r() < 0.5 ? "#000" : "#fff";
      g.fillRect(r() * 2048, r() * 2048, 2, 2);
    }
    g.globalAlpha = 1;
    const tape = ["#d8333b", "#2b63e6"];
    for (const a of [0, 1]) {
      const Z = LOAD[a],
        c = tape[a];
      const edge = a ? FW - 3 : 1;
      rect(edge, 1, edge + 2, FW - 1, c);
      for (const y of [1, FW - 3]) rect(a ? 72 : 1, y, a ? FW - 1 : 72, y + 2, c);
      if (a === 0) {
        rect(Z.x1 - 1, Z.y0, Z.x1, Z.y1, c);
        rect(Z.x0, Z.y0, Z.x1, Z.y0 + 1, c);
      } else {
        rect(Z.x0, Z.y0, Z.x0 + 1, Z.y1, c);
        rect(Z.x0, Z.y1 - 1, Z.x1, Z.y1, c);
      }
      const Gd = GARDEN[a];
      rect(Gd.x0, Gd.y0, Gd.x1, Gd.y1, c);
    }
  });
  const floor = mesh(
    new T.PlaneGeometry(FW, FW),
    M("#ffffff", { map: floorTex, roughness: 0.92 }),
    null,
    { cast: false, recv: true },
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const arena = mesh(
    new T.PlaneGeometry(900, 900),
    M("#243153", { roughness: 1 }),
    new T.Vector3(0, -0.05, 0),
    { cast: false, recv: true },
  );
  arena.rotation.x = -Math.PI / 2;
  scene.add(arena);
  for (const a of [0, 1]) {
    // alliance areas, 97 × 54 in. of tape beside the field
    const x0 = a ? FW + 4 : -58,
      x1 = x0 + 54,
      y0 = 72 - 48.5,
      y1 = 72 + 48.5,
      m = M(a ? "#2b63e6" : "#d8333b", { roughness: 0.8 });
    for (const [p, q] of [
      [
        [x0, y0],
        [x1, y0],
      ],
      [
        [x0, y1],
        [x1, y1],
      ],
      [
        [x0, y0],
        [x0, y1],
      ],
      [
        [x1, y0],
        [x1, y1],
      ],
    ]) {
      const b = beam(V(p[0], p[1], 0.05), V(q[0], q[1], 0.05), 1, m);
      b.scale.set(1, 1, 0.05);
      b.castShadow = false;
      scene.add(b);
    }
  }

  // Sideline banners, padded barriers and a bank of bleachers beyond the mat.
  const banner = canvasTex(2048, 200, (g, w, h) => {
    g.fillStyle = "#131955";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#ffc629";
    g.fillRect(0, h - 9, w, 9);
    g.font = "700 92px Unbounded, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("BIOBUZZ", w * 0.21, h * 0.51);
    g.fillStyle = "#ffffff";
    g.fillText("RAIDER ROBOTICS", w * 0.66, h * 0.51);
  });
  for (const sign of [-1, 1]) {
    const board = mesh(
      new T.BoxGeometry(168, 16, 2),
      M("#fff", { map: banner }),
      V(72 + sign * 84, 176, 8),
    );
    scene.add(board);
    for (let j = 0; j < 4; j++) {
      const bench = mesh(
        new T.BoxGeometry(168, 6, 22),
        M(j % 2 ? "#182034" : "#313866"),
        V(72 + sign * 84, 190 + j * 21, 6 + 8 * j),
      );
      scene.add(bench);
    }
  }

  // perimeter
  const rail = M("#1f2834", { metalness: 0.55, roughness: 0.38 }),
    pane = new T.MeshStandardMaterial({
      color: "#d3e2ff",
      transparent: true,
      opacity: 0.13,
      roughness: 0.1,
      depthWrite: false,
    });
  for (const [x0, y0, x1, y1] of [
    [-1, -0.5, FW + 1, -0.5],
    [-1, FW + 0.5, FW + 1, FW + 0.5],
    [-0.5, -1, -0.5, FW + 1],
    [FW + 0.5, -1, FW + 0.5, FW + 1],
  ]) {
    for (const [z, h] of [
      [1, 2],
      [11.6, 0.9],
    ]) {
      const b = beam(V(x0, y0, z), V(x1, y1, z), 0.5, rail);
      b.scale.set(1, 1, h * 2);
      scene.add(b);
    }
    const p = beam(V(x0, y0, 6.6), V(x1, y1, 6.6), 0.12, pane);
    p.scale.set(1, 1, 80);
    p.castShadow = false;
    scene.add(p);
  }

  // hive frame: two triangles joined at the top by a crossbar
  const steel = M("#9aa3b6", { metalness: 0.55, roughness: 0.4 }),
    fx = [FRAME.x0, FRAME.x1];
  const panelTex = canvasTex(1024, 340, (g, w, h) => {
    g.fillStyle = "#12144f";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "rgba(255,198,41,.16)";
    g.lineWidth = 3;
    for (let y = 0; y < h + 40; y += 46)
      for (let x = ((y / 46) % 2) * 40; x < w + 40; x += 80) {
        g.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (Math.PI / 3) * k + Math.PI / 6;
          g.lineTo(x + 24 * Math.cos(a), y + 24 * Math.sin(a));
        }
        g.closePath();
        g.stroke();
      }
    g.fillStyle = "#ffc629";
    g.font = "900 150px Unbounded, 'Trebuchet MS', sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("BIOBUZZ", w / 2, h * 0.55);
  });
  panelTex.repeat.set(1 / 49.4, 1 / 16);
  panelTex.offset.set(0.5, 0);
  for (const x of fx) {
    const A = V(x, FRAME.y0, 0),
      B = V(x, FRAME.y1, 0),
      C = V(x, 72, PIV + 2);
    scene.add(
      beam(A, C, 0.9, steel),
      beam(B, C, 0.9, steel),
      beam(V(x, FRAME.y0, 0.9), V(x, FRAME.y1, 0.9), 0.9, steel),
    );
    const sh = new T.Shape(),
      top = 24.7 * (1 - 16 / (PIV + 2));
    sh.moveTo(-24.7, 0);
    sh.lineTo(24.7, 0);
    sh.lineTo(top, 16);
    sh.lineTo(-top, 16);
    sh.closePath();
    const pm = mesh(
      new T.ShapeGeometry(sh),
      M("#ffffff", { map: panelTex, roughness: 0.7 }),
      V(x + (x < 72 ? -1.1 : 1.1), 72, 0),
    );
    pm.rotation.y = x < 72 ? -Math.PI / 2 : Math.PI / 2;
    scene.add(pm);
  }
  scene.add(beam(V(fx[0], 72, PIV + 2), V(fx[1], 72, PIV + 2), 1.1, steel));

  // hives
  const tagTex = canvasTex(64, 64, (g) => {
    g.fillStyle = "#fff";
    g.fillRect(0, 0, 64, 64);
    const r = rng(3);
    for (let k = 0; k < 4; k++) {
      const ox = (k % 2) * 32,
        oy = (k >> 1) * 32;
      g.fillStyle = "#000";
      g.fillRect(ox + 3, oy + 3, 26, 26);
      g.fillStyle = "#fff";
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 4; j++)
          if (r() < 0.5) g.fillRect(ox + 7 + i * 4.5, oy + 7 + j * 4.5, 4.5, 4.5);
    }
  });
  const hives3 = [0, 1].map((a) => {
    const col = a ? "#2d62ea" : "#e0383e",
      wall = M(col, { emissive: col, emissiveIntensity: 0.12, roughness: 0.5 }),
      dark = M(a ? "#1d3fa0" : "#9b2228", { roughness: 0.6 });
    const piv = new T.Group();
    piv.position.copy(V(HX[a], 72, PIV));
    scene.add(piv);
    const hub = mesh(new T.CylinderGeometry(2.2, 2.2, 6, 20), steel);
    hub.rotation.z = Math.PI / 2;
    piv.add(hub);
    piv.add(mesh(new T.BoxGeometry(2.4, 2.4, ARM * 2 - 6), dark));
    for (const sd of [1, -1]) {
      const c = new T.Group();
      c.name = sd > 0 ? "far" : "near";
      c.position.set(0, 0, -sd * ARM);
      c.rotation.x = -sd * TH;
      piv.add(c);
      c.add(mesh(new T.BoxGeometry(CW * 2, 0.5, CD * 2), dark, new T.Vector3(0, -CH, 0)));
      const clear = M(col, { transparent: true, opacity: 0.17, depthWrite: false, side: T.DoubleSide });
      for (const z of [-CD, CD]) {
        c.add(mesh(new T.PlaneGeometry(2 * CW, 2 * CH), clear, new T.Vector3(0, 0, z), { cast: false }));
        for (const y of [-CH, CH])
          c.add(mesh(new T.BoxGeometry(CW * 2 + 1, 1, 1), wall, new T.Vector3(0, y, z)));
        for (const x of [-CW, CW])
          c.add(mesh(new T.BoxGeometry(1, 2 * CH, 1), wall, new T.Vector3(x, 0, z)));
      }
      for (const x of [-CW, CW]) {
        for (const y of [-CH, CH])
          c.add(mesh(new T.BoxGeometry(1, 1, 2 * CD), wall, new T.Vector3(x, y, 0)));
        const pane = mesh(new T.PlaneGeometry(2 * CD, 2 * CH), clear, new T.Vector3(x, 0, 0), {
          cast: false,
        });
        pane.rotation.y = Math.PI / 2;
        c.add(pane);
      }
      const tag = mesh(
        new T.PlaneGeometry(9, 9),
        M("#fff", { map: tagTex }),
        new T.Vector3(0, -CH - 0.3, 0),
        { cast: false },
      );
      tag.rotation.x = Math.PI / 2;
      c.add(tag);
      // arm from the hub to the cell
    }
    return piv;
  });

  // flowers
  const white = M("#f1f3f8", { roughness: 0.45 }),
    honey = M("#ffc629", { roughness: 0.5, emissive: "#ffc629", emissiveIntensity: 0.12 }),
    pipe = M("#39af41", { roughness: 0.3, metalness: 0.2 });
  for (const [x, y] of FL) {
    const g = new T.Group();
    g.position.copy(V(x, y));
    scene.add(g);
    const wz = y < 72 ? 1 : -1; // three's z toward the wall
    const ring = (R, t, h, m) => {
      const r = mesh(new T.TorusGeometry(R, t, 10, 32), m, new T.Vector3(0, h, 0));
      r.rotation.x = Math.PI / 2;
      g.add(r);
    };
    ring(2.2, 0.35, 0.35, white);
    ring(2.35, 0.3, FL_MID, white);
    ring(2.5, 0.45, FL_TOP, honey);
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2;
      g.add(
        beam(
          new T.Vector3(Math.cos(a) * 2.4, FL_MID, Math.sin(a) * 2.4),
          new T.Vector3(Math.cos(a) * 2.4, FL_TOP, Math.sin(a) * 2.4),
          0.5,
          pipe,
        ),
      );
    }
    g.add(mesh(new T.BoxGeometry(1, FL_MID, 1), white, new T.Vector3(0, FL_MID / 2, wz * 3)));
    g.add(mesh(new T.BoxGeometry(5.5, 1.25, 0.3), white, new T.Vector3(0, FL_TOP + 0.9, wz * 2.8)));
    for (let k = 0; k < 6; k++) {
      // petals, so you can spot a flower from above
      const a = (k / 6) * Math.PI * 2,
        p = mesh(
          new T.SphereGeometry(1, 12, 8),
          honey,
          new T.Vector3(Math.cos(a) * 4, FL_TOP + 0.2, Math.sin(a) * 4),
        );
      p.scale.set(1.7, 0.25, 1);
      p.rotation.y = -a;
      g.add(p);
    }
  }

  // robots
  const stripes = (base, line) =>
    canvasTex(128, 32, (g, w, h) => {
      g.fillStyle = base;
      g.fillRect(0, 0, w, h);
      g.strokeStyle = line;
      g.lineWidth = 5;
      for (let x = -40; x < w + 40; x += 16) {
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x + h, h);
        g.stroke();
      }
    });
  const wheelSide = M("#ffffff", { map: stripes("#1a1c22", "#5d6372"), roughness: 0.8 }),
    wheelCap = M("#c6ccd8", { metalness: 0.5, roughness: 0.35 });
  const flySide = M("#ffffff", { map: stripes("#20232b", "#ffc629"), roughness: 0.6 });
  const alu = M("#8e95a3", { metalness: 0.55, roughness: 0.4 }),
    black = M("#15171c", { roughness: 0.7 }),
    plateDark = M("#2a2e39", { roughness: 0.55 });
  const flap = M("#4ade80", { roughness: 0.7 }),
    lens = M("#0d0f13", { roughness: 0.2, metalness: 0.4 });
  // Three unnumbered partners/opponents. Slot 2 is reserved for the team's CAD.
  const bots3 = [0, 1, null, 3].map((i) => {
    if (i === null) return null;
    const g = new T.Group();
    scene.add(g);
    const side = M(i < 2 ? "#da2231" : "#174ada");
    g.add(mesh(new T.BoxGeometry(16.5, 1.2, 14.6), alu, new T.Vector3(0, 2.9, 0)));
    for (const z of [-7.1, 7.1]) {
      g.add(mesh(new T.BoxGeometry(16, 5.6, 0.6), side, new T.Vector3(0, 5.6, z)));
      g.add(mesh(new T.BoxGeometry(15, 0.75, 0.8), alu, new T.Vector3(0, 8.6, z)));
      for (const x of [-6, 0, 6])
        g.add(mesh(new T.BoxGeometry(0.6, 8, 0.6), alu, new T.Vector3(x, 9, z)));
    }
    if (i === 1) g.scale.set(0.94, 0.8, 0.98);
    if (i === 3) g.scale.set(1.03, 0.91, 1);
    const wheels = [
      [5.6, 8.1],
      [-5.6, 8.1],
      [5.6, -8.1],
      [-5.6, -8.1],
    ].map(([x, z]) => {
      const w = new T.Group();
      w.position.set(x, 2.1, z);
      g.add(w);
      const c = mesh(new T.CylinderGeometry(2.1, 2.1, 1.7, 22), [wheelSide, wheelCap, wheelCap]);
      c.rotation.x = Math.PI / 2;
      w.add(c);
      return w;
    });
    const roller = new T.Group();
    roller.position.set(8.6, 2.6, 0);
    g.add(roller);
    const rc = mesh(new T.CylinderGeometry(0.8, 0.8, 13, 12), black);
    rc.rotation.x = Math.PI / 2;
    roller.add(rc);
    for (let k = 0; k < 4; k++) {
      const f = mesh(new T.BoxGeometry(0.25, 2.7, 12.4), flap);
      f.rotation.z = ((k * Math.PI) / 4) * 2;
      roller.add(f);
    }
    const ramp = mesh(new T.BoxGeometry(11, 0.4, 10.5), plateDark, new T.Vector3(1.6, 6.4, 0));
    ramp.rotation.z = 0.2;
    g.add(ramp);
    g.add(mesh(new T.BoxGeometry(6, 0.7, 8), black, new T.Vector3(1.4, 4, 0)));
    for (const z of [-5.4, 5.4])
      g.add(mesh(new T.BoxGeometry(7, 13, 0.5), plateDark, new T.Vector3(-4.6, 9.4, z)));
    const fly = new T.Group();
    fly.position.set(-5.3, 14.2, 0);
    g.add(fly);
    const fc = mesh(new T.CylinderGeometry(2.5, 2.5, 9.6, 24), [flySide, black, black]);
    fc.rotation.x = Math.PI / 2;
    fly.add(fc);
    const hood = mesh(new T.BoxGeometry(6, 0.4, 10.3), plateDark, new T.Vector3(-2.3, 17.1, 0));
    hood.rotation.z = -0.45;
    g.add(hood);
    g.add(mesh(new T.BoxGeometry(2.6, 2, 3.2), black, new T.Vector3(-1.2, 18.4, 0)));
    g.add(mesh(new T.BoxGeometry(0.3, 1, 1.3), lens, new T.Vector3(0.15, 18.4, 0)));
    const led = mesh(
      new T.SphereGeometry(0.35, 8, 6),
      new T.MeshBasicMaterial({ color: "#39ff88" }),
      new T.Vector3(0.2, 19.2, -1.1),
      { cast: false },
    );
    g.add(led);
    return { g, wheels, roller, fly };
  });

  const players = addPlayers(scene, V);
  return { bots3, hives3, players };
}
