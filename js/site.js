// Small behaviours shared by every page. Each block looks for its own markup and
// does nothing if the page doesn't have it.

// ---------- Things rise into place the first time they come on screen ----------
{
  const io = new IntersectionObserver(
    (es) =>
      es.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("in");
          io.unobserve(e.target);
        }
      }),
    { rootMargin: "0px 0px 60px 0px" },
  );
  document.documentElement.classList.add("reveal");
  window.watchIn = (el) => io.observe(el);
  $$("[data-in]").forEach(watchIn);
}

// ---------- Numbers count up once ----------
// <b data-count>156</b> in the page, or countUp(el, 209) from a script.
function countUp(el, to, fmt = (n) => Math.round(n).toLocaleString("en-US")) {
  if (el.dataset.to === String(to)) return;
  const first = !el.dataset.to;
  el.dataset.to = to;
  el.textContent = fmt(to);
  if (!first || isCalm()) return;
  new IntersectionObserver(([e], io) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    let t0;
    const step = (t) => {
      t0 ??= t;
      const p = isCalm() ? 1 : Math.min(1, (t - t0) / 700);
      const value = fmt(+el.dataset.to * (1 - (1 - p) ** 3));
      if (el.textContent !== value) el.textContent = value;
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }).observe(el);
}
$$("[data-count]").forEach((el) => countUp(el, +el.textContent.replace(/\D/g, "")));

// ---------- YouTube: show the picture, load the player only when asked ----------
let stopVideo;
$$(".video[data-yt]").forEach((box) => {
  const id = box.dataset.yt,
    title = box.dataset.title;
  box.innerHTML = `<button aria-label="Play video: ${esc(title)}"><img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="" loading="lazy"><span class="play"></span><span class="cap">${esc(title)}</span></button>`;
  const poster = $("button", box);
  const direct = document.createElement("a");
  direct.href = "https://www.youtube.com/watch?v=" + id;
  direct.target = "_blank";
  direct.rel = "noopener";
  direct.className = "watch-direct";
  direct.textContent = "Watch on YouTube ↗";
  direct.setAttribute("aria-label", title + " on YouTube (opens in a new tab)");
  $("img", box).onerror = (e) => (e.target.hidden = true);
  poster.onclick = () => {
    // YouTube won't play inside a page opened straight from a file, so go to YouTube instead.
    if (location.protocol === "file:") return direct.click();
    stopVideo?.();
    stopVideo = () => {
      box.replaceChildren(poster);
      direct.remove();
    };
    box.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1" title="${esc(title)}" allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`;
    box.parentNode.append(direct);
    $("iframe", box).focus({ preventScroll: true });
  };
});

// ---------- Photos open large: any <a data-zoom href="big.webp"><img alt="…"></a> ----------
{
  const all = $$("a[data-zoom]");
  if (all.length) {
    document.body.insertAdjacentHTML(
      "beforeend",
      `<dialog class="zoom" aria-label="Photo"><img alt=""><p></p><div><button data-step="-1">Previous</button><button data-step="1">Next</button><button data-close>Close</button></div></dialog>`,
    );
    const box = $(".zoom");
    let at = 0;
    const show = (i) => {
      at = (i + all.length) % all.length;
      const a = all[at],
        im = $("img", a);
      $("img", box).src = a.href;
      $("img", box).alt = im.alt;
      $("p", box).textContent = a.dataset.zoom || im.alt;
    };
    all.forEach((a, i) =>
      a.addEventListener("click", (e) => {
        e.preventDefault();
        show(i);
        box.showModal();
      }),
    );
    box.addEventListener("click", (e) => {
      if (e.target === box || e.target.closest("[data-close]")) box.close();
      const s = e.target.closest("[data-step]");
      if (s) show(at + +s.dataset.step);
    });
    box.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") show(at + 1);
      if (e.key === "ArrowLeft") show(at - 1);
    });
  }
}

