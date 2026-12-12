import * as T from "./vendor/three.module.min.js";
import { loadRobot, gamePiece, piecePosition, studio } from "./cad.js";

// Azimuth, elevation, radius, target, then visible mechanisms in the cutaway.
const cameras = [
  [31, 20, 1.34, [0, 0.175, 0.052], []],
  [20, 10, 0.73, [0.035, 0.103, 0.134], ["roller", "intake", "wedges"]],
  [12, 36, 0.88, [0, 0.073, 0.16], ["wedges", "roller", "intake"]],
  [78, 18, 0.78, [0.074, 0.18, 0], ["liftHigh", "liftLow", "liftFront", "transfer"]],
  [7, 12, 1.03, [-0.04, 0.247, -0.077], ["launcher", "flyA", "flyB"]],
  [-65, 26, 0.43, [0, 0.36, -0.086], ["vision"]],
  [93, 15, 0.78, [0.145, 0.27, -0.061], ["electronics"]],
  [
    -69,
    11,
    0.91,
    [-0.194, 0.071, -0.04],
    ["wheelFrontLeft", "wheelRearLeft", "wheelFrontRight", "wheelRearRight"],
  ],
];
const clamp = T.MathUtils.clamp;

export async function createViewer(stage, url, calm, onFailure) {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Team 17670 robot. Drag or use the arrow keys to rotate.");
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(34, 1, 0.01, 8);
  const robot = await loadRobot(url);
  scene.add(robot.model);
  studio(renderer, scene);
  scene.add(new T.HemisphereLight("#ffffff", "#7889c7", 1.05));
  const key = new T.DirectionalLight("#fff6e2", 1.95);
  key.position.set(1, 3, 2);
  const rim = new T.DirectionalLight("#accbff", 2.5);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, {
    left: -0.4,
    right: 0.4,
    top: 0.4,
    bottom: -0.4,
    near: 0.1,
    far: 5,
  });
  key.shadow.normalBias = 0.001;
  key.shadow.bias = -0.0001;
  rim.position.set(-2, 1, -2);
  scene.add(key, rim);

  const floor = new T.GridHelper(2.4, 24, 0x849cee, 0x6171b5);
  floor.material.transparent = true;
  floor.material.opacity = 0.19;
  scene.add(floor);
  const shadow = new T.Mesh(
    new T.PlaneGeometry(0.82, 0.74),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader:
        "varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader:
        "varying vec2 v; void main(){gl_FragColor=vec4(.01,.01,.06,.73*(1.-smoothstep(.12,.5,length(v-.5))));}",
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.001;
  scene.add(shadow);

  const balls = { pollen: gamePiece("pollen", true), nectar: gamePiece("nectar", true) };
  // Reveal the game piece through the shell in the cutaway. The ball is
  // still lit in world space so its spin and surface stay easy to read.
  for (const ball of Object.values(balls)) {
    ball.material.transparent = true;
    ball.material.depthTest = false;
    ball.renderOrder = 5;
    scene.add(ball);
  }
  const trail = Array.from({ length: 16 }, () => {
    const bead = new T.Mesh(
      new T.SphereGeometry(0.004, 8, 6),
      new T.MeshBasicMaterial({ depthTest: false, depthWrite: false, transparent: true }),
    );
    bead.renderOrder = 4;
    scene.add(bead);
    return bead;
  });
  let active = 0,
    progress = 0,
    kind = "pollen",
    visible = false,
    pending,
    stamp = 0,
    driveStart = 0;
  const target = new T.Vector3(...cameras[0][3]),
    desired = target.clone();
  let [theta, phi, radius] = cameras[0];
  let az = theta,
    el = phi,
    distance = radius;
  function positionAt(u) {
    if (u <= 0.87) return piecePosition(u / 0.87, kind);
    // Slow the exit so the upward tangent remains visible after release.
    const dt = (u - 0.87) * 0.5;
    return piecePosition(1, kind).add(new T.Vector3(dt * 1.3, dt * (5.15 - 4.905 * dt), 0));
  }
  function pose() {
    const show = active <= 4;
    for (const [name, ball] of Object.entries(balls)) ball.visible = show && kind === name;
    const ball = balls[kind];
    ball.position.copy(positionAt(progress));
    ball.rotation.x = -progress * 16;
    ball.rotation.z = -Math.max(progress - 0.63, 0) * 19;
    trail.forEach((dot, j) => {
      const u = progress - (j + 1) * 0.013;
      dot.visible = show && u > 0;
      if (!dot.visible) return;
      dot.position.copy(positionAt(u));
      dot.material.color.set(kind === "pollen" ? "#ffe690" : "#80cfff");
      dot.material.opacity = (1 - j / trail.length) * 0.87;
    });
    robot.spin(progress * 8, progress * 0.32);
    desired.fromArray(cameras[active][3]);
    if (active === 4) desired.y += Math.max(progress - 0.875, 0) * 1.53;
  }
  function request() {
    if (visible && !pending) pending = requestAnimationFrame(render);
  }
  function render(now) {
    pending = 0;
    if (!visible) return;
    const dt = Math.min(0.05, (now - stamp) / 1000);
    stamp = now;
    const k = calm() ? 1 : 1 - Math.exp(-dt * 10);
    theta += k * (az - theta);
    phi += k * (el - phi);
    radius += k * (distance - radius);
    target.lerp(desired, k);
    const moving =
      Math.abs(az - theta) +
        Math.abs(el - phi) +
        Math.abs(radius - distance) * 50 +
        target.distanceTo(desired) * 80 >
      0.015;
    cam.position
      .setFromSphericalCoords(
        radius / Math.min(cam.aspect, 1),
        T.MathUtils.degToRad(90 - phi),
        T.MathUtils.degToRad(theta),
      )
      .add(target);
    cam.lookAt(target);
    const driving = active === 7 && !calm() && now - driveStart < 2600;
    if (driving) robot.spin(0, (now - driveStart) * 0.00032);
    renderer.render(scene, cam);
    if (moving || driving) request();
  }
  function reset() {
    [az, el, distance] = cameras[active];
    request();
  }
  function update(i, t, piece) {
    if (i !== active) {
      active = i;
      if (active === 7) driveStart = performance.now();
      robot.isolate(cameras[i][4]);
      reset();
    }
    progress = t;
    kind = piece;
    pose();
    request();
  }
  function resize() {
    const w = stage.clientWidth,
      h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(1.65, devicePixelRatio));
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    request();
  }
  function setVisible(v) {
    visible = v;
    if (v) request();
  }
  const hint = stage.querySelector(".hint");
  let grab;
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    grab = { x: e.clientX, y: e.clientY, az, el };
    hint.hidden = true;
  };
  canvas.onpointermove = (e) => {
    if (!grab) return;
    az = grab.az + (grab.x - e.clientX) * 0.45;
    el = clamp(grab.el + (e.clientY - grab.y) * 0.38, 0, 86);
    request();
  };
  canvas.onlostpointercapture = () => {
    grab = null;
  };
  canvas.onkeydown = (e) => {
    const turn = { ArrowLeft: -12, ArrowRight: 12 }[e.key];
    const tilt = { ArrowUp: 8, ArrowDown: -8 }[e.key];
    if (!turn && !tilt) return;
    e.preventDefault();
    az += turn || 0;
    el = clamp(el + (tilt || 0), 0, 86);
    request();
  };
  stage.querySelectorAll("[data-zoom]").forEach(
    (button) =>
      (button.onclick = () => {
        const factor = +button.dataset.zoom;
        if (!factor) return reset();
        distance = clamp(distance * factor, 0.25, 2.4);
        request();
      }),
  );
  canvas.addEventListener("webglcontextlost", onFailure, { once: true });
  stage.querySelector(".poster").replaceWith(canvas);
  stage.querySelector(".tools").hidden = hint.hidden = false;
  new ResizeObserver(resize).observe(stage);
  resize();
  return { update, reset, setVisible };
}
