// The match replay: simulate once (in a worker when possible), then play the
// recording back with commentary, a score bug and a guided pace.
import { END, scoreAt } from "./match-sim.js";
import { story, clock } from "./match-story.js";

// Resolves with the recording as soon as its first slice exists. The rest
// fills in behind it; data.ready is the last frame worked out so far.
function simulateMatch(progress) {
  const here = async (resolve) => {
    const { simulate } = await import("./match-sim.js");
    const match = simulate();
    resolve(match);
    const step = () => {
      const done = match.run(10);
      progress();
      if (!done) setTimeout(step, 0);
    };
    step();
  };
  return new Promise((resolve) => {
    let worker, data;
    try {
      worker = new Worker(new URL("./match-worker.js", import.meta.url), { type: "module" });
    } catch {
      return here(resolve);
    }
    worker.onmessage = ({ data: m }) => {
      if (m.type === "start") {
        const B = m.kinds.length,
          R = m.teams.length;
        data = {
          ...m,
          pos: new Float32Array(m.frames * B * 3),
          rot: new Float32Array(m.frames * B * 4),
          robots: new Float32Array(m.frames * R * 10),
          hives: new Float32Array(m.frames * 2),
          events: [],
          loads: [],
          ready: -1,
          done: false,
        };
        return;
      }
      const B = data.kinds.length,
        R = data.teams.length;
      data.pos.set(m.pos, m.from * B * 3);
      data.rot.set(m.rot, m.from * B * 4);
      data.robots.set(m.robots, m.from * R * 10);
      data.hives.set(m.hives, m.from * 2);
      data.events = m.events;
      data.loads = m.loads;
      data.ready = m.to - 1;
      if (m.score) {
        data.score = m.score;
        data.done = true;
        worker.terminate();
      }
      if (data.ready >= 0) resolve(data);
      progress();
    };
    worker.onerror = (e) => {
      e.preventDefault?.();
      worker.terminate();
      if (!data || data.ready < 0) here(resolve);
    };
  });
}

