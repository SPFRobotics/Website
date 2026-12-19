// The record page: totals, a replay of every match, world rank, scoring, trophies and past seasons.
const num = (n) => Math.round(n).toLocaleString("en-US");
const name2 = (list) => list.map((p) => esc(p.name)).join(" and ");

// ---------- Totals ----------
FTC.use((v) => {
  const ms = v.matches,
    wins = ms.filter((m) => m.us > m.them),
    all = Object.values(v.seasons)
      .flatMap((s) => s.events)
      .filter((e) => e.stats && e.event.type !== "Scrimmage");
  const gap = wins.map((m) => m.us - m.them),
    sum = (a) => a.reduce((x, y) => x + y, 0);
  const items = [
    [sum(ms.map((m) => m.us)), "points by our alliances"],
    [sum(ms.map((m) => m.tips)), "hive tips"],
    [gap.length ? sum(gap) / gap.length : 0, "points, our average winning margin"],
    [Math.max(0, ...gap), "points, our biggest win"],
    [sum(all.map((e) => e.stats.wins)), "wins since 2021"],
    [v.awards.length, "awards since 2021"],
  ];
  const box = $("#tally");
  if (!box.children.length)
    box.innerHTML = items.map(([, t]) => `<li data-cell><b></b><span>${t}</span></li>`).join("");
  $$("b", box).forEach((b, i) => countUp(b, Math.round(items[i][0])));
});

