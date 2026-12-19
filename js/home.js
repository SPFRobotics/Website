// The home page. The team photo and the hive behind it stay still; cells only light up where you point.
(() => {
  const hero = $(".hero"),
    h1 = $(".hero h1");
  if (!hero) return;

  // ---------- The hive behind the team: one comb across the whole scene, filled with honey around the team ----------
  const team = $(".hero-team"),
    R = Math.max(20, Math.min(46, innerWidth / 31));
  let photoHeight;
  LiveComb($(".hero-hive"), {
    R,
    originY: (H) => H,
    onFit() {
      photoHeight = team.clientHeight;
    },
    cell(x, y, q, r, W, H) {
      const e = Math.hypot((x - W / 2) / Math.min(W * 0.46, 780), (H - y) / (photoHeight * 0.84)),
        n = Hex.hash(q, r);
      return e + n * 0.02 < 0.97
        ? { fill: Hex.honey[(n * 4) | 0], hot: "#ffe391", gap: 2 }
        : { line: "rgba(255,255,255,.045)", fill: n > .91 ? "#2d309f" : null, hot: "#383ebb", gap: 3 };
    },
  });

  // ---------- The title: plain white until you point at it, then the comb inside the letters shows ----------
  const cv = document.createElement("canvas"),
    g = cv.getContext("2d");
  cv.className = "honeytitle";
  cv.setAttribute("aria-hidden", "true");
  h1.innerHTML = h1.textContent
    .split(" ")
    .map((s) => `<span>${s}</span>`)
    .join(" ");
  h1.append(cv);
  const flight = document.createElement("div");
  flight.className = "hero-flight";
  flight.setAttribute("aria-hidden", "true");
  flight.innerHTML = `<svg viewBox="0 0 100 60" fill="none" stroke="#ffdc71" stroke-width="2.4"
    stroke-dasharray="4 7" stroke-linecap="round">
    <path d="M2 51C26 52 67 38 55 18S18 40 57 42Q78 43 96 24"/></svg>${BEE_SVG}`;
  h1.after(flight);
  let cells = [],
    mask,
    W,
    H,
    rad,
    d,
    raf = 0,
    last = 0;
  function build() {
    const box = h1.getBoundingClientRect(),
      css = getComputedStyle(h1),
      size = parseFloat(css.fontSize);
    if (!box.width) return;
    const right = Math.max(...$$("span", h1).map((el) => el.getBoundingClientRect().right));
    const space = box.left + hero.clientWidth - 2 * box.left - right;
    flight.hidden = space < 90;
    flight.style.width = Math.min(150, space - 14) + "px";
    flight.style.top = h1.offsetTop + box.height / 2 + "px";
    if (window.RR_LIGHT || typeof OffscreenCanvas === "undefined" || isCalm()) return;
    d = rrPixels(2);
    W = box.width;
    H = box.height;
    rad = Math.max(4, size * 0.075);
    cv.width = W * d;
    cv.height = H * d;
    mask = new OffscreenCanvas(W * d, H * d);
    const m = mask.getContext("2d");
    m.scale(d, d);
    m.font = `${css.fontWeight} ${size}px ${css.fontFamily}`;
    m.letterSpacing = css.letterSpacing;
    for (const s of $$("span", h1)) {
      const b = s.getBoundingClientRect(),
        q = m.measureText(s.textContent);
      m.fillText(
        s.textContent,
        b.left - box.left,
        b.top -
          box.top +
          (b.height - q.fontBoundingBoxAscent - q.fontBoundingBoxDescent) / 2 +
          q.fontBoundingBoxAscent,
      );
    }
    cells = [];
    const w = rad * Math.sqrt(3);
    for (let r = 0; r * rad * 1.5 < H + rad; r++)
      for (let q = 0; q * w < W + w; q++)
        cells.push({
          x: (q + (r & 1 ? 0.5 : 0)) * w,
          y: r * rad * 1.5,
          h: 0,
          c: Hex.honey[(Hex.hash(q, r) * 4) | 0],
        });
  }
  function tick(t) {
    const dt = Math.min(0.05, (t - last) / 1000),
      b = cv.getBoundingClientRect(),
      mx = Cursor.x - b.left,
      my = Cursor.y - b.top,
      reach = rad * 13;
    last = t;
    let busy = false;
    g.setTransform(d, 0, 0, d, 0, 0);
    g.globalCompositeOperation = "source-over";
    g.clearRect(0, 0, W, H);
    for (const c of cells) {
      const z = Math.hypot(c.x - mx, c.y - my);
      if (t - Cursor.time < 180 && z < reach)
        c.h = Math.max(c.h, Math.min((1 - z / reach) * 1.7, c.h + dt * 6));
      c.h = Math.max(0, c.h - dt * 0.9);
      if (!c.h) continue;
      busy = true;
      g.fillStyle = c.c;
      Hex.path(g, c.x, c.y, (rad - 0.5) * Math.min(1, c.h * 1.5));
      g.fill();
    }
    g.globalCompositeOperation = "destination-in";
    g.drawImage(mask, 0, 0, W, H);
    raf = busy ? requestAnimationFrame(tick) : 0;
  }
  h1.addEventListener("pointermove", (e) => {
    if (e.pointerType === "mouse" && !raf && mask && !isCalm()) {
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
  });
  document.addEventListener("calmchange", () => {
    cancelAnimationFrame(raf);
    raf = 0;
    g.clearRect(0, 0, cv.width, cv.height);
    build();
  });
  document.fonts.load("700 100px Unbounded").finally(build);
  new ResizeObserver(build).observe(h1.parentElement);

  // ---------- The robot picture: drawing to real thing, once ----------
  const pic = $(".blueprint");
  if (pic)
    new IntersectionObserver(
      ([e], io) => {
        if (e.isIntersecting) {
          pic.classList.add("built");
          io.disconnect();
        }
      },
      { threshold: 0.5 },
    ).observe(pic);

  // Fifteen portraits, three illustrations and the team's logo.
  const box = $("#faces"),
    people = [...ROSTER],
    spare = { "0,0": "bee", "2,4": "plate", "4,0": "controller" },
    said = $("#faces-name");
  // Pointing shows names; on a touch screen a tap opens the team page instead.
  if (matchMedia("(hover: none)").matches)
    said.textContent = "Tap a photo to meet the competition team.";
  const idle = said.textContent;
  let html = "";
  [3, 4, 5, 4, 3].forEach((n, r) => {
    html += "<div>";
    for (let q = 0; q < n; q++) {
      const p = r === 2 && q === 2 ? null : spare[`${r},${q}`] ? undefined : people.shift();
      html +=
        p === null
          ? `<span class="logo">${markSVG()}</span>`
          : p
            ? `<span data-who="${esc(p.name)}, ${esc(p.role)}"><img src="images/team/${p.photo}.webp" width="600" height="693" alt="" loading="lazy"></span>`
            : `<span class="spare">${HiveArt(spare[`${r},${q}`] ?? "bee")}</span>`;
    }
    html += "</div>";
  });
  box.innerHTML = html;
  box.addEventListener("pointerover", (e) => {
    if (e.pointerType === "touch") return;
    const c = e.target.closest("[data-who]");
    said.textContent = c ? c.dataset.who : idle;
  });
  box.addEventListener("pointerleave", () => {
    said.textContent = idle;
  });
})();
