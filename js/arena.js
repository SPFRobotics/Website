// The BIOBUZZ field in the simulation's own coordinates: inches, Y up,
// X from the red wall (-72) to the blue wall (+72), Z toward the audience.
// Hives, flowers and the frame use the same numbers as the physics, so a
// ball that rests on something in the simulation rests on it here too.
import * as T from "./vendor/three.module.min.js";
import { hive, hiveX, flowers, zones, humans, RAILS, RAIL_END } from "./match-sim.js";

const RED = "#d8333b",
  BLUE = "#2b63e6";

function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildArena(renderer, scene) {
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const M = (color, o = {}) =>
    new T.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0.08, ...o });
  const at = (x, y, z) => new T.Vector3(x, y, z);
  function mesh(geo, mat, position, { cast = true, recv = false } = {}) {
    const m = new T.Mesh(geo, mat);
    if (position) m.position.copy(position);
    m.castShadow = cast;
    m.receiveShadow = recv;
    return m;
  }
  function canvasTex(w, h, draw) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    draw(c.getContext("2d"), w, h);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = aniso;
    return t;
  }
  const UP = new T.Vector3(0, 1, 0);
  function beam(a, b, r, mat, round = false) {
    const d = b.clone().sub(a);
    const geo = round
      ? new T.CylinderGeometry(r, r, d.length(), 14)
      : new T.BoxGeometry(r * 2, d.length(), r * 2);
    const m = mesh(geo, mat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(UP, d.normalize());
    return m;
  }

  // ---- Light: a bright gym with one strong key for crisp shadows --------
  scene.add(new T.HemisphereLight("#eef2ff", "#20243f", 1.05));
  const sun = new T.DirectionalLight("#fff6e8", 2.2);
  sun.position.set(-70, 240, 90);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.intensity = 0.65;
  Object.assign(sun.shadow.camera, {
    left: -120,
    right: 120,
    top: 110,
    bottom: -110,
    near: 40,
    far: 480,
  });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.5;
  scene.add(sun);
  const fill = new T.DirectionalLight("#c9d6ff", 0.45);
  fill.position.set(120, 90, -140);
  scene.add(fill);

  // ---- Floor: grey foam tiles, alliance tape, loading zones, gardens -----
  const S = 2048 / 144;
  const floorTex = canvasTex(2048, 2048, (g) => {
    const rect = (x0, x1, z0, z1, c) => {
      g.fillStyle = c;
      g.fillRect((x0 + 72) * S, (z0 + 72) * S, (x1 - x0) * S, (z1 - z0) * S);
    };
    rect(-72, 72, -72, 72, "#5e646e");
    const r = rng(9);
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 6; j++) {
        const x = -72 + i * 24,
          z = -72 + j * 24;
        rect(
          x + 0.2,
          x + 23.8,
          z + 0.2,
          z + 23.8,
          `hsl(220 6% ${58 + ((i + j) % 2) * 1.4 + r() * 1.3}%)`,
        );
        // Interlocking tile edges.
        g.strokeStyle = "rgba(40,44,52,.35)";
        g.lineWidth = 1.4;
        g.beginPath();
        for (let k = 0; k < 24; k += 3) {
          g.moveTo((x + k + 72) * S, (z + 72) * S);
          g.lineTo((x + k + 1.5 + 72) * S, (z + 0.6 + 72) * S);
          g.lineTo((x + k + 3 + 72) * S, (z + 72) * S);
        }
        g.stroke();
      }
    // Foam texture.
    g.globalAlpha = 0.05;
    for (let k = 0; k < 14000; k++) {
      g.fillStyle = r() < 0.5 ? "#000" : "#fff";
      g.fillRect(r() * 2048, r() * 2048, 2, 2);
    }
    g.globalAlpha = 1;
    for (const side of ["red", "blue"]) {
      const c = side === "red" ? RED : BLUE,
        s = side === "red" ? -1 : 1;
      // Alliance tape along the wall and half of each side wall.
      rect(s < 0 ? -71 : 69, s < 0 ? -69 : 71, -71, 71, c);
      for (const z of [-71, 69]) rect(s < 0 ? -71 : 0, s < 0 ? 0 : 71, z, z + 2, c);
      const [x0, x1, z0, z1] = zones.load[side];
      g.strokeStyle = c;
      g.lineWidth = 2 * S;
      g.strokeRect((x0 + 72) * S, (z0 + 72) * S, (x1 - x0) * S, (z1 - z0) * S);
      // Hatched loading zone.
      g.save();
      g.beginPath();
      g.rect((x0 + 72) * S, (z0 + 72) * S, (x1 - x0) * S, (z1 - z0) * S);
      g.clip();
      g.globalAlpha = 0.22;
      g.lineWidth = 0.7 * S;
      for (let k = -40; k < 40; k += 3) {
        g.beginPath();
        g.moveTo((x0 + 72 + k) * S, (z0 + 72) * S);
        g.lineTo((x0 + 72 + k + 30) * S, (z0 + 72 + 30) * S);
        g.stroke();
      }
      g.restore();
      const [gx0, gx1, gz0, gz1] = zones.garden[side];
      rect(gx0, gx1, gz0 - (side === "red" ? 1 : 0), gz1 + (side === "blue" ? 1 : 0), c);
    }
    // White line under the hive frame.
    g.fillStyle = "rgba(255,255,255,.55)";
    for (const x of RAILS) g.fillRect((x - 1 + 72) * S, (-RAIL_END + 72) * S, 2 * S, 2 * RAIL_END * S);
  });
  const floor = mesh(
    new T.PlaneGeometry(144, 144),
    M("#ffffff", { map: floorTex, roughness: 0.94 }),
    null,
    {
      cast: false,
      recv: true,
    },
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const hall = mesh(
    new T.PlaneGeometry(1200, 1200),
    M("#2a3046", { roughness: 0.96 }),
    at(0, -0.06, 0),
    {
      cast: false,
      recv: true,
    },
  );
  hall.rotation.x = -Math.PI / 2;
  scene.add(hall);

  // Alliance areas: taped boxes beside each alliance wall.
  for (const side of ["red", "blue"]) {
    const s = side === "red" ? -1 : 1,
      m = M(side === "red" ? RED : BLUE, { roughness: 0.8 });
    const x0 = s * 76,
      x1 = s * 130;
    for (const [a, b] of [
      [at(x0, 0.05, -48.5), at(x1, 0.05, -48.5)],
      [at(x0, 0.05, 48.5), at(x1, 0.05, 48.5)],
      [at(x1, 0.05, -48.5), at(x1, 0.05, 48.5)],
    ]) {
      const tape = beam(a, b, 1, m);
      tape.scale.set(1, 1, 0.05);
      tape.castShadow = false;
      scene.add(tape);
    }
  }

  // ---- Venue: banners, barriers and stands beyond the far wall ----------
  const banner = canvasTex(2048, 200, (g, w, h) => {
    g.fillStyle = "#131955";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#ffc629";
    g.fillRect(0, h - 9, w, 9);
    g.font = "700 92px Unbounded, 'Trebuchet MS', sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("BIOBUZZ", w * 0.21, h * 0.51);
    g.fillStyle = "#ffffff";
    g.fillText("RAIDER ROBOTICS", w * 0.66, h * 0.51);
  });
  const crowd = canvasTex(1024, 128, (g, w, h) => {
    const r = rng(4);
    g.fillStyle = "#151a2c";
    g.fillRect(0, 0, w, h);
    const shirts = ["#d8333b", "#2b63e6", "#ffc629", "#e9ecf4", "#3a8f57", "#6b4bd6", "#26283a"];
    for (let i = 0; i < 260; i++) {
      const x = r() * w,
        y = 40 + r() * 80;
      g.fillStyle = shirts[Math.floor(r() * shirts.length)];
      g.beginPath();
      g.ellipse(x, y, 6, 12, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = ["#f1c49b", "#9c5b38", "#d59063", "#5b3a29"][Math.floor(r() * 4)];
      g.beginPath();
      g.arc(x, y - 15, 4.5, 0, Math.PI * 2);
      g.fill();
    }
  });
  const board = mesh(new T.BoxGeometry(300, 16, 2), M("#fff", { map: banner }), at(0, 8, -104));
  scene.add(board);
  for (let j = 0; j < 5; j++) {
    const step = mesh(
      new T.BoxGeometry(320, 8 + j * 9, 20),
      M(j % 2 ? "#1a2034" : "#262d4a"),
      at(0, (8 + j * 9) / 2, -122 - j * 20),
    );
    step.receiveShadow = true;
    scene.add(step);
    const people = mesh(
      new T.PlaneGeometry(320, 24),
      M("#fff", { map: crowd, roughness: 1 }),
      at(0, 8 + j * 9 + 11, -124 - j * 20),
      {
        cast: false,
      },
    );
    people.material.map.repeat.set(1.6, 1);
    people.material.map.wrapS = T.RepeatWrapping;
    scene.add(people);
  }

  // ---- Perimeter: 12 in. walls of aluminium extrusion and polycarbonate --
  const extrusion = M("#2a2f3a", { metalness: 0.6, roughness: 0.36 }),
    pane = new T.MeshStandardMaterial({
      color: "#dce8ff",
      transparent: true,
      opacity: 0.16,
      roughness: 0.08,
      metalness: 0,
      depthWrite: false,
    });
  for (const [ax, az, bx, bz] of [
    [-73, -72.6, 73, -72.6],
    [-73, 72.6, 73, 72.6],
    [-72.6, -73, -72.6, 73],
    [72.6, -73, 72.6, 73],
  ]) {
    for (const [y, h] of [
      [0.9, 1.8],
      [11.6, 0.8],
    ]) {
      const b = beam(at(ax, y, az), at(bx, y, bz), 0.6, extrusion);
      b.scale.set(1, 1, h * 1.6);
      scene.add(b);
    }
    const p = beam(at(ax, 6.4, az), at(bx, 6.4, bz), 0.1, pane);
    p.scale.set(1, 1, 50);
    p.castShadow = false;
    scene.add(p);
    // Posts every 2 ft.
    const len = Math.hypot(bx - ax, bz - az);
    for (let k = 0; k <= len; k += 24.33)
      scene.add(
        beam(
          at(ax + ((bx - ax) * k) / len, 0, az + ((bz - az) * k) / len),
          at(ax + ((bx - ax) * k) / len, 12, az + ((bz - az) * k) / len),
          0.55,
          extrusion,
        ),
      );
  }

  // ---- Hive frame: matches the physics colliders exactly ---------------
  const steel = M("#a8b0c0", { metalness: 0.62, roughness: 0.34 });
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
  const top = hive.pivot + 2;
  for (const x of RAILS) {
    scene.add(
      beam(at(x, 0, -RAIL_END), at(x, top, 0), 0.9, steel),
      beam(at(x, 0, RAIL_END), at(x, top, 0), 0.9, steel),
      beam(at(x, 0.9, -RAIL_END), at(x, 0.9, RAIL_END), 0.9, steel),
    );
    const shape = new T.Shape(),
      w = RAIL_END * (1 - 16 / top);
    shape.moveTo(-RAIL_END, 0);
    shape.lineTo(RAIL_END, 0);
    shape.lineTo(w, 16);
    shape.lineTo(-w, 16);
    shape.closePath();
    const geo = new T.ShapeGeometry(shape);
    // Map the panel texture across the trapezoid.
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, (uv.getX(i) + RAIL_END) / (2 * RAIL_END), uv.getY(i) / 16);
    const panel = mesh(
      geo,
      M("#ffffff", { map: panelTex, roughness: 0.7, side: T.DoubleSide }),
      at(x + (x < 0 ? -1.05 : 1.05), 1.8, 0),
    );
    panel.rotation.y = x < 0 ? -Math.PI / 2 : Math.PI / 2;
    scene.add(panel);
  }
  scene.add(beam(at(RAILS[0], top, 0), at(RAILS[1], top, 0), 1.1, steel, true));

  // ---- Hives: a pivot group per side, one group per cell ---------------
  const hives = {};
  for (const side of ["red", "blue"]) {
    const col = side === "red" ? "#e0383e" : "#2d62ea";
    const wall = M(col, { emissive: col, emissiveIntensity: 0.1, roughness: 0.45 }),
      dark = M(side === "red" ? "#8f2026" : "#1d3fa0", { roughness: 0.55 }),
      clear = M(col, {
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
        side: T.DoubleSide,
        roughness: 0.1,
      });
    const pivot = new T.Group();
    pivot.position.set(hiveX[side], hive.pivot, 0);
    scene.add(pivot);
    const hub = mesh(new T.CylinderGeometry(2.2, 2.2, 6, 20), steel);
    hub.rotation.z = Math.PI / 2;
    pivot.add(hub);
    pivot.add(mesh(new T.BoxGeometry(2.4, 2.4, hive.arm * 2 - 2 * hive.d), dark));
    const { w, h, d } = hive;
    const cells = [];
    for (const [cz, tilt] of [
      [hive.arm, hive.tilt],
      [-hive.arm, -hive.tilt],
    ]) {
      const c = new T.Group();
      c.position.set(0, 0, cz);
      c.rotation.x = tilt;
      pivot.add(c);
      cells.push(c);
      c.add(mesh(new T.BoxGeometry(2 * w, 0.7, 2 * d), dark, at(0, -h, 0), { recv: true }));
      for (const z of [-d, d]) {
        c.add(mesh(new T.PlaneGeometry(2 * w, 2 * h), clear, at(0, 0, z), { cast: false }));
        for (const y of [-h, h])
          c.add(mesh(new T.BoxGeometry(2 * w + 0.8, 0.8, 0.8), wall, at(0, y, z)));
        for (const x of [-w, w]) c.add(mesh(new T.BoxGeometry(0.8, 2 * h, 0.8), wall, at(x, 0, z)));
      }
      for (const x of [-w, w]) {
        for (const y of [-h, h]) c.add(mesh(new T.BoxGeometry(0.8, 0.8, 2 * d), wall, at(x, y, 0)));
        const side = mesh(new T.PlaneGeometry(2 * d, 2 * h), clear, at(x, 0, 0), { cast: false });
        side.rotation.y = Math.PI / 2;
        c.add(side);
      }
    }
    hives[side] = { pivot, cells };
  }

  // ---- Flowers: white rings on green pipes, a honey crown on top -------
  const white = M("#f1f3f8", { roughness: 0.45 }),
    honey = M("#ffc629", { roughness: 0.5, emissive: "#ffc629", emissiveIntensity: 0.12 }),
    pipe = M("#39af41", { roughness: 0.32, metalness: 0.15 });
  const TOP = 21.5,
    MID = 7;
  for (const [x, z] of flowers) {
    const g = new T.Group();
    g.position.set(x, 0, z);
    scene.add(g);
    const toWall = Math.sign(z);
    const ring = (R, tube, y, m) => {
      const r = mesh(new T.TorusGeometry(R, tube, 10, 32), m, at(0, y, 0));
      r.rotation.x = Math.PI / 2;
      g.add(r);
    };
    ring(2.2, 0.35, 0.35, white);
    ring(2.35, 0.3, MID, white);
    ring(2.5, 0.45, TOP, honey);
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2;
      g.add(
        beam(
          at(Math.cos(a) * 2.4, 0.3, Math.sin(a) * 2.4),
          at(Math.cos(a) * 2.4, TOP, Math.sin(a) * 2.4),
          0.42,
          pipe,
          true,
        ),
      );
    }
    g.add(mesh(new T.BoxGeometry(1, TOP, 1), white, at(0, TOP / 2, toWall * 3.2)));
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2,
        p = mesh(
          new T.SphereGeometry(1, 12, 8),
          honey,
          at(Math.cos(a) * 4.1, TOP + 0.2, Math.sin(a) * 4.1),
        );
      p.scale.set(1.7, 0.25, 1);
      p.rotation.y = -a;
      g.add(p);
    }
  }

  // ---- Human player racks outside each alliance wall --------------------
  const rackMat = M("#2b2f3a", { metalness: 0.4, roughness: 0.5 });
  for (const side of ["red", "blue"]) {
    const [x, z] = humans[side].rack;
    const tray = mesh(new T.BoxGeometry(6, 1, 24), rackMat, at(x, 31.1, z), { recv: true });
    scene.add(tray);
    for (const lip of [-1, 1])
      scene.add(mesh(new T.BoxGeometry(0.5, 1.6, 24), rackMat, at(x + lip * 2.6, 32, z)));
    for (const [dx, dz] of [
      [-2.4, -11],
      [2.4, -11],
      [-2.4, 11],
      [2.4, 11],
    ])
      scene.add(mesh(new T.CylinderGeometry(0.5, 0.5, 30.6, 8), rackMat, at(x + dx, 15.3, z + dz)));
  }

  return { hives };
}