// ---------- Relive every match ----------
{
  const box = $("#theatre");
  let list = [],
    at = 0,
    raf = 0,
    wait = 0,
    playing = false,
    resume = null,
    seen = false,
    started = false,
    v0;
  const hive = (who) =>
    `<svg class="seesaw ${who}" viewBox="0 0 220 130" aria-hidden="true"><path d="M74 126 110 58l36 68" fill="none" stroke="#8d94c8" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><g class="beam"><path d="M30 58h160" stroke="#fff" stroke-width="7" stroke-linecap="round"/>${[30, 190].map((x) => `<path d="M${x - 26} 26v18l14 16h24l14-16V26" fill="rgba(255,198,41,.2)" stroke="#8f9bff" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>`).join("")}</g><circle cx="110" cy="58" r="9" fill="#ffc629"/></svg>`;
  const side = (who) =>
    `<div class="team ${who}"><h3></h3><p></p><div class="score"><b>0</b>${hive(who)}<span class="tips"></span></div><div class="race" aria-hidden="true"></div></div>`;
  box.innerHTML = `<div class="bill"><p class="which"></p><p class="verdict" aria-live="polite"></p></div><div class="faceoff">${side("us")}${side("them")}</div>
    <div class="reel"><button type="button" class="step" data-go="-1" aria-label="Previous match"><svg viewBox="0 0 12 20"><path d="M10 2 2 10l8 8"/></svg></button><button type="button" class="play"></button><button type="button" class="step" data-go="1" aria-label="Next match"><svg viewBox="0 0 12 20"><path d="m2 2 8 8-8 8"/></svg></button></div><div class="frames" role="group" aria-label="Pick a match"></div>`;
  const [us, them] = $$(".team", box),
    verdict = $(".verdict", box),
    btn = $(".play", box),
    frames = $(".frames", box);
  const label = () => {
    btn.textContent = playing ? "Pause" : resume && !raf ? "Resume" : "Play them all";
  };
  const tip = (el, n) => {
    $(".beam", el).style.transform = `rotate(${n % 2 ? 13 : -13}deg)`;
  };
  function show(i, animate = true) {
    cancelAnimationFrame(raf);
    clearTimeout(wait);
    resume = null;
    label();
    at = (i + list.length) % list.length;
    const m = list[at],
      most = Math.ceil(Math.max(150, ...list.map((x) => Math.max(x.us, x.them))) / 10);
    $(".which", box).innerHTML =
      `<b>Match ${at + 1} of ${list.length}</b>${FTC.date(m.event?.start || v0.savedAt, { month: "long", day: "numeric" })}, ${esc((m.event?.location.venue || "").replace(/[,\s]+$/, ""))}`;
    $("h3", us).textContent = TEAM.name;
    $("p", us).textContent = m.partners.length
      ? `with ${m.partners.map((p) => p.name).join(" and ")}`
      : "";
    $("h3", them).textContent = m.rivals[0]?.name || "Other alliance";
    $("p", them).textContent = m.rivals[1] ? `with ${m.rivals[1].name}` : "";
    for (const el of [us, them]) $(".race", el).innerHTML = "<i></i>".repeat(most);
    $$("button", frames).forEach((b, n) => b.setAttribute("aria-pressed", n === at));
    box.dataset.them = m.color === "red" ? "blue" : "red";
    verdict.textContent = "";
    box.classList.remove("over");
    const paint = (p) =>
      [
        [us, m.us, m.tips],
        [them, m.them, m.themTips],
      ].forEach(([el, pts, tips]) => {
        const n = Math.round(pts * p),
          k = Math.min(tips, Math.floor(tips * p * 1.04 + 0.001));
        if (el.points !== n) {
          el.points = n;
          $("b", el).textContent = n;
          [...$(".race", el).children].forEach((c, j) => {
            const f = Math.max(0, Math.min(1, n / 10 - j));
            if (c.fraction === f) return;
            c.fraction = f;
            c.style.setProperty("--f", f);
          });
        }
        if (el.k !== k) {
          $(".tips", el).textContent = `${k} ${k === 1 ? "tip" : "tips"}`;
          tip(el, k);
          if (k > (el.k || 0) && p < 1 && p > 0) {
            const r = $(".seesaw", el).getBoundingClientRect();
            if (r.top > 0 && r.bottom < innerHeight)
              Bees.puff(r.left + r.width * (k % 2 ? 0.14 : 0.86), r.top + r.height * 0.3, 9);
          }
          el.k = k;
        }
      });
    const end = () => {
      raf = 0;
      resume = null;
      label();
      paint(1);
      box.classList.add("over");
      verdict.textContent =
        m.result === "W"
          ? `Won by ${m.us - m.them}`
          : m.result === "L"
            ? `Lost by ${m.them - m.us}`
            : "Tied";
      if (playing)
        wait = setTimeout(() => {
          if (!seen) return pause();
          show(at + 1);
        }, 2100);
    };
    us.k = them.k = undefined;
    us.points = them.points = undefined;
    if (!animate || isCalm()) return end();
    let elapsed = 0;
    resume = () => {
      const t0 = performance.now() - elapsed;
      const run = (t) => {
        elapsed = Math.max(0, t - t0);
        const p = isCalm() ? 1 : Math.min(1, elapsed / 2300),
          e = p < 0.5 ? 2 * p * p : 1 - (2 - 2 * p) ** 2 / 2;
        paint(e);
        if (p < 1) raf = requestAnimationFrame(run);
        else end();
      };
      raf = requestAnimationFrame(run);
    };
    paint(0);
    resume();
  }
  const pause = () => {
    cancelAnimationFrame(raf);
    raf = 0;
    playing = false;
    clearTimeout(wait);
    label();
  };
  btn.onclick = () => {
    if (playing) return pause();
    playing = true;
    label();
    if (resume) {
      // A tap during the automatic preview turns on the playlist. Keep
      // its current frame loop, restarting only when previously paused.
      if (!raf) resume();
      return;
    }
    show(started && box.classList.contains("over") ? at + 1 : at);
    started = true;
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && playing) pause();
  });
  document.addEventListener("calmchange", () => {
    if (!isCalm() || !list.length) return;
    pause();
    show(at, false);
  });
  box.addEventListener("click", (e) => {
    const go = e.target.closest("[data-go]"),
      pick = e.target.closest("[data-m]");
    if (!go && !pick) return;
    pause();
    started = true;
    show(go ? at + +go.dataset.go : +pick.dataset.m);
  });
  new IntersectionObserver(
    ([e]) => {
      seen = e.isIntersecting;
      if (!seen && playing) pause();
      if (e.intersectionRatio >= 0.35 && !started && list.length && !isCalm()) {
        started = true;
        show(0);
      }
    },
    { threshold: [0, 0.35] },
  ).observe(box);
  FTC.use((v) => {
    const same = list.length === v.matches.length;
    v0 = v;
    list = v.matches;
    box.closest("section").hidden = !list.length;
    if (same || !list.length) return;
    frames.innerHTML = list
      .map(
        (m, i) =>
          `<button type="button" data-m="${i}" data-cell class="${m.result}" aria-label="Match ${i + 1}: ${{ W: "won", L: "lost", T: "tied" }[m.result]} ${m.us} to ${m.them}">${m.us}</button>`,
      )
      .join("");
    label();
    show(Math.min(at, list.length - 1), false);
  });
}
FTC.use((v) => {
  $("#matches").innerHTML =
    `<thead><tr><th>Result</th><th>Match</th><th class="n">Score</th><th class="n">Tips</th><th>Partner</th><th class="hide-s">Opponents</th></tr></thead><tbody>${[
      ...v.matches,
    ]
      .reverse()
      .map(
        (m) =>
          `<tr><td><span class="res ${m.result}" title="${{ W: "Win", L: "Loss", T: "Tie" }[m.result]}">${m.result}</span></td><td><span style="white-space:nowrap">${FTC.date(m.event?.start || v.savedAt)},</span> ${m.level === "Quals" ? "Q" : "Playoff "}${m.num}</td><td class="n"><b>${m.us}</b>–${m.them}</td><td class="n">${m.tips}</td><td>${name2(m.partners)}</td><td class="hide-s">${name2(m.rivals)}</td></tr>`,
      )
      .join("")}</tbody>`;
});

