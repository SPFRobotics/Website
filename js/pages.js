// Page-specific pieces. Each block runs only on the page that has its markup.
const tidy = (s) => esc((s || "").replace(/[,\s]+$/, ""));

// ---------- Home: one honeycomb cell per match, filled to our score ----------
if ($("#comb"))
  FTC.use((v) => {
    const comb = $("#comb"),
      note = $("#comb-note"),
      top = Math.max(150, ...v.matches.map((m) => m.us));
    const cell = (m, i) =>
      `<button type="button" data-i="${i}" class="${m.result === "L" ? "loss" : ""}" style="--i:${i}" aria-label="${m.result === "W" ? "Won" : m.result === "L" ? "Lost" : "Tied"} ${m.us} to ${m.them}"><i style="--fill:${Math.round((m.us / top) * 100)}%"></i><span>${m.us}</span></button>`;
    // Centred rows that alternate long and short (4, 3, 4…) interlock into a
    // complete comb. Pick the widest row that uses every match exactly, so
    // the last row is never left ragged.
    const n = v.matches.length,
      rowsFor = (w) => {
        const sizes = [];
        for (let left = n, k = 0; left > 0; k++)
          left -= sizes[sizes.push(Math.min(left, k % 2 ? w - 1 : w)) - 1];
        return sizes;
      };
    const exact = (w) => rowsFor(w).every((s, k) => s === (k % 2 ? w - 1 : w));
    const width = n < 4 ? n : ([5, 4, 6].find(exact) ?? 5);
    let html = "",
      i = 0;
    for (const size of rowsFor(width)) {
      html += '<div class="row">';
      for (let k = 0; k < size; k++, i++) html += cell(v.matches[i], i);
      html += "</div>";
    }
    comb.innerHTML = html;
    comb.style.setProperty("--cols", width);
    const idle =
      "Each cell is one match, filled with honey to our alliance’s score. Pick one for the story.";
    const tell = (m) => {
      const pal = m.partners.map((p) => esc(p.name)).join(" and "),
        foe = m.rivals.map((p) => esc(p.name)).join(" and ");
      note.innerHTML = `<b>${m.result === "W" ? "Won" : m.result === "L" ? "Lost" : "Tied"} ${m.us}–${m.them}</b> at ${tidy(m.event?.location.venue)}, with ${pal || "our partner"} against ${foe || "the other alliance"}. Our alliance tipped the hive ${m.tips === 1 ? "once" : `${m.tips} times`}.`;
    };
    const buttons = $$("button", comb);
    let pinned = null;
    const preview = (b) => {
      if (b) tell(v.matches[b.dataset.i]);
      else note.textContent = idle;
    };
    preview(null);
    buttons.forEach((b) => {
      b.setAttribute("aria-pressed", "false");
      b.onpointerenter = (e) => {
        if (e.pointerType === "mouse") preview(b);
      };
      b.onfocus = () => preview(b);
      b.onclick = () => {
        pinned = pinned === b ? null : b;
        buttons.forEach((button) => button.setAttribute("aria-pressed", button === pinned));
        preview(pinned);
      };
    });
    comb.onpointerleave = comb.onfocusout = () => preview(pinned);
  });

// ---------- Team filters ----------
if ($("#members")) {
  const groups = ["Everyone", "Mechanical", "Programming", "Business"],
    people = $$(".person");
  $("#chips").innerHTML = groups.map((g, i) => `<button aria-pressed="${!i}">${g}</button>`).join("");
  $("#chips").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b || b.getAttribute("aria-pressed") === "true") return;
    $$("#chips button").forEach((x) => x.setAttribute("aria-pressed", x === b));
    const was = new Map(people.map((p) => [p, p.hidden ? null : p.getBoundingClientRect()]));
    people.forEach((p) => {
      p.hidden = b.textContent !== "Everyone" && !p.dataset.depts.split(" ").includes(b.textContent);
    });
    $$(".roster").forEach((r) => {
      r.hidden = $$(".person", r).every((p) => p.hidden);
    });
    if (isCalm()) return;
    people
      .filter((p) => !p.hidden)
      .forEach((p, i) => {
        // glide to the new spot
        p.getAnimations().forEach((animation) => animation.cancel());
        const a = was.get(p),
          z = p.getBoundingClientRect(),
          ease = { duration: 260, easing: "cubic-bezier(.2,.8,.2,1)" };
        a && Math.abs(a.top - z.top) < 180 && a.width === z.width
          ? p.animate(
              [
                { transform: `translate(${a.left - z.left}px, ${a.top - z.top}px)` },
                { transform: "none" },
              ],
              ease,
            )
          : p.animate(
              [
                { opacity: 0, transform: "translateY(8px)" },
                { opacity: 1, transform: "none" },
              ],
              { ...ease, delay: Math.min(i, 6) * 18, fill: "backwards" },
            );
      });
  };
  if (COACHES.length) {
    $("#coaches").hidden = false;
    $("#coaches ul").innerHTML = COACHES.map(
      (c) => `<li><h3>${esc(c.name)}</h3><p>${esc(c.role)}</p></li>`,
    ).join("");
  }
}

