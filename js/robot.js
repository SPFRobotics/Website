// Meet the robot (season page). As you scroll, the camera moves to each mechanism, everything else
// dims, and the words beside it explain how that part works.
//   3D (ROBOT_3D in js/content.js): the CAD model is traced into a blueprint, the real robot sweeps
//   in over it, the camera flies part to part, and at the end people can spin it themselves.
//   Photos (no 3D file, or a browser without WebGL): the same tour on our robot photos.
// Per step:
//   view, parts, cue   photo tour: which photo, outlines of the mechanism in pixels, gold drawing on top
//   at                 3D tour: camera [orbit, target, field of view] and the boxes to light up, in metres
//                      (x left/right, y up, z toward the front), matching models/robot-web.glb
(() => {
  const box = $("#tour"); if (!box) return;
  const VIEWS = { front: [1700, 1500, "Our robot seen from the front corner"], back: [1280, 1500, "Our robot seen from behind"], top: [1280, 1300, "Our robot seen from above"] };
  const STEPS = [
    { name: "From blueprint to robot", view: "front", text: "Every part starts as a drawing. This is this year’s robot, designed in CAD, built by students and rebuilt all season long.",
      at: { cam: ["28deg 72deg auto", "auto", "auto"] } },
    { name: "Tubing intake", view: "front", text: "Surgical tubing spins at the front of the robot, grabs pollen off the floor and pulls it in.",
      parts: [[[240, 775], [290, 775], [430, 850], [500, 850], [560, 800], [620, 800], [628, 1010], [600, 1195], [505, 1198], [395, 1118], [392, 930], [345, 905], [240, 830]]], cue: `<path class="go" d="M170 1270C290 1250 400 1180 470 1060S560 900 700 800"/><path class="tip" d="m652 798 52-2-18 48"/>`,
      at: { cam: ["20deg 70deg 0.76m", "0m 0.12m 0.16m", "30deg"], lit: [[[-0.15, 0, 0.06], [0.15, 0.25, 0.27]]], show: "intake" } },
    { name: "Ramp wedges", view: "front", text: "Blue wedges on both sides guide pollen toward the intake and help us work with the flowers.",
      parts: [[[168, 962], [330, 948], [372, 940], [400, 960], [402, 1100], [300, 1088], [170, 1074]], [[648, 1176], [825, 1288], [826, 1458], [735, 1500], [604, 1500], [602, 1400], [622, 1290]]], cue: `<path class="go" d="M110 1180C220 1200 320 1180 420 1130"/><path class="go" d="M560 1420C560 1330 530 1240 490 1170"/>`,
      at: { cam: ["0deg 56deg 0.9m", "0m 0.07m 0.2m", "30deg"], lit: [[[-0.27, 0, 0.13], [-0.14, 0.12, 0.28]], [[0.14, 0, 0.13], [0.27, 0.12, 0.28]]] } },
    { name: "Transfer", view: "top", text: "Inside, a row of surgical tubing wheels carries pollen from storage up to the launchers. Its motor sits right above it.",
      parts: [[[540, 262], [685, 262], [690, 560], [640, 660], [495, 660], [485, 552], [540, 520]]], cue: `<path class="go" d="M860 860C830 720 740 630 610 612S470 640 440 700"/><path class="tip" d="m432 648 4 56 50-24"/>`,
      at: { cam: ["40deg 42deg 0.72m", "0.065m 0.24m -0.045m", "30deg"], lit: [[[-0.02, 0.08, -0.13], [0.15, 0.37, 0.04]]], show: "transfer" } },
    { name: "Dual launcher", view: "top", text: "Two launchers side by side. Each one spins a wheel between curved plates and throws pollen into the raised side of the hive.",
      parts: [[[240, 625], [300, 662], [620, 645], [628, 1090], [400, 1088], [340, 1066], [150, 1062], [88, 975], [162, 870], [166, 780], [188, 690]]], cue: `<circle class="spin" cx="318" cy="765" r="112"/><circle class="spin" cx="508" cy="750" r="112"/>`,
      at: { cam: ["-120deg 68deg 0.92m", "-0.1m 0.25m -0.115m", "30deg"], lit: [[[-0.2, 0.1, -0.25], [0, 0.31, 0.02]]], show: "launcher" } },
    { name: "Limelight camera", view: "back", text: "A smart camera gives the robot eyes, so our code knows what’s in front of it.",
      parts: [[[318, 290], [468, 270], [484, 488], [336, 492], [312, 380]]], cue: `<path class="look" d="M386 320 40 120M386 320 60 560"/><circle class="spin" cx="386" cy="318" r="30"/>`,
      at: { cam: ["-65deg 74deg 0.34m", "0m 0.365m -0.085m", "30deg"], lit: [[[-0.06, 0.3, -0.15], [0.06, 0.43, -0.02]]], show: "limelight" } },
    { name: "Control and Expansion Hubs", view: "top", text: "The Control Hub runs our code. The Expansion Hub next to it adds room for more motors, servos and sensors.",
      parts: [[[92, 128], [414, 110], [474, 335], [190, 335], [105, 200]], [[732, 145], [1052, 126], [1008, 388], [742, 392]]],
      at: { cam: ["92deg 74deg 0.78m", "0.16m 0.28m -0.06m", "30deg"], lit: [[[0.07, 0.2, -0.24], [0.22, 0.38, -0.08]], [[0.1, 0.18, -0.02], [0.24, 0.38, 0.12]]] } },
    { name: "Mecanum drive", view: "front", text: "Angled rollers on all four wheels let the robot slide sideways as easily as it drives forward.",
      parts: [[[812, 1210], [880, 1140], [905, 1092], [1040, 1112], [1112, 1170], [1114, 1262], [1088, 1350], [1042, 1442], [980, 1460], [900, 1424], [815, 1320]], [[1325, 1010], [1350, 968], [1440, 942], [1512, 968], [1533, 1060], [1503, 1182], [1440, 1208], [1346, 1162], [1316, 1100]]], cue: `<circle class="spin" cx="985" cy="1275" r="205"/><circle class="spin" cx="1440" cy="1075" r="140"/>`,
      at: { cam: ["-80deg 80deg 0.8m", "-0.2m 0.06m -0.04m", "30deg"], lit: [[[-0.27, 0, -0.27], [-0.16, 0.12, 0.27]], [[0.16, 0, -0.27], [0.27, 0.12, 0.27]]], show: "drive" } },
  ];
  const YOURS = { name: "Your turn", text: "Drag sideways to spin the robot all the way around, or up and down to tilt it. Use + and − to get a closer look at anything we skipped.", at: { cam: ["35deg 68deg auto", "auto", "auto"], free: true } };
  const webgl = (() => { try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; } })();
  // Phones and anyone saving data get the photo tour instead of downloading the 3D model (about 3.5 MB).
  // Set PHONE_3D to true to give phones the 3D tour too.
  const PHONE_3D = false, net = navigator.connection;
  const lite = (!PHONE_3D && matchMedia("(max-width: 700px)").matches) || net?.saveData || /2g/.test(net?.effectiveType ?? "");
  const steps = ROBOT_3D && location.protocol !== "file:" && webgl && !lite ? [...STEPS, YOURS] : STEPS;
  const list = `<ol class="steps">${steps.map((s, i) => `<li data-s="${i}"><div><h3>${s.name}</h3><p>${s.text}</p></div></li>`).join("")}</ol>`;
  let go, aim = () => {};

  if (steps.length > STEPS.length) {
    // ---------- 3D ----------
    // The stage colour: "navy" (the site's dark navy), "black", or "light" (pale honey). Dimmed parts fade into it.
    const LOOK = "navy", LIGHT = LOOK === "light";
    box.closest(".robot")?.classList.add("three", LOOK);
    box.innerHTML = `<div class="stage three"><model-viewer alt="3D model of our robot. In the last step you can spin it." environment-image="neutral" tone-mapping="neutral" exposure="1.05" shadow-intensity="1" shadow-softness=".9" interaction-prompt="none" disable-zoom disable-pan touch-action="pan-y" min-camera-orbit="auto 18deg 0.2m" max-camera-orbit="auto 102deg auto" camera-orbit="${YOURS.at.cam[0]}"></model-viewer>
      <i class="cover"></i><canvas class="lines" aria-hidden="true"></canvas><i class="scan"></i>
      <div class="load" role="status"><span></span><b>Loading the 3D robot</b></div>
      <div class="tools" hidden><button type="button" data-z=".8" aria-label="Zoom in">+</button><button type="button" data-z="1.25" aria-label="Zoom out">−</button><button type="button" data-z="0">Reset view</button></div><p class="hint" hidden>Drag to spin</p></div>${list}`;
    const stage = $(".stage", box), mv = $("model-viewer", box), lines = $(".lines", box), load = $(".load", box), tools = $(".tools", box), hint = $(".hint", box);
    // The model is meshopt-compressed, so the viewer needs this decoder. It only loads near the tour.
    // It's the copy from the same meshoptimizer that tools/prepare-robot-model.mjs compresses with.
    self.ModelViewerElement = { ...self.ModelViewerElement, meshoptDecoderLocation: "js/vendor/meshopt_decoder.js" };
    new IntersectionObserver(([e], io) => { if (!e.isIntersecting) return; io.disconnect(); const s = document.createElement("script"); s.type = "module"; s.src = "js/model-viewer.min.js"; document.head.append(s); mv.setAttribute("src", ROBOT_3D); }, { rootMargin: "100% 0px" }).observe(box);
    mv.addEventListener("progress", e => load.style.setProperty("--p", `${Math.round(e.detail.totalProgress * 100)}%`));
    mv.addEventListener("error", () => { load.querySelector("b").textContent = "The 3D robot couldn’t load. Try refreshing."; });

    // the CAD colours are flat CAD defaults; make them look like the real robot: brushed aluminium,
    // royal blue wedges, near-black printed parts
    function recolour(scene) {
      const maps = new Set(); scene.traverse(o => { const m = o.material; if (o.isMesh && m?.isMeshStandardMaterial) { m.metalness = .55; m.roughness = .42; if (m.map) maps.add(m.map); } });
      for (const t of maps) {
        const im = t.image, c = document.createElement("canvas"); if (!im?.width) continue; c.width = im.width; c.height = im.height;
        const g = c.getContext("2d"); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
        for (let i = 0; i < p.length; i += 4) {
          const r = p[i] / 255, gr = p[i + 1] / 255, b = p[i + 2] / 255, hi = Math.max(r, gr, b), lo = Math.min(r, gr, b), l = (hi + lo) / 2, s = hi === lo ? 0 : (hi - lo) / (1 - Math.abs(2 * l - 1));
          const h = hi === lo ? 0 : hi === r ? 60 * (((gr - b) / (hi - lo)) % 6) : hi === gr ? 60 * ((b - r) / (hi - lo) + 2) : 60 * ((r - gr) / (hi - lo) + 4), hue = (h + 360) % 360;
          let o = null;
          if (hue > 200 && hue < 232 && s > .25 && l > .45 && l < .82) o = [36, 72, 214];               // pale CAD blue: the wedges
          else if (hue >= 232 && hue < 250 && s > .8 && l > .3 && l < .56) o = [30, 52, 190];           // pure blue labels
          else if (s < .14 && l > .78) { const v = (.70 + (l - .78) * .45) * 255; o = [v, v + 1, v + 5]; } // CAD white: aluminium
          else if (s < .14 && l < .5) { const v = l * .55 * 255; o = [v, v, v + 2]; }                     // dark grey: near black
          if (o) [p[i], p[i + 1], p[i + 2]] = o;
        }
        g.putImageData(d, 0, 0); t.image = c; t.needsUpdate = true;
      }
    }
    // Light up one mechanism: a shader dims everything outside its boxes, with a soft edge.
    // model-viewer doesn't hand out its three.js scene, so this reaches in carefully and does nothing if it can't.
    let S = null; const now3 = { lo: [[9, 9, 9], [9, 9, 9]], hi: [[9, 9, 9], [9, 9, 9]], dim: 0 };
    function hook() {
      const key = Object.getOwnPropertySymbols(mv).find(s => s.description === "scene"), scene = key && mv[key]; if (!scene?.queueRender) return null;
      let root; scene.traverse(o => { if (o.name === "Robot") root = o.parent; }); if (!root) return null;
      recolour(scene);
      const V = scene.position.constructor, v3 = () => new V(9, 9, 9);
      const U = { uLo: { value: [v3(), v3()] }, uHi: { value: [v3(), v3()] }, uDim: { value: 0 }, uToModel: { value: root.matrixWorld.clone().invert() }, uFromModel: { value: root.matrixWorld.clone() },
        uSpC: { value: FLY.map(f => new V(...f.c)) }, uSpR: { value: FLY.map(f => new V(f.r, f.half, 0)) }, uSpA: { value: [0, 0] },
        uPaintLo: { value: HUBS.map(b => new V(...b[0])) }, uPaintHi: { value: HUBS.map(b => new V(...b[1])) } };
      const before = scene.onBeforeRender; scene.onBeforeRender = (...a) => { before?.apply(scene, a); U.uFromModel.value.copy(root.matrixWorld); U.uToModel.value.copy(root.matrixWorld).invert(); };   // the viewer moves the model to aim the camera
      const mats = new Set(); scene.traverse(o => { if (o.isMesh && o.material?.isMeshStandardMaterial) mats.add(o.material); });
      for (const m of mats) {
        m.onBeforeCompile = sh => {
          Object.assign(sh.uniforms, U);
          // vertex: the launcher wheels are fused into one big CAD mesh, so they spin here, by position
          sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform mat4 uToModel; uniform mat4 uFromModel; uniform vec3 uSpC[2]; uniform vec3 uSpR[2]; uniform float uSpA[2]; varying vec3 vModel;")
            .replace("#include <begin_vertex>", `#include <begin_vertex>
vec3 spM = (uToModel * modelMatrix * vec4(transformed, 1.0)).xyz; vec3 spC = vec3(0.0); float spA = 0.0;
for (int i = 0; i < 2; i++) { vec3 d = spM - uSpC[i]; if (uSpA[i] != 0.0 && abs(d.z) < uSpR[i].y && length(d.xy) < uSpR[i].x) { spC = uSpC[i]; spA = uSpA[i]; } }
if (spA != 0.0) { float cs = cos(spA), sn = sin(spA); vec2 d = spM.xy - spC.xy; spM.xy = spC.xy + vec2(d.x * cs - d.y * sn, d.x * sn + d.y * cs); transformed = (inverse(modelMatrix) * uFromModel * vec4(spM, 1.0)).xyz; }`)
            .replace("#include <project_vertex>", `#include <project_vertex>
vModel = (uToModel * modelMatrix * vec4(transformed, 1.0)).xyz;
#ifndef FLAT_SHADED
if (spA != 0.0) { vec3 nm = mat3(uToModel) * (transpose(mat3(viewMatrix)) * vNormal); float cs = cos(spA), sn = sin(spA); nm.xy = vec2(nm.x * cs - nm.y * sn, nm.x * sn + nm.y * cs); vNormal = normalize(mat3(viewMatrix) * (mat3(uFromModel) * nm)); }
#endif`);
          sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 uLo[2]; uniform vec3 uHi[2]; uniform float uDim; uniform vec3 uPaintLo[2]; uniform vec3 uPaintHi[2]; varying vec3 vModel;\nfloat outside(vec3 lo, vec3 hi) { vec3 d = max(lo - vModel, vModel - hi); return length(max(d, 0.0)); }")
            // the hubs are black in real life; the CAD has them grey
            .replace("#include <map_fragment>", "#include <map_fragment>\nif ((outside(uPaintLo[0], uPaintHi[0]) == 0.0 || outside(uPaintLo[1], uPaintHi[1]) == 0.0) && max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)) < 0.08) diffuseColor.rgb *= 0.07;")
            .replace("#include <opaque_fragment>", `#include <opaque_fragment>\nfloat k = uDim * smoothstep(0.0, 0.025, min(outside(uLo[0], uHi[0]), outside(uLo[1], uHi[1])));\n${{ light: "gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.93, 0.83, 0.56), k * 0.8);", navy: "gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * 0.1 + vec3(0.006, 0.007, 0.075), k);" }[LOOK] || "gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * 0.07 + vec3(0.004, 0.006, 0.016), k);"}`);
        };
        m.needsUpdate = true;
      }
      const push = () => { for (let i = 0; i < 2; i++) { U.uLo.value[i].set(...now3.lo[i]); U.uHi.value[i].set(...now3.hi[i]); } U.uDim.value = now3.dim; scene.queueRender(); };
      let show = null; try { show = rig(scene, root, U); } catch (e) { console.warn("robot tour: moving parts are off", e); }
      push(); return { scene, push, raf: 0, show };
    }

    // ---------- moving parts ----------
    // Where things are on models/robot-web.glb, in metres (x left/right, y up, z toward the front).
    const FLY = [{ c: [-0.031, 0.217, -0.071], r: 0.05, half: 0.017 }, { c: [-0.024, 0.186, -0.166], r: 0.061, half: 0.017 }];   // launcher wheels, turning about z
    const HUBS = [[[0.128, 0.216, -0.203], [0.1635, 0.365, -0.096]], [[0.128, 0.216, -0.003], [0.1635, 0.365, 0.104]]];         // Control Hub, Expansion Hub
    const POLLEN = 0.0356, YELLOW = [1, 0.56, 0.02];        // 2.8 in balls, honey yellow (linear)
    function rig(scene, root, U) {
      const meshes = []; scene.traverse(o => { if (o.isMesh && o.material?.isMeshStandardMaterial) meshes.push(o); });
      const V = scene.position.constructor, Group = root.constructor, Mesh = meshes[0].constructor, BG = meshes[0].geometry.constructor;
      const BA = meshes.flatMap(m => [m.geometry.index, ...Object.values(m.geometry.attributes)]).find(a => a?.isBufferAttribute && !a.isInterleavedBufferAttribute)?.constructor;
      scene.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert();
      // each separate part's centre and size, in model metres (the big fused CAD meshes are skipped)
      const parts = meshes.map(m => { const g = m.geometry; g.computeBoundingBox(); const b = g.boundingBox.clone().applyMatrix4(m.matrixWorld.clone().premultiply(inv)); const c = new V(); b.getCenter(c); const z = new V(); b.getSize(z); return { m, c, size: Math.max(z.x, z.y, z.z) }; }).filter(p => p.size < 0.09);
      // spin a set of parts about an x-axis line through (y, z)
      const axle = (y, z, pick) => { const p = new Group(); p.position.set(0, y, z); root.add(p); scene.updateMatrixWorld(true); for (const q of parts) if (pick(q.c, Math.hypot(q.c.y - y, q.c.z - z))) p.attach(q.m); return p; };
      const intake = axle(0.132, 0.132, (c, d) => Math.abs(c.x) < 0.125 && d < 0.068);
      const transfer = [[0.161, -0.054, -1], [0.236, -0.053, -1], [0.198, 0.012, 1], [0.178, -0.102, -1]].map(([y, z, dir]) => Object.assign(axle(y, z, (c, d) => c.x > 0.04 && c.x < 0.13 && d < 0.012), { dir }));
      const drive = [-0.175, 0.088].flatMap(z => [-1, 1].map(s => axle(0.052, z, (c, d) => Math.abs(c.x - s * 0.2055) < 0.03 && d < 0.058)));
      // pollen and the Limelight's lights: small spheres built by hand (three.js isn't exposed to us)
      const sphere = (r, n = 18) => { const pos = [], nor = [], idx = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const a = i / n * Math.PI, b = j / n * Math.PI * 2, x = Math.sin(a) * Math.cos(b), y = Math.cos(a), z = Math.sin(a) * Math.sin(b); pos.push(x * r, y * r, z * r); nor.push(x, y, z); } for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j, b = a + n + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); } const g = new BG(); g.setAttribute("position", new BA(new Float32Array(pos), 3)); g.setAttribute("normal", new BA(new Float32Array(nor), 3)); g.setIndex(idx); g.computeBoundingSphere(); return g; };
      const paint = (rgb, glow) => { const m = meshes[0].material.clone(); m.onBeforeCompile = () => {}; Object.assign(m, { map: null, metalness: 0, roughness: .55, transparent: false, opacity: 1 }); m.color.setRGB(...rgb); if (glow) { m.emissive.setRGB(...glow); m.toneMapped = false; } m.needsUpdate = true; return m; };
      const ballGeo = sphere(POLLEN, 24), ballMat = paint(YELLOW); ballMat.roughness = .42; ballMat.emissive.setRGB(.06, .035, 0);
      const ghostMats = [.32, .18, .09].map(o => { const m = ballMat.clone(); m.onBeforeCompile = () => {}; Object.assign(m, { transparent: true, opacity: o, depthWrite: false }); return m; });
      // a pollen ball, with a short fading trail that follows where it has been
      const ball = () => { const b = new Mesh(ballGeo, ballMat); b.visible = false; root.add(b); b.userData.trail = ghostMats.map(m => { const g = new Mesh(ballGeo, m); g.visible = false; root.add(g); return g; }); b.userData.past = []; return b; };
      const balls = [ball(), ball(), ball(), ball()];
      const put = (b, p, size = 1, trail = false) => {
        b.visible = size > 0.01; b.position.set(...p); b.scale.setScalar(Math.max(size, 0.01));
        const past = b.userData.past; past.unshift([...p]); past.length = Math.min(past.length, 12);
        b.userData.trail.forEach((g, i) => { const q = past[(i + 1) * 3]; g.visible = trail && b.visible && !!q; if (q) { g.position.set(...q); g.scale.setScalar(size * (1 - i * .12)); } });
      };
      const hide = b => { b.visible = false; b.userData.past.length = 0; b.userData.trail.forEach(g => g.visible = false); };
      // a smooth path through points, walked at even speed: u from 0 to 1
      const path = pts => { const P = pts.map(p => new V(...p)), seg = [], n = 240; const at = u => { const f = Math.min(P.length - 1.0001, u * (P.length - 1)), i = Math.floor(f), t = f - i, p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)], t2 = t * t, t3 = t2 * t;
          return ["x", "y", "z"].map(k => .5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)); };
        let len = 0, prev = at(0); seg.push(0); for (let i = 1; i <= n; i++) { const q = at(i / n); len += Math.hypot(q[0] - prev[0], q[1] - prev[1], q[2] - prev[2]); seg.push(len); prev = q; }
        return s => { const d = Math.min(1, Math.max(0, s)) * len; let i = seg.findIndex(v => v >= d); i = Math.max(1, i); return at((i - 1 + (d - seg[i - 1]) / ((seg[i] - seg[i - 1]) || 1)) / n); }; };
      const smooth = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
      // transfer: up the column between the tubing wheels (x 0.086, z -0.021), then over into the launcher
      const lift = path([[0.086, 0.06, 0.07], [0.086, 0.1, 0.0], [0.086, 0.16, -0.021], [0.086, 0.24, -0.021], [0.08, 0.3, -0.03], [0.02, 0.315, -0.055], [-0.03, 0.3, -0.071]]);
      // Limelight face: tilted toward -x, centred near (0.004, 0.365, -0.082)
      const n = [-0.643, 0.766, 0], up = [0.766, 0.643, 0], led = (z, rgb) => { const m = new Mesh(sphere(0.0028, 10), paint([0, 0, 0], rgb.map(v => v * .25))); m.position.set(0.004 + up[0] * 0.013 + n[0] * 0.0015, 0.365 + up[1] * 0.013 + n[1] * 0.0015, z); m.userData.rgb = rgb; root.add(m); return m; };
      const leds = [led(-0.062, [0.1, 1, 0.2]), led(-0.053, [1, 0.08, 0.05])];
      const glow = (m, k) => { m.material.emissive.setRGB(...m.userData.rgb.map(v => v * k)); };

      // each show: how long it runs (s), and what happens at time t (dt = seconds since last frame)
      const ease = (t, len, ramp = .3) => Math.min(1, t / ramp, (len - t) / ramp);
      // launcher: the ball rides round the -x side of a wheel, between wheel and hood, then leaves along the tangent
      // and flies under gravity. SLOW = slow motion, so a real ~6 m/s shot stays on screen long enough to follow.
      const SLOW = .17, SPEED = 5.5, FROM = 240 * Math.PI / 180, TO = 168 * Math.PI / 180, GRIP = .4;
      const shoot = (b, w, t) => {
        const R = w.r + POLLEN - .004, cx = w.c[0], cy = w.c[1], z = w.c[2];
        if (t < 0) return hide(b);
        if (t < GRIP) { const u = t / GRIP, a = FROM + (TO - FROM) * u * u; return put(b, [cx + R * Math.cos(a), cy + R * Math.sin(a), z], smooth(u * 4), u > .5); }   // speeding up round the wheel
        const s = (t - GRIP) * SLOW, vx = SPEED * Math.sin(TO), vy = -SPEED * Math.cos(TO), x = cx + R * Math.cos(TO) + vx * s, y = cy + R * Math.sin(TO) + vy * s - 4.9 * s * s;
        put(b, [x, y, z], 1 - smooth((t - GRIP - 1.1) / .3), true);
      };
      const SHOWS = {
        intake: { len: 1.5, at: (t, dt) => { intake.rotation.x += dt * 13 * ease(t, 1.5); } },
        transfer: { len: 3.2, at: (t, dt) => { const k = ease(t, 3.2, .4); for (const w of transfer) w.rotation.x += dt * 12 * k * w.dir;
          [0, 1].forEach(i => { const u = (t - .15 - i * .9) / 2.1; if (u < 0 || u > 1) return hide(balls[i]); put(balls[i], lift(smooth(u) * .35 + u * .65), smooth(u * 8) * (1 - smooth((u - .9) * 10))); }); } },
        launcher: { len: 2.6, at: (t, dt) => { const k = ease(t, 2.6, .35); U.uSpA.value[0] -= dt * 30 * k; U.uSpA.value[1] -= dt * 30 * k;
          shoot(balls[2], FLY[0], t - .45); shoot(balls[3], FLY[1], t - .8); } },
        limelight: { len: 3, at: t => { glow(leds[0], 1.4 + .4 * Math.sin(t * 5)); glow(leds[1], Math.sin(t * 9) > 0 ? 1.6 : .15); } },
        drive: { len: 1.5, at: (t, dt) => { for (const w of drive) w.rotation.x += dt * 9 * ease(t, 1.5); } },
      };
      let raf = 0, cur = null;
      const reset = () => { balls.forEach(hide); for (const l of leds) glow(l, .25); U.uSpA.value[0] = U.uSpA.value[0] % (Math.PI * 2) || 0; U.uSpA.value[1] = U.uSpA.value[1] % (Math.PI * 2) || 0; scene.queueRender(); };
      return name => {
        cancelAnimationFrame(raf); reset(); cur = SHOWS[name]; if (!cur || isCalm()) return;
        const start = performance.now() + 1000, rest = 2.2; let last = performance.now();   // wait for the camera, then play, pause, play again
        const tick = now => {
          const dt = Math.min(.05, (now - last) / 1000), t = (now - start) / 1000; last = now;
          if (t >= 0) { const lt = t % (cur.len + rest); if (lt < cur.len) cur.at(lt, dt); else if (lt - dt < cur.len) { reset(); } scene.queueRender(); }
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      };
    }
    function light(lit) {
      if (!S) return;
      const from = JSON.parse(JSON.stringify(now3)), to = lit ? { lo: [0, 1].map(i => (lit[i] || lit[0])[0]), hi: [0, 1].map(i => (lit[i] || lit[0])[1]), dim: 1 } : { lo: from.lo, hi: from.hi, dim: 0 };
      if (!from.dim) { from.lo = to.lo; from.hi = to.hi; }     // nothing lit yet: fade in where it is, don't slide
      const t0 = performance.now(), T = isCalm() ? 0 : 1000; cancelAnimationFrame(S.raf);
      const tick = t => {
        const p = T ? Math.min(1, (t - t0) / T) : 1, e = p < .5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
        for (const k of ["lo", "hi"]) for (let i = 0; i < 2; i++) for (let a = 0; a < 3; a++) now3[k][i][a] = from[k][i][a] + (to[k][i][a] - from[k][i][a]) * e;
        now3.dim = from.dim + (to.dim - from.dim) * e; S.push(); if (p < 1) S.raf = requestAnimationFrame(tick);
      };
      S.raf = requestAnimationFrame(tick);
    }
    // Blueprint: draw every part in its own flat colour, find where colours change, and trace those
    // edges (plus strong shading edges) as blue lines. Taken from the live camera, so it lines up exactly.
    async function trace() {
      const meshes = []; S.scene.traverse(o => { if (o.isMesh && o.material?.isMeshStandardMaterial) meshes.push(o); });
      const real = meshes.map(m => m.material), shadow = mv.shadowIntensity;
      const grab = async () => { const img = new Image(); img.src = mv.toDataURL("image/png"); await img.decode(); const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0); return g.getImageData(0, 0, c.width, c.height); };
      meshes.forEach((m, i) => { const d = m.material.clone(); Object.assign(d, { map: null, metalness: 0, roughness: 1, envMapIntensity: 0, toneMapped: false, transparent: false, opacity: 1 }); d.color.setRGB(0, 0, 0); d.emissive.setRGB(((i * 97) % 255) / 255, ((i * 57 + 80) % 255) / 255, ((i * 23 + 160) % 255) / 255); m.material = d; });
      mv.shadowIntensity = 0; await mv.updateComplete;
      let id; try { id = await grab(); } finally { meshes.forEach((m, i) => { m.material.dispose(); m.material = real[i]; }); mv.shadowIntensity = shadow; await mv.updateComplete; }
      const lit = await grab(), W = id.width, H = id.height, A = id.data, L = lit.data, out = new ImageData(W, H), O = out.data, px = Math.max(1, Math.round(W / mv.clientWidth));
      const lum = i => L[i] * .3 + L[i + 1] * .59 + L[i + 2] * .11;
      for (let y = px; y < H - px; y++) for (let x = px; x < W - px; x++) {
        const i = (y * W + x) * 4; let e = 0;
        for (const j of [i + 4 * px, i + W * 4 * px]) if (Math.abs(A[i] - A[j]) + Math.abs(A[i + 1] - A[j + 1]) + Math.abs(A[i + 2] - A[j + 2]) > 6) e = 1;
        const s = Math.hypot(lum(i + 4) - lum(i - 4), lum(i + W * 4) - lum(i - W * 4)), v = Math.max(e, Math.min(1, Math.max(0, (s - 28) / 60)) * .55);
        if (v > 0) { [O[i], O[i + 1], O[i + 2]] = LIGHT ? [35, 38, 145] : [150, 185, 255]; O[i + 3] = v * 255; }
      }
      lines.width = W; lines.height = H; lines.getContext("2d").putImageData(out, 0, 0);
    }

    let now = -1, ready = false, seen = false, built = false;
    const cam = s => { const [o, t, f] = s.at.cam; mv.cameraOrbit = o; mv.cameraTarget = t; mv.fieldOfView = f; if (isCalm()) mv.jumpCameraToGoal(); };
    go = i => {
      if (i === now) return; now = i; const s = steps[i];
      $$(".steps li", box).forEach((li, n) => li.classList.toggle("on", n === i));
      if (!ready) return;
      cam(s); light(s.at.lit); S?.show?.(s.at.show);
      const free = !!s.at.free; mv.toggleAttribute("camera-controls", free); tools.hidden = !free; hint.hidden = !free || stage.classList.contains("played");
    };
    async function intro() {
      if (built || !ready || !seen) return; built = true;
      if (now === 0 && !isCalm() && S) { try { mv.jumpCameraToGoal(); await new Promise(r => requestAnimationFrame(r)); await trace(); } catch { /* no blueprint, still sweep in */ } }
      else stage.classList.add("instant");
      requestAnimationFrame(() => stage.classList.add("built"));
    }
    mv.addEventListener("load", () => {
      ready = true; load.hidden = true;
      try { S = hook(); } catch { S = null; }
      const i = now; now = -1; go(Math.max(0, i)); mv.jumpCameraToGoal(); intro();
    });
    new IntersectionObserver(([e]) => { if (e.isIntersecting) { seen = true; intro(); } }, { threshold: .35 }).observe(stage);
    tools.addEventListener("click", e => {
      const z = e.target.closest("button")?.dataset.z; if (z === undefined) return;
      if (+z) { const o = mv.getCameraOrbit(); mv.cameraOrbit = `${o.theta}rad ${o.phi}rad ${Math.min(2.4, Math.max(.25, o.radius * z))}m`; }
      else cam(YOURS);
    });
    mv.addEventListener("camera-change", e => { if (e.detail.source === "user-interaction") { stage.classList.add("played"); hint.hidden = true; } });
  } else {
    // ---------- Photos ----------
    // one soft-edged mask per mechanism keeps it bright while the rest of the photo dims
    const mask = (v, parts) => { const [w, h] = VIEWS[v]; return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><filter id="f" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter><g filter="url(#f)">${parts.map(p => `<polygon points="${p.join(" ")}"/>`).join("")}</g></svg>`)}")`; };
    box.innerHTML = `<div class="stage"><div class="cam">${Object.entries(VIEWS).map(([v, [w, h, alt]]) => `<div class="shot" data-view="${v}" style="aspect-ratio:${w}/${h}"><img class="base" src="images/robot/${v}.webp" width="${w}" height="${h}" alt="${alt}">${STEPS.map((s, i) => s.view === v && s.parts ? `<img class="lit" data-s="${i}" src="images/robot/${v}.webp" alt="" style='-webkit-mask-image:${mask(v, s.parts)};mask-image:${mask(v, s.parts)}'>` : "").join("")}${v === "front" ? '<img class="lines" src="images/robot/front-lines.webp" alt=""><i class="scan"></i>' : ""}<svg viewBox="0 0 ${w} ${h}" aria-hidden="true">${STEPS.map((s, i) => s.view === v && s.cue ? `<g data-s="${i}">${s.cue}</g>` : "").join("")}</svg></div>`).join("")}</div></div>${list}`;
    const stage = $(".stage", box), cam = $(".cam", box); let now = -1;
    // fit the whole photo, or move in on the mechanism
    aim = () => {
      const s = STEPS[Math.max(0, now)], [w, h] = VIEWS[s.view], W = stage.clientWidth, H = stage.clientHeight, fit = Math.min(W * .84 / w, H * .84 / h); let k = fit, cx = w / 2, cy = h / 2;
      if (s.parts) { const p = s.parts.flat(), xs = p.map(q => q[0]), ys = p.map(q => q[1]), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys); k = Math.min(fit * 1.75, W * .74 / (b - a), H * .74 / (d - c)); k = Math.max(k, fit); cx += ((a + b) / 2 - cx) * Math.min(1, (k / fit - 1) / .5); cy += ((c + d) / 2 - cy) * Math.min(1, (k / fit - 1) / .5); }
      for (const el of $$(".shot", cam)) { const [vw] = VIEWS[el.dataset.view]; el.style.width = `${vw * fit}px`; if (el.dataset.view === s.view) el.style.transform = `translate(${(W / 2 - cx * k).toFixed(1)}px, ${(H / 2 - cy * k).toFixed(1)}px) scale(${(k / fit).toFixed(3)})`; }
    };
    go = i => {
      if (i === now) return; now = i; const s = STEPS[i]; aim(); stage.classList.toggle("focus", !!s.parts);
      $$(".shot", cam).forEach(el => el.classList.toggle("on", el.dataset.view === s.view)); $$(".lit, g[data-s]", cam).forEach(el => el.classList.toggle("on", +el.dataset.s === i)); $$(".steps li", box).forEach((li, n) => li.classList.toggle("on", n === i));
    };
    new ResizeObserver(() => aim()).observe(stage);
    new IntersectionObserver(([e], io) => { if (e.isIntersecting) { stage.classList.add("built"); io.disconnect(); } }, { threshold: .35 }).observe(stage);
  }

  // the step whose words have reached the reading line is the one on stage
  const items = $$(".steps li", box), phone = matchMedia("(max-width: 900px)");
  const pick = () => { const line = innerHeight * (phone.matches ? .8 : .56); let i = 0; items.forEach((li, n) => { if (li.firstElementChild.getBoundingClientRect().top < line) i = n; }); go(i); };
  let asked = 0; addEventListener("scroll", () => { if (!asked) asked = requestAnimationFrame(() => { asked = 0; pick(); }); }, { passive: true }); go(0); pick();
})();