// ---------- World rank: the line, and 100 cells that stand for every team ----------
{
  let pick = null;
  FTC.use((v) => {
    const pts = Object.keys(v.seasons)
      .filter((y) => v.seasons[y].quickStats)
      .map((y) => {
        const s = v.seasons[y].quickStats;
        return { y, rank: s.tot.rank, count: s.count, pct: (s.tot.rank / s.count) * 100 };
      });
    if (pts.length < 2) return;
    const small = innerWidth < 640,
      W = small ? 420 : 760,
      H = small ? 350 : 440,
      L = 64,
      Rr = small ? 24 : 40,
      T = 40,
      B = 44,
      max = 75,
      X = (i) => L + 14 + (i * (W - L - 14 - Rr)) / (pts.length - 1),
      Y = (p) => T + (p / max) * (H - T - B),
      up = (p) => Math.max(1, Math.round(p));
    const worst = pts.reduce((a, b) => (b.pct > a.pct ? b : a)),
      last = pts.at(-1),
      box = $("#trend"),
      world = $("#world"),
      say = $("#world-say");
    if (up(last.pct) < up(worst.pct))
      $("#climb").textContent = `From the top ${up(worst.pct)}% to the top ${up(last.pct)}%`;
    // every season is labelled; labels sit on the side the line doesn't run through
    const spot = (i) => {
      const a = pts[i - 1]?.pct,
        b = pts[i].pct,
        c = pts[i + 1]?.pct;
      return (a ?? 0) < b && (c ?? 0) < b && i
        ? [0, 32, "middle"]
        : c === undefined
          ? [4, -18, "middle"]
          : c > b
            ? [12, -12, "start"]
            : [-12, -12, "end"];
    };
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="group" aria-label="World rank by season, as a share of all teams">
      ${[1, 25, 50, 75].map((p) => `<line x1="${L}" x2="${W - 6}" y1="${Y(p)}" y2="${Y(p)}" stroke="#d5daf1"/><text x="${L - 12}" y="${Y(p) + 5}" text-anchor="end">Top ${p}%</text>`).join("")}
      <path class="ln" pathLength="1" d="M${pts.map((p, i) => `${X(i)} ${Y(p.pct)}`).join("L")}"/>
      ${pts
        .map((p, i) => {
          const [dx, dy, a] = spot(i),
            h = [...Array(6)]
              .map((_, n) => {
                const t = (Math.PI / 3) * n + Math.PI / 6;
                return `${(X(i) + 12 * Math.cos(t)).toFixed(1)},${(Y(p.pct) + 12 * Math.sin(t)).toFixed(1)}`;
              })
              .join(" ");
          return `<g tabindex="0" role="button" aria-label="${FTC.seasonName(p.y)}: ranked ${p.rank} of ${p.count}, top ${up(p.pct)}%" data-i="${i}"><rect x="${X(i) - 44}" y="0" width="88" height="${H}" fill="transparent"/><polygon class="dot" points="${h}"/><text class="val" x="${X(i) + dx}" y="${Y(p.pct) + dy}" text-anchor="${a}">${up(p.pct)}%</text><text x="${X(i)}" y="${H - 10}" text-anchor="middle">${small ? `’${p.y.slice(2)}–${String(+p.y + 1).slice(2)}` : FTC.seasonName(p.y)}</text></g>`;
        })
        .join("")}</svg>`;
    if (!world.children.length)
      world.innerHTML = Array.from(
        { length: 10 },
        (_, r) =>
          `<div>${Array.from({ length: 10 }, (_, q) => `<i data-cell style="--d:${r * 10 + q}"></i>`).join("")}</div>`,
      ).join("");
    const show = (i) => {
      pick = i;
      const p = pts[i],
        me = up(p.pct);
      $$("g", box).forEach((g, n) => g.classList.toggle("on", n === i));
      $$("i", world).forEach((c, n) => {
        c.className = n + 1 === me ? "me" : n + 1 > me ? "past" : "";
        c.innerHTML = n + 1 === me ? BEE_SVG : "";
      });
      say.innerHTML = `<b>${FTC.seasonName(p.y)}, ${GAMES[p.y]}</b>Ranked #${num(p.rank)} of ${num(p.count)} teams. Each cell is 1% of the world, and the ${num(p.count - p.rank)} teams we were ahead of are in honey.`;
    };
    $$("g", box).forEach((g, i) => {
      g.onpointerenter = g.onfocus = g.onclick = () => show(i);
    });
    show(pick !== null && pick < pts.length ? pick : pts.length - 1);
  });
}

