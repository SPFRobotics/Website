// Honeycomb backgrounds. LiveComb fills an element with cells that warm up softly near your cursor.
//   LiveComb(element, { R, cell(x, y, q, r, W, H) })   cell() returns how a cell looks, or null for none:
//     { fill, line, size (0 to 1), hot (color when warm), glow (0 to 1, a slow shimmer) }
const Hex = {
  path(g, x, y, r) {
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i + Math.PI / 6;
      g.lineTo(x + r * Math.cos(a), y + r * Math.sin(a));
    }
    g.closePath();
  },
  hash: (q, r) => Math.abs(Math.sin(q * 127.1 + r * 311.7) * 43758.5453) % 1,
  honey: ["#ffc629", "#ffd046", "#fbb915", "#ffda6b"],
};
const Cursor = { x: -9999, y: -9999 };
addEventListener(
  "pointermove",
  (e) => {
    if (e.pointerType === "mouse") {
      Cursor.x = e.clientX;
      Cursor.y = e.clientY;
    }
  },
  { passive: true },
);
document.documentElement.addEventListener("pointerleave", () => {
  Cursor.x = Cursor.y = -9999;
});

function LiveComb(
  host,
  { R = 30, below = 0, cell, originY = () => 0, sticky = false, shimmer = false } = {},
) {
  const cv = document.createElement("canvas"),
    g = cv.getContext("2d");
  cv.className = "livecomb";
  cv.setAttribute("aria-hidden", "true");
  if (sticky) {
    const box = document.createElement("div");
    box.className = "livecomb-track";
    box.append(cv);
    host.prepend(box);
  } else host.prepend(cv);
  const heat = new Map(),
    w = R * Math.sqrt(3);
  let W = 0,
    H = 0,
    VH = 0,
    raf = 0,
    last = 0,
    seen = false;
  const at = (q, r) => [W / 2 + (q + (r & 1 ? 0.5 : 0)) * w, originY(H) + r * R * 1.5];
  function paint(t) {
    const off = sticky ? cv.getBoundingClientRect().top - host.getBoundingClientRect().top : 0,
      r0 = Math.floor((off - originY(H)) / (R * 1.5)) - 1,
      r1 = Math.ceil((off + VH - originY(H)) / (R * 1.5)) + 1,
      qn = Math.ceil(W / w / 2) + 1;
    g.clearRect(0, 0, W, VH);
    g.save();
    g.translate(0, -off);
    for (let r = r0; r <= r1; r++)
      for (let q = -qn; q <= qn; q++) {
        const [x, y] = at(q, r),
          c = cell(x, y, q, r, W, H);
        if (!c) continue;
        const size = c.size ?? 1,
          h = heat.get(r * 4096 + q)?.h || 0;
        if (c.fill && size > 0) {
          Hex.path(g, x, y, (R - (c.gap ?? 1.5)) * size);
          g.fillStyle = c.fill;
          g.fill();
        }
        if (c.line) {
          Hex.path(g, x, y, R - 3);
          g.strokeStyle = c.line;
          g.lineWidth = 2;
          g.stroke();
        }
        if (shimmer && c.glow && !isCalm()) {
          const s = Math.sin(t / 1500 + Hex.hash(q, r) * 6.28 + x / 320);
          if (s > 0.8) {
            g.globalAlpha = (s - 0.8) * 5 * c.glow;
            g.fillStyle = "#fff";
            Hex.path(g, x, y, R - 2);
            g.fill();
            g.globalAlpha = 1;
          }
        }
        if (h > 0.01 && c.hot) {
          g.globalAlpha = Math.min(1, h * 1.4);
          g.fillStyle = c.hot;
          Hex.path(g, x, y, (R - (c.gap ?? 1.5)) * Math.max(size, 0.9));
          g.fill();
          g.globalAlpha = 1;
        }
      }
    g.restore();
  }
  function tick(t) {
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    const b = host.getBoundingClientRect(),
      mx = Cursor.x - b.left,
      my = Cursor.y - b.top;
    for (const [k, o] of heat) {
      o.h -= dt * 1.3;
      if (o.h <= 0) heat.delete(k);
    }
    if (mx > -R && mx < W + R && my > -R && my < H + below + R) {
      const r1 = Math.round((my - originY(H)) / (R * 1.5)),
        q1 = Math.round((mx - W / 2) / w);
      for (let r = r1 - 2; r <= r1 + 2; r++)
        for (let q = q1 - 2; q <= q1 + 2; q++) {
          const [x, y] = at(q, r),
            want = 1 - Math.hypot(x - mx, y - my) / (R * 2);
          if (want <= 0) continue;
          const k = r * 4096 + q,
            o = heat.get(k) || { h: 0 };
          o.h = Math.max(o.h, Math.min(want, o.h + dt * 7));
          heat.set(k, o);
        }
    }
    paint(t);
    raf = seen && !isCalm() && (shimmer || heat.size) ? requestAnimationFrame(tick) : 0; // sleeps when nothing is warm
  }
  const run = () => {
    if (!raf && seen && !isCalm()) {
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
  };
  const fit = () => {
    W = host.clientWidth;
    H = host.clientHeight;
    VH = sticky ? Math.min(innerHeight, H) : H + below;
    const d = Math.min(innerWidth > 1700 ? 1.5 : 2, devicePixelRatio || 1);
    cv.width = W * d;
    cv.height = VH * d;
    cv.style.height = `${VH}px`;
    g.setTransform(d, 0, 0, d, 0, 0);
    paint(performance.now());
  };
  new IntersectionObserver(([e]) => {
    seen = e.isIntersecting;
    run();
  }).observe(host);
  new ResizeObserver(fit).observe(host);
  host.addEventListener("pointermove", run, { passive: true });
  if (sticky)
    addEventListener(
      "scroll",
      () => {
        if (seen && !raf) paint(performance.now());
      },
      { passive: true },
    );
  document.addEventListener("calmchange", () => {
    heat.clear();
    paint(performance.now());
    run();
  });
}

// ---------- Page headers: a quiet comb with a slow shimmer, and a honeycomb edge into the page ----------
$$("main > .head").forEach((head) => {
  const small = innerWidth < 700;
  head.classList.add("live");
  LiveComb(head, {
    R: small ? 22 : 30,
    below: small ? 62 : 84,
    originY: (H) => H,
    shimmer: true,
    cell(x, y, q, r) {
      if (r < 0) return { line: "rgba(255,255,255,.055)", gap: 3, glow: 0.07, hot: "#383ebb" };
      return r === 0 || (r === 1 && Hex.hash(q, 1) > 0.3)
        ? { fill: "#232691", gap: -0.7, hot: r ? "#ffc629" : "#383ebb" }
        : null;
    },
  });
});

// ---------- Events: honeycomb down both edges of the page ----------
$$("[data-sidecomb]").forEach((el) =>
  LiveComb(el, {
    R: 34,
    sticky: true,
    cell(x, y, q, r, W) {
      if (W < 760) return null;
      const inner = Math.min(W * 0.5 - 20, y < 250 ? 590 : 490),
        edge = (Math.abs(x - W / 2) - inner) / Math.max(60, W / 2 - inner),
        n = Hex.hash(q, r);
      return edge > 0 && edge > 0.5 - n * 0.5
        ? {
            fill: n > 0.8 ? "#ffdf85" : n > 0.45 ? "#fff0c4" : "#fff7e0",
            size: Math.min(1, 0.45 + edge * 0.9),
            hot: "#ffc629",
          }
        : null;
    },
  }),
);

// ---------- Any hexagon marked data-cell lets a bee out now and then when you point at it ----------
{
  let was = 0;
  document.addEventListener("pointerover", (e) => {
    const c = e.target.closest?.("[data-cell]");
    if (!c || c.contains(e.relatedTarget) || e.pointerType !== "mouse" || performance.now() - was < 1400)
      return;
    was = performance.now();
    const r = c.getBoundingClientRect();
    Bees.burst(r.left + r.width / 2, r.top + r.height * 0.25, 1, { up: true, speed: [90, 170], max: 4 });
  });
}
