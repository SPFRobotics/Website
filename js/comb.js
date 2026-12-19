// Honeycomb backgrounds. LiveComb fills an element with cells that warm up softly near your cursor.
//   LiveComb(element, { R, cell(x, y, q, r, W, H) })   cell() returns how a cell looks, or null for none:
//     { fill, line, size (0 to 1), hot (color when warm) }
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

// Little drawings for the spare cells. Keep them separate from cells that
// stand for real scores, rankings or hours.
const HiveArt = (() => {
  const drawings = {
    cap: `<path fill="#fff" d="M13 29v15q19 15 38 0V29"/>
      <path fill="#7177ee" d="m3 25 29-14 29 14-29 14Z"/>
      <path d="m32 25 23 5v15"/><circle cx="55" cy="48" r="3.5" fill="#ffc629"/>`,
    plate: `<rect x="2" y="14" width="60" height="36" rx="4" fill="#232691"/>
      <path d="M8 20h1m46 0h1M8 44h1m46 0h1" stroke="#abb3ff"/>
      <text x="32" y="38" text-anchor="middle" fill="white" stroke="none"
        font-family="Unbounded, sans-serif" font-weight="700" font-size="14">${TEAM.number}</text>`,
    book: `<path fill="#7177ee" d="M4 17h56v36q-14-3-28 1-14-4-28-1Z"/>
      <path fill="#fff" d="M32 17q-8-7-23-6v35q15-1 23 7 8-8 23-7V11q-15-1-23 6Z"/>
      <path d="M32 17v35M16 23l8 2m-8 7 8 2"/>
      <path fill="#ffc629" d="M40 13v19l5-5 4 3V11Z"/>`,
    controller: `<path fill="#fff" d="M17 15c-9 0-12 18-13 28-1 10 6 12 12 5l7-8h18l7 8c6 7 13 5 12-5-1-10-4-28-13-28Z"/>
      <path d="M12 27h12m-6-6v12" stroke-width="5"/>
      <circle cx="44" cy="30" r="3" fill="#ffc629"/><circle cx="51" cy="24" r="3" fill="#7177ee"/>
      <path d="M29 22h6"/>`,
    hive: `<path d="M19 56 32 33l13 23" fill="#fff"/><path d="m9 41 46-14" stroke-width="5"/>
      <circle cx="32" cy="34" r="4" fill="#ffc629"/>
      <circle cx="10" cy="26" r="6" fill="#ffc629"/><circle cx="50" cy="13" r="6" fill="#7177ee"/>
      <path fill="#fff" d="m2 32 17-5-1 12-8 3Zm42-13 17-5-1 12-8 3Z"/>`,
    code: `<rect x="4" y="9" width="56" height="46" rx="5" fill="#fff"/>
      <path d="M5 20h54M12 15h.5m6 0h.5M23 30l-8 7 8 7m18-14 8 7-8 7"/>
      <path d="m35 28-6 18" stroke="#474dcc" stroke-width="4"/>`,
    pollen: `<circle cx="41" cy="25" r="18" fill="#7177ee"/>
      <path d="M40 14q8 0 11 7" stroke="#fff"/>
      <circle cx="23" cy="39" r="18" fill="#ffc629"/>
      <path d="M20 28h.5M12 39h.5M24 39h.5M32 32h.5M33 46h.5M20 50h.5" stroke-width="5"/>`,
    cup: `<path d="M17 13H5q1 20 17 19m25-19h12Q58 33 42 32M32 41v11"/>
      <path fill="white" d="M16 8h32q0 32-16 33Q16 40 16 8Zm5 44h22l3 6H18Z"/>
      <path stroke="none" fill="#232691" d="m32 13 3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1Z"/>`,
    mail: `<rect x="4" y="12" width="56" height="40" rx="5" fill="#fff"/>
      <path d="m6 16 26 21 26-21M7 49l16-18m34 18L41 31"/>`,
  };
  return (name) => name === "bee" ? BEE_SVG :
    `<svg class="hive-icon" viewBox="0 0 64 64" aria-hidden="true" fill="none"
      stroke="#12144f" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
      ${drawings[name] ?? drawings.plate}</svg>`;
})();

function eventCells(name) {
  const art = {
    "Kean University": "cap",
    "Robocon NJ": "plate",
    "Back to School Night": "book",
    "Homecoming fair": "controller",
    "Parent night": "hive",
    "Terrill Middle School": "code",
    "McGinn Science Fair": "pollen",
  };
  return `<i data-cell>${BEE_SVG}</i><i data-cell>${HiveArt(art[name])}</i>`;
}