// ---------- How we score ----------
FTC.use((v) => {
  const q = v.quick;
  $("#stats").innerHTML = q
    ? [
        ["Total OPR", q.tot],
        ["Autonomous", q.auto],
        ["Driver-controlled", q.dc],
        ["Endgame", q.eg],
      ]
        .filter(([, s]) => s)
        .map(([n, s]) => {
          const ahead = (1 - s.rank / q.count) * 100;
          return `<div><b>${s.value.toFixed(1)}</b><span>${n}</span><i class="meter"><i style="--p:${ahead.toFixed(1)}%"></i></i><small>#${num(s.rank)} in the world, ahead of ${Math.min(99, Math.floor(ahead))}% of teams</small></div>`;
        })
        .join("")
    : "<p>No stats yet this season.</p>";
});

// ---------- Trophy case ----------
// Wins from FIRST's own results. Trophies follow the real FTC design: black base with a plate, two
// clear columns, a black deck and FIRST's triangle, circle and square. Runner-up awards are medals.
let cups = 0;
function trophySVG(a) {
  const id = `cup${++cups}`,
    w = FTC.award(a),
    name = a.type === "Winner" ? "WINNING ALLIANCE" : a.type.toUpperCase(),
    y = 74;
  return `<svg viewBox="0 0 130 216" aria-hidden="true"><defs><linearGradient id="${id}s" x2="1" y2=".5"><stop stop-color="#f6f8ff"/><stop offset=".45" stop-color="#b4bbd2"/><stop offset=".6" stop-color="#eef1fb"/><stop offset="1" stop-color="#8f97b4"/></linearGradient>
    <linearGradient id="${id}g" x2="1"><stop stop-color="#cfdcff" stop-opacity=".95"/><stop offset=".22" stop-color="#fff" stop-opacity=".95"/><stop offset=".5" stop-color="#b3c6f7" stop-opacity=".75"/><stop offset=".8" stop-color="#eef3ff" stop-opacity=".95"/><stop offset="1" stop-color="#8fa8e8" stop-opacity=".9"/></linearGradient>
    <linearGradient id="${id}k" x2="1"><stop stop-color="#34384f"/><stop offset=".3" stop-color="#5a5f7d"/><stop offset=".5" stop-color="#242738"/><stop offset="1" stop-color="#151725"/></linearGradient></defs>
    <g fill="none" stroke="url(#${id}s)" stroke-width="5.5" stroke-linejoin="round"><path d="M31 ${y - 14} 45 ${y - 40}l14 26Z"/><circle cx="71" cy="${y - 27}" r="12.5"/><path d="M84 ${y - 39}h23v25H84z"/></g>
    <rect x="18" y="${y - 12}" width="94" height="12" rx="2" fill="url(#${id}k)"/><rect x="31" y="${y}" width="20" height="108" fill="url(#${id}g)" stroke="#8ba0de"/><rect x="79" y="${y}" width="20" height="108" fill="url(#${id}g)" stroke="#8ba0de"/><path d="M36 ${y + 6}v96M84 ${y + 6}v96" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
    <rect x="14" y="181" width="102" height="9" rx="2" fill="#4b5070"/><rect x="6" y="189" width="118" height="25" rx="3" fill="url(#${id}k)"/><rect x="20" y="193" width="90" height="17" rx="1.5" fill="url(#${id}s)"/><text x="65" y="201" text-anchor="middle" class="plate">${name}</text><text x="65" y="208" text-anchor="middle" class="plate sm">${w.place} ${FTC.seasonName(a.season)}</text></svg>`;
}
{
  const WHY = {
    Inspire:
      "The highest honor at any FTC event. It goes to the team that does it all: a strong robot, a strong portfolio and a real impact on its community.",
    Think:
      "For the team whose engineering portfolio best shows the journey of designing and building the robot.",
    Design: "For a robot that looks good and works well, where the two were planned together.",
    Innovate: "For a creative, original solution to a problem on the robot.",
    Promote: "For telling the story of FIRST in a way that makes people want to join in.",
    Winner:
      "For winning the final match of the playoffs, where alliances of teams knock each other out until one is left.",
  };
  const box = $("#cabinet"),
    say = $("#plaque");
  let pick = 0;
  FTC.use((v) => {
    const where = (a) => v.seasons[a.season]?.events.find((e) => e.eventCode === a.eventCode)?.event,
      list = [...v.awards].sort(
        (a, b) =>
          b.season - a.season ||
          (a.type === "Winner") - (b.type === "Winner") ||
          a.placement - b.placement,
      ),
      won = list.filter((a) => FTC.award(a).won),
      near = list.filter((a) => !FTC.award(a).won),
      all = [...won, ...near];
    const tag = (a, i, body, cls) => {
      const w = FTC.award(a);
      return `<li><button type="button" class="${cls}" data-a="${i}">${body}<b>${esc(w.name)}</b><span>${w.place}, ${FTC.seasonName(a.season)}</span></button></li>`;
    };
    $(".won", box).innerHTML = won
      .map((a, i) => tag(a, i, `<div class="cup">${trophySVG(a)}</div>`, "prize"))
      .join("");
    $(".near", box).innerHTML = near
      .map((a, i) =>
        tag(
          a,
          won.length + i,
          `<div class="medal"><em>${FTC.ordinal(a.placement)}</em></div>`,
          "prize small",
        ),
      )
      .join("");
    $(".near-title", box).hidden = !near.length;
    const show = (i, party) => {
      pick = i;
      const a = all[i],
        w = FTC.award(a),
        e = where(a),
        b = $(`[data-a="${i}"]`, box);
      $$("[data-a]", box).forEach((x) => x.setAttribute("aria-pressed", x === b));
      say.innerHTML = `<h3>${esc(w.name)}</h3><p><b>${w.place}. ${w.at}${e ? `, ${FTC.date(e.start, { month: "long", day: "numeric", year: "numeric" })}` : ""}</b></p><p>${WHY[a.type] || ""}</p>`;
      if (party) {
        const p = say.getBoundingClientRect();
        if (p.bottom > innerHeight || p.top < 90)
          say.scrollIntoView({ block: "nearest", behavior: isCalm() ? "instant" : "smooth" });
      }
    };
    box.onclick = (e) => {
      const b = e.target.closest("[data-a]");
      if (b) show(+b.dataset.a, true);
    };
    box.onfocusin = (e) => {
      const b = e.target.closest("[data-a]");
      if (b && +b.dataset.a !== pick) show(+b.dataset.a);
    };
    show(Math.min(pick, all.length - 1));
  });
  box.addEventListener(
    "pointermove",
    (e) => {
      const r = box.getBoundingClientRect();
      box.style.setProperty("--lx", `${e.clientX - r.left}px`);
      box.style.setProperty("--ly", `${e.clientY - r.top}px`);
    },
    { passive: true },
  );
}