// ---------- Alumni: cards to flip through, from ALUMNI in js/content.js ----------
if ($("#games"))
  $("#games").innerHTML = Object.entries(GAMES)
    .map(([y, n]) => `<li><b>${n}</b><span>${y}–${String(+y + 1).slice(2)}</span></li>`)
    .join("");
if ($("#alumni") && ALUMNI.length) {
  const rail = $("#alumni"),
    many = (n) => `${n} ${+n === 1 ? "year" : "years"} on the team`;
  $(".rail-head").hidden = rail.hidden = false;
  rail.innerHTML = ALUMNI
    .map((a) => {
      const rows = [
        ["Major", a.major],
        ["University", a.university],
        ["Favorite FTC game", a.game],
        ["Funniest moment", a.funniest],
      ].filter((r) => r[1]);
      return `<li class="alum"><div class="alum-pic">${a.photo ? `<img src="${esc(a.photo)}" alt="${esc(a.name)}" loading="lazy">` : markSVG()}</div>
      <h3>${esc(a.name)}</h3><p class="alum-years">${[a.years && many(a.years), a.classOf && `Class of ${esc(a.classOf)}`].filter(Boolean).join(", ")}</p>
      <dl>${rows.map(([k, t]) => `<div><dt>${k}</dt><dd>${esc(t)}</dd></div>`).join("")}</dl></li>`;
    })
    .join("");
  const [prev, next] = $$(".rail-nav button"),
    room = () => rail.scrollWidth - rail.clientWidth;
  const go = (d) =>
    rail.scrollBy({
      left: d * (rail.firstElementChild.offsetWidth + 22),
      behavior: isCalm() ? "instant" : "smooth",
    });
  const sync = () => {
    prev.disabled = rail.scrollLeft < 8;
    next.disabled = rail.scrollLeft > room() - 8;
    $(".rail-nav").hidden = $("#alumni-note").hidden = room() < 8;
  };
  prev.onclick = () => go(-1);
  next.onclick = () => go(1);
  rail.addEventListener("scroll", sync, { passive: true });
  new ResizeObserver(sync).observe(rail);
}