// ---------- Live facts: <span data-ftc="record"></span> fills from FTC Scout ----------
if (window.FTC_SNAPSHOT)
  FTC.use((v) => {
    const q = v.quick,
      r = v.record,
      meets = v.events.filter((e) => e.stats);
    const tips = v.matches.reduce((n, m) => n + m.tips, 0),
      firsts = meets.filter((e) => e.stats.rank === 1).length;
    const fact = {
      record: FTC.recordText(r),
      recordNote: r.w && !r.l && !r.t ? "Undefeated this season" : "Wins and losses this season",
      matches: v.matches.length,
      rank: q && `#${q.tot.rank.toLocaleString("en-US")}`,
      teams: q && q.count.toLocaleString("en-US"),
      top: q && `top ${Math.max(1, Math.round((q.tot.rank / q.count) * 100))}%`,
      tips,
      high: Math.max(0, ...v.matches.map((m) => m.us)),
      tipHigh: Math.max(0, ...v.matches.map((m) => m.tips)),
      firsts:
        firsts && firsts === meets.length && firsts > 1
          ? `Ranked 1st at ${firsts === 2 ? "both" : `all ${firsts}`} meets`
          : firsts
            ? `Ranked 1st at ${firsts} of ${meets.length} meets`
            : `${meets.length} meets played`,
      source: FTC.source(v),
    };
    $$("[data-ftc]").forEach((el) => {
      const f = fact[el.dataset.ftc];
      if (f === undefined || f === null) return;
      if (el.dataset.ftc === "source") el.innerHTML = f;
      else el.textContent = f;
    });
  });

// ---------- Countdown to the next event ----------
// Uses the next dated event in SCHEDULE or on our FTC Scout page. Until one is confirmed it
// counts to our league's next meet and says so.
if ($("[data-countdown]")) {
  let timer;
  FTC.use((v) => {
    const now = new Date(),
      at = (d, t) => new Date(`${d}T${t || "08:00"}:00`);
    const ours = [
      ...SCHEDULE.map((e) => ({ when: at(e.date, e.time), date: e.date, name: e.name, place: e.place })),
      ...v.events
        .filter((e) => !SCHEDULE.some((s) => s.code === e.eventCode))
        .map((e) => ({
          when: at(e.event.start),
          date: e.event.start,
          name: e.event.name,
          place: e.event.location.venue,
        })),
    ];
    const league = v.region
      .filter((e) => e.leagueCode === LEAGUE.code)
      .map((e) => ({
        when: at(e.start),
        date: e.start,
        name: `${LEAGUE.name} ${/Tournament/.test(e.type) ? "tournament" : "meet"}`,
        place: e.location.venue,
        league: true,
      }));
    const next = (list) => list.filter((e) => e.when > now).sort((a, b) => a.when - b.when)[0];
    const e = next(ours) || next(league);
    clearInterval(timer);
    $$("[data-countdown]").forEach((box) => {
      box.hidden = !e;
      if (!e) return;
      box.innerHTML = `<div><h2>${e.league ? "Next league date" : "Next up"}: ${esc(e.name)}</h2><p>${FTC.date(e.date, { weekday: "long", month: "long", day: "numeric" })} at ${esc(e.place.replace(/,\s*$/, ""))}${e.league ? ". Our own next meet shows here once it’s confirmed." : ""}</p></div>
        <div class="clock" role="timer" aria-label="Time left">${["days", "hours", "min", "sec"].map((u) => `<div><b></b><span>${u}</span></div>`).join("")}</div>`;
    });
    if (!e) return;
    const tick = () => {
      const s = Math.max(0, ((e.when - new Date()) / 1000) | 0),
        part = [(s / 86400) | 0, ((s / 3600) | 0) % 24, ((s / 60) | 0) % 60, s % 60];
      $$("[data-countdown] .clock").forEach((c) =>
        $$("b", c).forEach((b, i) => {
          const t = i ? String(part[i]).padStart(2, "0") : String(part[i]);
          if (b.textContent !== t) {
            b.textContent = t;
            b.classList.remove("flip");
            void b.offsetWidth;
            b.classList.add("flip");
          }
        }),
      );
    };
    tick();
    timer = setInterval(tick, 1000);
  });
}

// ---------- Bees that live on the page: <div data-bees="3"> ----------
$$("[data-bees]").forEach((el) => Bees.roam(el, innerWidth < 700 ? 1 : +el.dataset.bees));