// ---------- Season by season ----------
FTC.use((v) => {
  const open = $$("#seasons details[open]").map((d) => d.dataset.y),
    tidyName = (s) => esc((s || "").replace(/[,\s]+$/, ""));
  $("#seasons").innerHTML = Object.keys(v.seasons)
    .sort((a, b) => b - a)
    .map((y) => {
      const s = v.seasons[y],
        played = s.events.filter((e) => e.stats),
        real = played.filter((e) => e.event.type !== "Scrimmage"),
        sum = (k) => real.reduce((n, e) => n + e.stats[k], 0),
        won = v.awards.filter((a) => +a.season === +y).length;
      const rec = played.length
          ? FTC.recordText({ w: sum("wins"), l: sum("losses"), t: sum("ties") })
          : "Remote season",
        rows = played.length ? played : s.events;
      const name = (e) =>
        ({
          LeagueMeet: "League meet",
          LeagueTournament: "League tournament",
          Championship: "State championship",
          Scrimmage: "Scrimmage (not in the record)",
        })[e.type] || "Event";
      return `<details data-y="${y}"${open.includes(y) ? " open" : ""}><summary><b>${FTC.seasonName(y)}</b><span>${GAMES[y] || ""}${won ? `<em>${won} ${won === 1 ? "award" : "awards"}</em>` : ""}</span><span>${rec}</span></summary><div class="table"><table><thead><tr><th>Event</th><th>Date</th>${played.length ? '<th class="n">Rank</th><th class="n">Record</th><th class="n">High score</th>' : ""}</tr></thead><tbody>${rows.map((e) => `<tr><td>${name(e.event)}${/remote/i.test(e.event.location.venue) ? "" : `, ${tidyName(e.event.location.venue)}`}</td><td>${FTC.date(e.event.start, { month: "short", day: "numeric", year: "numeric" })}</td>${e.stats ? `<td class="n">${e.stats.rank}</td><td class="n">${FTC.recordText({ w: e.stats.wins, l: e.stats.losses, t: e.stats.ties })}</td><td class="n">${e.stats.max?.totalPointsNp ?? ""}</td>` : ""}</tr>`).join("")}</tbody></table></div></details>`;
    })
    .join("");
});
