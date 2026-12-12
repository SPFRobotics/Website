// The bees. One see-through canvas sits on top of the page and every bee is drawn on it.
//   Bees.burst(x, y, n)   a few bees flutter out of a spot and fly away
//   Bees.puff(x, y)       a puff of pollen
//   Bees.roam(element, n) bees that live in one part of the page while it's on screen
// Drawing stops whenever there is nothing to show, so it costs nothing while idle.
const Bees = (() => {
  const MAX = 14,
    INK = "#12144f",
    HONEY = "#ffc629";
  let cv,
    g,
    dpr = 1,
    W = 0,
    H = 0,
    list = [],
    dust = [],
    raf = 0,
    last = 0;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const mouse = { x: -999, y: -999, t: 0 };
  addEventListener(
    "pointermove",
    (e) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      mouse.t = performance.now();
    },
    { passive: true },
  );

  const fit = () => {
    dpr = Math.min(2, devicePixelRatio || 1);
    W = innerWidth;
    H = innerHeight;
    cv.width = W * dpr;
    cv.height = H * dpr;
  };
  const start = () => {
    if (!cv) {
      cv = document.createElement("canvas");
      cv.className = "bee-sky";
      cv.setAttribute("aria-hidden", "true");
      document.body.append(cv);
      g = cv.getContext("2d");
      fit();
      addEventListener("resize", fit);
    }
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
  };

  // One bee, drawn facing right around (0, 0), about 30 units long.
  function drawBee(b, t) {
    g.save();
    g.translate(b.x, b.y);
    const s = b.size * b.grow,
      left = b.face < 0;
    g.scale(left ? -s : s, s);
    g.rotate(Math.max(-0.5, Math.min(0.5, b.vy / 260)) + Math.sin(t / 90 + b.seed) * 0.05);
    g.globalAlpha = b.alpha;
    g.lineWidth = 1.8;
    g.strokeStyle = INK;
    g.lineJoin = g.lineCap = "round";
    const flap = 0.35 + 0.65 * Math.abs(Math.sin(t / 22 + b.seed));
    g.fillStyle = "rgba(226,233,255,.92)";
    for (const [x, r] of [
      [-3, -0.35],
      [4, 0.25],
    ]) {
      g.save();
      g.translate(x, -7);
      g.rotate(r);
      g.scale(1, flap);
      g.beginPath();
      g.ellipse(0, -7, 4.8, 8, 0, 0, 7);
      g.fill();
      g.stroke();
      g.restore();
    }
    g.beginPath();
    g.moveTo(-13, 1);
    g.lineTo(-17, 2);
    g.stroke();
    g.fillStyle = HONEY;
    g.beginPath();
    g.ellipse(-1, 0, 12.5, 8.5, 0, 0, 7);
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = INK;
    g.fillRect(-8, -10, 3.8, 20);
    g.fillRect(-0.5, -10, 3.8, 20);
    g.restore();
    g.beginPath();
    g.ellipse(-1, 0, 12.5, 8.5, 0, 0, 7);
    g.stroke();
    g.fillStyle = HONEY;
    g.beginPath();
    g.arc(11, -2, 6.5, 0, 7);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(12, -8);
    g.quadraticCurveTo(13, -13, 17, -14);
    g.moveTo(15, -7);
    g.quadraticCurveTo(17, -11, 20, -10.5);
    g.stroke();
    // safety goggles, always
    g.fillStyle = "#fff";
    g.beginPath();
    g.arc(13, -2.5, 3.5, 0, 7);
    g.fill();
    g.stroke();
    g.fillStyle = INK;
    g.beginPath();
    g.arc(14, -2.3, 1.4, 0, 7);
    g.fill();
    g.restore();
  }

  function tick(t) {
    const dt = Math.min(0.04, (t - last) / 1000);
    last = t;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    for (const p of dust) {
      p.age += dt;
      p.vy += 260 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      g.globalAlpha = Math.max(0, 1 - p.age / p.life);
      g.fillStyle = p.c;
      g.beginPath();
      g.arc(p.x, p.y, p.r, 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
    dust = dust.filter((p) => p.age < p.life);
    for (const b of list) {
      b.age += dt;
      b.grow = Math.min(1, b.grow + dt * 6);
      if (b.home) {
        // lives in one part of the page
        const r = b.home.getBoundingClientRect();
        b.gone = !b.home.isConnected || r.bottom < -60 || r.top > H + 60;
        if (b.gone) continue;
        if (b.age > b.turn) {
          b.tx = rnd(0.04, 0.96);
          b.ty = rnd(0.08, 0.92);
          b.turn = b.age + rnd(1.5, 4);
        }
        let gx = r.left + b.tx * r.width,
          gy = r.top + b.ty * r.height;
        const near = Math.hypot(mouse.x - b.x, mouse.y - b.y);
        if (near < 220 && t - mouse.t < 900) {
          gx = mouse.x - Math.sign(b.vx || 1) * 34;
          gy = mouse.y - 26;
        } // curious about your cursor
        const d = Math.hypot(gx - b.x, gy - b.y) || 1,
          pull = Math.min(130, d * 1.5);
        b.vx += (((gx - b.x) / d) * pull - b.vx) * dt * 1.8;
        b.vy += (((gy - b.y) / d) * pull - b.vy) * dt * 1.8;
        b.y += r.top - (b.lastTop ?? r.top);
        b.lastTop = r.top; // move with the page when it scrolls
      } else {
        // flutters away
        b.dir += Math.sin(b.age * 7 + b.seed) * dt * 5;
        b.vx = Math.cos(b.dir) * b.speed;
        b.vy = Math.sin(b.dir) * b.speed + Math.sin(b.age * 11 + b.seed) * 60;
        b.alpha = Math.min(1, (b.life - b.age) * 3);
        b.gone = b.age > b.life;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt + Math.sin(t / 160 + b.seed) * 14 * dt;
      if (Math.abs(b.vx) > 12) b.face = Math.sign(b.vx);
      if (!b.gone) drawBee(b, t);
    }
    list = list.filter((b) => (b.home ? b.home.isConnected : !b.gone));
    raf = list.some((b) => !b.gone) || dust.length ? requestAnimationFrame(tick) : 0;
  }

  const bee = (o) => ({
    age: 0,
    grow: 0,
    alpha: 1,
    face: 1,
    vx: 0,
    vy: 0,
    seed: rnd(0, 9),
    size: rnd(0.6, 0.95),
    ...o,
  });
  const api = {
    burst(
      x,
      y,
      n = 4,
      { up = false, speed = [120, 230], life = [1, 1.9], size = [0.5, 0.85], max = MAX } = {},
    ) {
      if (isCalm()) return;
      for (let i = 0; i < n && list.length < max; i++)
        list.push(
          bee({
            x: x + rnd(-10, 10),
            y: y + rnd(-4, 4),
            size: rnd(...size),
            dir: up ? rnd(-2.7, -0.44) : rnd(0, 6.283),
            speed: rnd(...speed),
            life: rnd(...life),
          }),
        );
      start();
    },
    puff(x, y, n = 14, colors = ["#ffc629", "#ffdd75", "#e59f00"]) {
      if (isCalm()) return;
      for (let i = 0; i < n; i++) {
        const a = rnd(0, 6.283),
          v = rnd(50, 210);
        dust.push({
          x,
          y,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v - 80,
          r: rnd(1.5, 4.5),
          c: colors[i % colors.length],
          age: 0,
          life: rnd(0.4, 0.9),
        });
      }
      start();
    },
    roam(el, n = 4) {
      if (!el) return;
      const go = () => {
        if (isCalm() || list.some((b) => b.home === el)) return;
        const r = el.getBoundingClientRect();
        for (let i = 0; i < n; i++)
          list.push(
            bee({
              home: el,
              x: r.left + rnd(0.1, 0.9) * r.width,
              y: r.top + rnd(0.1, 0.9) * r.height,
              tx: rnd(0, 1),
              ty: rnd(0, 1),
              turn: 0,
            }),
          );
        start();
      };
      new IntersectionObserver(([e]) => {
        if (e.isIntersecting) {
          go();
          if (!isCalm()) start();
        }
      }).observe(el);
      document.addEventListener("calmchange", go);
    },
    stop() {
      list = [];
      dust = [];
      if (g) {
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, cv.width, cv.height);
      }
    },
  };
  document.addEventListener("calmchange", () => {
    if (isCalm()) api.stop();
  });

  // A couple of bees slip out from under a main menu item when you point at it. Dropdown items
  // stay quiet, and there is a pause between groups so the header never gets crowded.
  let lastNav = 0;
  $$(".top nav > a, .top .drop-btn").forEach((a) =>
    a.addEventListener("pointerenter", (e) => {
      const now = performance.now();
      if (e.pointerType !== "mouse" || now - lastNav < 650) return;
      lastNav = now;
      const r = a.getBoundingClientRect();
      api.burst(r.left + r.width / 2, r.bottom - 4, 1, { speed: [90, 190], life: [0.8, 1.3], max: 8 });
    }),
  );
  return api;
})();