const Cursor = { x: -9999, y: -9999, time: 0 };
addEventListener(
  "pointermove",
  (e) => {
    if (e.pointerType === "mouse") {
      Cursor.x = e.clientX;
      Cursor.y = e.clientY;
      Cursor.time = performance.now();
    }
  },
  { passive: true },
);
document.documentElement.addEventListener("pointerleave", () => {
  Cursor.x = Cursor.y = -9999;
});

function LiveComb(
  host,
  { R = 30, below = 0, cell, originY = () => 0, sticky = false, onFit } = {},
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
  function paint() {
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
    if (!seen || isCalm()) {
      raf = 0;
      return;
    }
    if (t - last < 32) {
      raf = requestAnimationFrame(tick);
      return;
    }
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    const b = host.getBoundingClientRect(),
      mx = Cursor.x - b.left,
      my = Cursor.y - b.top;
    for (const [k, o] of heat) {
      o.h -= dt * 1.3;
      if (o.h <= 0) heat.delete(k);
    }
    if (t - Cursor.time < 200 && mx > -R && mx < W + R && my > -R && my < H + below + R) {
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
    paint();
    raf = heat.size ? requestAnimationFrame(tick) : 0;
  }
  const run = () => {
    if (!raf && seen && !isCalm() && !window.RR_LIGHT) {
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
  };
  const fit = () => {
    W = host.clientWidth;
    H = host.clientHeight;
    onFit?.(W, w);
    VH = sticky ? Math.min(innerHeight, H) : H + below;
    const d = rrPixels(innerWidth > 1700 ? 1.5 : 2);
    cv.width = W * d;
    cv.height = VH * d;
    cv.style.height = `${VH}px`;
    g.setTransform(d, 0, 0, d, 0, 0);
    paint();
  };
  new IntersectionObserver(([e]) => {
    seen = e.isIntersecting;
    if (seen && sticky) paint();
    if (heat.size) run();
  }).observe(host);
  new ResizeObserver(fit).observe(host);
  // On Home the team photo and title are siblings above the canvas.
  (host.closest(".hero") ?? host).addEventListener("pointermove", run, { passive: true });
  if (sticky)
    addEventListener(
      "scroll",
      () => {
        if (seen && !raf) paint();
      },
      { passive: true },
    );
  document.addEventListener("calmchange", () => {
    heat.clear();
    paint();
  });
}

// One illustration tucked into the bottom row of each page header.
$$("main > .head").forEach((head) => {
  const radius = innerWidth < 700 ? 22 : 30;
  const page = location.pathname.split("/").pop().split(".")[0];
  const icon = {
    team: "bee", club: "controller", alumni: "cap", record: "cup",
    events: "hive", outreach: "pollen", resources: "book", contact: "mail",
  }[page] ?? "bee";
  const badge = document.createElement("div");
  badge.className = "hive-stamp";
  badge.innerHTML = HiveArt(icon);
  badge.style.width = radius * 1.15 + "px";
  head.append(badge);
  let slot;
  head.classList.add("live");
  LiveComb(head, {
    R: radius,
    below: radius * 2.8,
    originY: (H) => H,
    onFit(width, pitch) {
      slot = Math.round(Math.min(width * 0.34, 495) / pitch);
      badge.style.left = width / 2 + slot * pitch + "px";
    },
    cell(x, y, q, r) {
      if (r < 0) return {
        line: "rgba(255,255,255,.044)",
        fill: Hex.hash(q, r) > 0.92 ? "#2d309f" : null,
        gap: 3,
        hot: "#383ebb",
      };
      if (r === 0 && q === slot) return { fill: "#ffc629", gap: 2 };
      if (r === 1 && q === slot - 1) return { fill: "#373bb5", gap: 1 };
      if (r === 1 && q === slot) return null;
      return r === 0 || (r === 1 && Hex.hash(q, 1) > 0.3)
        ? { fill: "#232691", gap: -0.7, hot: r ? "#ffc629" : "#383ebb" }
        : null;
    },
  });
});

// ---------- Events: honeycomb down both edges of the page ----------
$$("[data-sidecomb]").forEach((el) => {
  if (window.RR_LIGHT && innerWidth < 760) return;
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
  });
});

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