export function setupReplay(shell, urls, near, calm) {
  const box = shell.querySelector(".pitch"),
    run = shell.querySelector("#run");
  const slider = shell.querySelector(".timeline input"),
    pace = shell.querySelector("#speed");
  const badge = shell.querySelector(".team-tag"),
    callout = shell.querySelector(".tip-callout"),
    ticker = shell.querySelector(".ticker"),
    wait = shell.querySelector(".ph-wait");
  const fallback = document.querySelector("#field-fallback");
  const $ = (id) => shell.querySelector("#" + id);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let time = 0,
    playing = false,
    visible = false,
    started = false,
    last = 0,
    lastDraw = 0,
    pending = 0,
    dirty = true,
    moving = true,
    queuedMoment = null,
    field,
    match,
    plot;

  function text(el, value) {
    if (el && el.textContent !== String(value)) el.textContent = value;
  }
  // The game phases beside the replay: each shows when it happens, and the
  // one being played opens to explain itself.
  const phases = [...shell.querySelectorAll(".phases li")];
  const phaseList = shell.querySelector(".phases details");
  const wide = matchMedia("(min-width: 901px)");
  const fold = () => phaseList && (phaseList.open = wide.matches);
  wide.addEventListener("change", fold);
  fold();
  function labelPhases() {
    const at = plot.story.moments;
    // Time from the start of the match, so the list reads in order.
    for (const li of phases) {
      const t = Math.round(at[li.dataset.phase]);
      text(li.querySelector("time"), Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0"));
    }
    if (match.done) {
      const s = scoreAt(match.events, END),
        winner = s.blue >= s.red ? "Blue" : "Red";
      text(
        shell.querySelector("[data-final]"),
        ` ${winner} wins ${Math.max(s.blue, s.red)} to ${Math.min(s.blue, s.red)}.`,
      );
    }
  }
  function markPhase() {
    const at = plot.story.moments;
    let on = null;
    for (const li of phases) {
      const t = at[li.dataset.phase];
      if (t <= time + 0.05 && (!on || t >= at[on.dataset.phase])) on = li;
    }
    for (const li of phases) li.classList.toggle("is-on", li === on);
  }
  let feedKey = "";
  function overlay() {
    markPhase();
    const score = scoreAt(match.events, time);
    text($("red-score"), score.red);
    text($("blue-score"), score.blue);
    const c = clock(time);
    text($("phase-name"), c.label);
    text($("phase"), c.text);
    const beat = plot.story.beat(time);
    text($("moment"), beat.title);
    text($("comment"), beat.text);
    const tip = plot.story.tipNear(time);
    text(callout, tip ? `${tip.side === "blue" ? "Blue" : "Red"} hive tip  +20` : "");
    callout.dataset.side = tip?.side ?? "";
    const feed = plot.story.feed(time);
    const key = feed.map((f) => f.t).join();
    if (key !== feedKey) {
      feedKey = key;
      ticker.replaceChildren(
        ...feed.map((f, i) => {
          const li = document.createElement("li");
          li.dataset.side = f.side;
          if (i === 0 && time - f.t < 1.5) li.className = "fresh";
          const at = document.createElement("time");
          at.textContent = clock(f.t).text;
          li.append(at, " " + f.text);
          if (f.points) {
            const b = document.createElement("b");
            b.textContent = "+" + f.points;
            li.append(b);
          }
          return li;
        }),
      );
    }
    slider.value = time.toFixed(1);
    slider.setAttribute(
      "aria-valuetext",
      `${c.label} ${c.text} left. Red ${score.red}, blue ${score.blue}.`,
    );
    text(run, playing ? "Pause" : time >= END ? "Watch again" : started ? "Play" : "Play the match");
  }
  function frame(now) {
    pending = 0;
    if (!visible || document.hidden) return;
    if (window.RR_LIGHT && now - lastDraw < 1000 / 30 - 1) return schedule();
    lastDraw = now;
    const dt = Math.min(0.1, Math.max(0, now - last) / 1000);
    last = now;
    if (playing) {
      const speed = pace.value === "guided" ? plot.story.rate(time) : Number(pace.value);
      // Never run ahead of the simulation.
      time = Math.min(END, limit(), time + dt * speed);
      if (time >= END) playing = false;
    }
    if (field && (playing || dirty || moving)) {
      dirty = false;
      const out = field.draw(time, dt, { calm: calm() });
      moving = out.moving;
      const t = out.tag;
      badge.hidden = t.z > 1 || Math.abs(t.x) > 1.05 || Math.abs(t.y) > 1.05;
      badge.style.left = (1 + t.x) * 50 + "%";
      badge.style.top = (1 - t.y) * 50 + "%";
      const tip = plot.story.tipNear(time);
      if (tip) {
        const h = out.hives[tip.side];
        callout.style.left = clamp((1 + h.x) * 50, 14, 86) + "%";
        callout.style.top = clamp((1 - h.y) * 50, 26, 80) + "%";
      }
    }
    if (plot) overlay();
    if (playing || moving) schedule();
  }
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const limit = () => (match.done ? END : Math.max(0, match.ready / match.fps - 0.05));
  function schedule() {
    if (!pending && visible && !document.hidden && field) pending = requestAnimationFrame(frame);
  }
  function refresh() {
    dirty = true;
    last = performance.now();
    schedule();
  }
  // Event times depend on the simulation. Keep a phase selected while the
  // field loads and use its actual time once the complete match is ready.
  const status = shell.querySelector(".sim-status");
  function watchMoment(moment) {
    queuedMoment = moment;
    if (!field) return;
    if (moment !== "opening" && !match.done) {
      started = true;
      playing = false;
      const percent = Math.round((100 * match.ready) / match.frames);
      text(status, "Working out the rest of the match… " + percent + "%");
      status.hidden = false;
      return;
    }
    play(plot.story.moments[moment]);
  }
  function play(at = time) {
    if (!field) {
      queuedMoment = "opening";
      return;
    }
    queuedMoment = null;
    status.hidden = true;
    started = true;
    time = at >= END ? 0 : at;
    playing = true;
    field.snap();
    refresh();
  }
  function pause() {
    playing = false;
    refresh();
  }

  run.onclick = () => (playing ? pause() : play());
  shell.querySelector("#restart").onclick = () => play(0);
  for (const m of shell.querySelectorAll("[data-moment]"))
    m.onclick = () => {
      watchMoment(m.dataset.moment);
      box.scrollIntoView({ block: "nearest", behavior: reduced.matches ? "auto" : "smooth" });
    };
  for (const b of shell.querySelectorAll("[data-view]"))
    b.onclick = () => {
      for (const o of shell.querySelectorAll("[data-view]"))
        o.setAttribute("aria-pressed", String(o === b));
      field?.setView(b.dataset.view);
      refresh();
    };
  slider.disabled = true;
  slider.oninput = () => {
    queuedMoment = null;
    status.hidden = true;
    time = Math.min(+slider.value, limit());
    playing = false;
    refresh();
  };
  pace.onchange = refresh;
  box.addEventListener("pointermove", (e) => e.buttons && refresh());
  box.addEventListener("pointerdown", refresh);
  box.addEventListener("wheel", (e) => (e.shiftKey || e.ctrlKey) && refresh(), { passive: true });
  shell.addEventListener("keydown", (e) => {
    if (e.target.closest("select, input, button, summary")) return;
    if (e.key === " ") {
      e.preventDefault();
      playing ? pause() : play();
    }
  });
  document.addEventListener("visibilitychange", refresh);
  document.addEventListener("calmchange", () => {
    if (calm()) playing = false;
    refresh();
  });
  document.querySelector(".season-intro a[href='#play']")?.addEventListener("click", (event) => {
    if (shell.hidden) return;
    event.preventDefault();
    shell.scrollIntoView({ block: "start", behavior: reduced.matches ? "auto" : "smooth" });
    run.focus({ preventScroll: true });
    play(0);
  });

  shell.hidden = false;
  fallback.hidden = true;
  new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting;
      // Start on its own the first time most of the field is in view.
      if (visible && entry.intersectionRatio > 0.55 && field && !started && !calm() && !reduced.matches)
        play(0);
      refresh();
    },
    { threshold: [0, 0.55] },
  ).observe(box);

  function unavailable() {
    playing = false;
    cancelAnimationFrame(pending);
    shell.hidden = true;
    fallback.hidden = false;
  }
  near(box, async () => {
    try {
      const fieldModule = import("./field.js");
      let told = -1;
      match = await simulateMatch(() => {
        // Retell the story as more of the match is known.
        if (!plot || (match.ready - told < 60 && !match.done)) return;
        told = match.ready;
        plot = { events: match.events, story: story(match) };
        placeMarks(plot.story.marks);
        labelPhases();
        if (queuedMoment) watchMoment(queuedMoment);
        shell.style.setProperty("--ready", match.done ? 1 : match.ready / match.frames);
      });
      text(wait, "Setting up the field…");
      plot = { events: match.events, story: story(match) };
      placeMarks(plot.story.marks);
      labelPhases();
      const { createField } = await fieldModule;
      field = await createField(box, match, urls);
      field.setView(shell.querySelector('[data-view][aria-pressed="true"]').dataset.view);
      slider.disabled = false;
      box.querySelector("canvas").addEventListener("webglcontextlost", unavailable, { once: true });
      wait.remove();
      new ResizeObserver(refresh).observe(box);
      const rect = box.getBoundingClientRect();
      const inView = rect.top < innerHeight * 0.6 && rect.bottom > innerHeight * 0.4;
      if (queuedMoment) watchMoment(queuedMoment);
      else if (inView && !calm() && !reduced.matches) play(0);
      refresh();
    } catch (err) {
      console.warn("3D replay unavailable", err);
      unavailable();
    }
  });

  function placeMarks(marks) {
    const rail = shell.querySelector(".marks");
    rail.replaceChildren(
      ...marks.map((m) => {
        const i = document.createElement("i");
        i.className = m.kind;
        i.style.left = (m.t / END) * 100 + "%";
        return i;
      }),
    );
  }
}