// ---------- Outreach: one honeycomb cell for every hour ----------
$$("[data-dates]").forEach((el) => {
  const { from, to } = OUTREACH,
    say = (d, year) =>
      new Date(`${d.length < 8 ? `${d}-15` : d}T12:00`).toLocaleDateString("en-US", {
        month: "long",
        ...(d.length < 8 ? {} : { day: "numeric" }),
        ...(year ? { year: "numeric" } : {}),
      });
  el.textContent = `Year to date: ${say(from, from.slice(0, 4) !== to.slice(0, 4))} to ${say(to, true)}`;
});
$$("[data-outreach]").forEach((el) => {
  const n = {
    hours: OUTREACH.events.reduce((t, e) => t + e.hours, 0),
    events: OUTREACH.events.length,
    people: OUTREACH.people,
  }[el.dataset.outreach];
  countUp(el, n);
});
if ($("#hours")) {
  const box = $("#hours"),
    list = $("#hour-list"),
    ev = OUTREACH.events,
    total = Math.ceil(ev.reduce((t, e) => t + e.hours, 0));
  const owner = [];
  {
    let i = 0,
      end = ev[0].hours;
    for (let h = 0; h < total; h++) {
      while (h + 0.5 >= end && i < ev.length - 1) end += ev[++i].hours;
      owner.push(i);
    }
  }
  const readout = document.createElement("p");
  readout.className = "hour-readout";
  readout.setAttribute("role", "status");
  box.after(readout);
  let wide, selected = null;
  const markers = ev.map((_, i) => Math.floor((owner.indexOf(i) + owner.lastIndexOf(i)) / 2));
  const draw = () => {
    const w = box.clientWidth > 620;
    if (w === wide) return;
    wide = w;
    const lanes = w ? 6 : 12,
      R = 20,
      W = R * Math.sqrt(3),
      n = Math.ceil(total / lanes),
      cols = w ? n : lanes,
      rows = w ? lanes : n;
    const pts = [0, 1, 2, 3, 4, 5]
      .map((i) => {
        const a = (Math.PI / 3) * i + Math.PI / 6;
        return `${((R - 1.6) * Math.cos(a)).toFixed(1)},${((R - 1.6) * Math.sin(a)).toFixed(1)}`;
      })
      .join(" ");
    box.innerHTML = `<svg viewBox="0 0 ${((cols + 0.5) * W).toFixed(0)} ${(rows * R * 1.5 + R / 2).toFixed(0)}" role="img" aria-label="${total} honeycomb cells, one for each outreach hour">${owner
      .map((o, h) => {
        const c = w ? (h / lanes) | 0 : h % lanes,
          r = w ? h % lanes : (h / lanes) | 0;
        const marked = markers[o] === h;
        const hours = ev[o].hours;
        const label = marked
          ? `<text y="5" class="${Number.isInteger(hours) ? "" : "decimal"}">${hours}</text>`
          : "";
        return `<g data-e="${o}" transform="translate(${((c + 0.5 + (r % 2 ? 0.5 : 0)) * W).toFixed(1)} ${(R + r * R * 1.5).toFixed(1)})"><polygon points="${pts}" class="${marked ? "marker" : o % 2 ? "odd" : ""}" style="--d:${(h * 0.003).toFixed(2)}s"/>${label}</g>`;
      })
      .join("")}</svg>`;
    light(selected);
  };
  list.innerHTML = ev.map((e, i) =>
    `<li><button type="button" data-e="${i}" aria-pressed="false"><b>${e.hours}</b><span>${esc(e.name)}</span></button></li>`,
  ).join("");
  function light(i) {
    box.classList.toggle("pick", i !== null);
    $$("g", box).forEach((g) => g.classList.toggle("on", g.dataset.e === i));
    $$("button", list).forEach((b) => {
      b.classList.toggle("on", b.dataset.e === i);
      b.setAttribute("aria-pressed", b.dataset.e === selected);
    });
    readout.textContent = i === null
      ? `${total} hours across ${ev.length} events`
      : `${ev[i].name} · ${ev[i].hours} hours`;
  }
  draw();
  new ResizeObserver(draw).observe(box);
  for (const el of [box, list]) {
    el.addEventListener("pointerover", (e) => {
      if (e.pointerType !== "mouse") return;
      const cell = e.target.closest("[data-e]");
      if (cell) light(cell.dataset.e);
    });
    el.addEventListener("pointerleave", () => light(selected));
    el.addEventListener("click", (e) => {
      const cell = e.target.closest("[data-e]");
      if (!cell) return;
      selected = selected === cell.dataset.e ? null : cell.dataset.e;
      light(selected);
    });
  }
  list.addEventListener("focusin", (e) => light(e.target.dataset.e));
  list.addEventListener("focusout", () => light(selected));
}

// ---------- Contact: writes the message for you, then hands it to Gmail or the mail app ----------
if ($("#contact")) {
  const form = $("#contact"),
    go = $(".btn", form),
    who = $("#c-name"),
    text = $("#c-text"),
    to = $("#c-to");
  const picked = () => $("input[name=topic]:checked", form).value;
  const build = () => {
    const t = picked(),
      body = [text.value.trim() || MAIL[t].body, who.value.trim() && `\n${who.value.trim()}`]
        .filter(Boolean)
        .join("\n");
    go.href = mailLink(t, { subject: MAIL[t].subject, body });
    if (!touchy) {
      go.target = "_blank";
      go.rel = "noopener";
    }
    to.textContent =
      t === "join" && mailTo("join")[0] !== TEAM.email
        ? "This goes straight to our coaches."
        : `This goes to ${TEAM.email}.`;
  };
  const hint = {
    join: "Your grade, and what you’d like to try: building, coding or business.",
    visit: "What’s the event, when is it, and who will be there?",
    partner: "Tell us a little about you or your company.",
    hello: "What’s on your mind?",
  };
  const sync = () => {
    text.placeholder = hint[picked()];
    build();
  };
  go.textContent = touchy ? "Open in your mail app" : "Open in Gmail";
  const ask = new URLSearchParams(location.search).get("about");
  if (Object.hasOwn(hint, ask)) $(`input[value="${ask}"]`, form).checked = true;
  form.addEventListener("input", sync);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    go.click();
  });
  sync();
  const copy = $("#copy");
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(TEAM.email);
      copy.textContent = "Copied";
    } catch {
      copy.textContent = TEAM.email;
    }
    setTimeout(() => {
      copy.textContent = "Copy address";
    }, 1800);
  };
}

// ---------- Events: a bee flies the season as you scroll ----------
if ($("#flight")) {
  const box = $("#flight"),
    ol = $("ol", box),
    NS = "http://www.w3.org/2000/svg";
  box.insertAdjacentHTML(
    "beforeend",
    `<svg class="path" aria-hidden="true"><path class="track"/><path class="flown"/><path class="veil"/></svg><div class="flybee" aria-hidden="true">${BEE_SVG}</div>`,
  );
  const [track, flown, veil] = $$("path", $("svg.path", box)),
    bee = $(".flybee", box);
  let len = 0;
  const fly = () => {
    if (!len) return;
    const r = box.getBoundingClientRect(),
      p = isCalm() ? 1 : Math.min(1, Math.max(0, (innerHeight * 0.62 - r.top) / r.height)),
      at = len * p;
    const a = track.getPointAtLength(at),
      b = track.getPointAtLength(Math.min(len, at + 2));
    veil.style.strokeDasharray = `0 ${at} ${len}`;
    bee.style.transform = `translate(${a.x}px, ${a.y}px) scaleX(${b.x < a.x ? -1 : 1})`;
  };
  const lay = () => {
    const r = box.getBoundingClientRect();
    if (!r.width) return;
    const pts = $$(".when", ol).map((w) => {
      const q = w.getBoundingClientRect();
      return [q.left - r.left + q.width / 2, q.top - r.top + q.height / 2];
    });
    if (!pts.length) return;
    const sway = innerWidth < 640 ? 30 : 150;
    let d = `M${pts[0][0]} ${Math.max(0, pts[0][1] - 80)}L${pts[0]}`;
    for (let i = 1; i < pts.length; i++) {
      const [x, y] = pts[i - 1],
        [X, Y] = pts[i],
        s = i % 2 ? sway : innerWidth < 640 ? -8 : -sway,
        m = (Y - y) / 3;
      d += `C${x + s} ${y + m} ${X + s} ${Y - m} ${X} ${Y}`;
    }
    d += `L${pts.at(-1)[0]} ${r.height}`;
    [track, flown, veil].forEach((p) => p.setAttribute("d", d));
    len = track.getTotalLength();
    fly();
  };
  FTC.use((v) => {
    const known = new Set(SCHEDULE.map((s) => s.code)),
      today = new Date();
    const list = [
      ...SCHEDULE,
      ...v.events
        .filter((e) => !known.has(e.eventCode))
        .map((e) => ({
          date: e.event.start,
          name: e.event.name,
          place: e.event.location.venue,
          code: e.eventCode,
          kind: "Meet",
        })),
    ].sort((a, b) => a.date.localeCompare(b.date));
    ol.innerHTML = list
      .map((s) => {
        const st = v.events.find((e) => e.eventCode === s.code)?.stats,
          ms = v.matches.filter((m) => m.code === s.code);
        const h = OUTREACH.events.find((e) => e.name === s.name)?.hours,
          best = ms.length && Math.max(...ms.map((m) => m.us));
        const side = st
          ? [
              [
                `${st.wins}\u2060–\u2060${st.losses}${st.ties ? `\u2060–\u2060${st.ties}` : ""}`,
                "record",
              ],
              [FTC.ordinal(st.rank), "place"],
              [best || "–", "high score"],
            ]
          : h
            ? [[h, h === 1 ? "student hour" : "student hours"]]
            : [];
        return `<li class="stop${new Date(s.date + "T23:59") > today ? " next" : ""}"><time class="when" datetime="${s.date}">${FTC.date(s.date, { month: "short" })}<b>${FTC.date(s.date, { day: "numeric" })}</b></time><article><h3>${esc(s.name)}</h3><p>${tidy(s.place)}</p>${s.text ? `<p>${esc(s.text)}</p>` : ""}${s.photo ? `<div class="pic"><img src="images/photos/${s.photo[0]}.webp" width="${s.photo[1]}" height="${s.photo[2]}" alt="" loading="lazy"></div>` : ""}</article><div class="aside n${side.length}">${side.map(([b, t]) => `<div data-cell><b>${b}</b><span>${t}</span></div>`).join("")}${side.length === 1 ? eventCells(s.name) : ""}</div></li>`;
      })
      .join("");
    const iso = new Date(today - today.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
    const left = v.region.filter(
      (e) =>
        e.start >= iso &&
        (e.leagueCode === LEAGUE.code || (e.type === "Championship" && !/Division/.test(e.name))),
    );
    $("#dates").innerHTML =
      left
        .map(
          (e) =>
            `<li><time datetime="${e.start}">${FTC.date(e.start)}</time><div><b>${/Tournament/.test(e.type) ? `League tournament, ${tidy(e.name.replace(/ Conference.*/, " Conference"))}` : e.type === "Championship" ? tidy(e.name) : "League meet"}</b><span>${tidy(e.location.venue)}${e.location.venue.includes(e.location.city) ? "" : `, ${tidy(e.location.city)}`}</span></div></li>`,
        )
        .join("") || "<li>No more dates posted this season.</li>";
    lay();
  });
  addEventListener("scroll", () => requestAnimationFrame(fly), { passive: true });
  new ResizeObserver(lay).observe(box);
  document.addEventListener("calmchange", fly);
}

// Select a partner locally before following their external link.
if ($("#sponsor-list") && SPONSORS.length) {
  const list = $("#sponsor-list"),
    grid = $(".partner-grid"),
    controls = $(".partner-controls"),
    cards = $$("li", list);
  let selected = 0;
  function show(index) {
    selected = (index + cards.length) % cards.length;
    cards.forEach((card, i) => {
      card.hidden = i !== selected;
      grid.children[i].setAttribute("aria-pressed", i === selected);
    });
    $(".partner-index").textContent = [selected + 1, cards.length].map((n) => String(n).padStart(2, "0")).join(" / ");
  }
  SPONSORS.forEach((s, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("aria-label", s.name);
    button.setAttribute("aria-controls", list.id);
    button.innerHTML = s.logo
      ? `<img src="images/sponsors/${esc(s.logo)}" alt="" style="--lw:${s.w || 70}">`
      : `<span>${esc(s.name)}</span>`;
    button.onclick = () => show(i);
    grid.append(button);
  });
  for (const button of $$("button", controls)) {
    button.onclick = () => show(selected + Number(button.dataset.direction));
  }
  grid.onkeydown = (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    show(selected + step);
    grid.children[selected].focus();
  };
  grid.hidden = controls.hidden = false;
  $(".showcase").classList.add("interactive");
  show(0);
  list.setAttribute("aria-live", "polite");
  list.setAttribute("aria-atomic", "true");
}

// Combine the selected topic with all words in the search.
if ($("#find")) {
  const field = $("#find"),
    topics = $("#topics"),
    groups = $$(".lib"),
    entries = groups.map((group) =>
      $$("li", group).map((item) => ({
        item,
        words: [group.dataset.topic, $("h2", group).textContent, ...Array.from($("a", item).childNodes, n => n.textContent)]
          .join(" ").toLowerCase(),
      })),
    );
  let topic = 0;
  function filter() {
    const terms = field.value.toLowerCase().trim().split(/\s+/);
    let count = 0;
    entries.forEach((items, i) => {
      let visible = 0;
      for (const { item, words } of items) {
        item.hidden = (topic !== 0 && topic !== i + 1) || !terms.every((t) => words.includes(t));
        if (!item.hidden) visible++;
      }
      groups[i].hidden = !visible;
      count += visible;
    });
    $("#none").hidden = count !== 0;
    $("#result-count").textContent = count + (count === 1 ? " resource" : " resources");
    $$("button", topics).forEach((btn, i) => btn.setAttribute("aria-pressed", i === topic));
  }
  ["All", ...groups.map((group) => group.dataset.topic)].forEach((text, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = text;
    button.onclick = () => {
      topic = i;
      filter();
    };
    topics.append(button);
  });
  $("#none button").onclick = () => {
    topic = 0;
    field.value = "";
    filter();
    field.focus();
  };
  $(".resource-search").hidden = $(".resource-tools").hidden = false;
  field.oninput = filter;
  addEventListener("pageshow", filter);
  filter();
}
