import { AUTO, TELEOP, END, pointsAt, commentary, tips } from "./match.js";

export function setupReplay(shell, url, near) {
  const box = shell.querySelector(".pitch"),
    run = shell.querySelector("#run");
  const slider = shell.querySelector("input"),
    speed = shell.querySelector("#speed");
  const badge = shell.querySelector(".team-tag"),
    notice = shell.querySelector(".tip-callout");
  const fallback = document.querySelector("#field-fallback");
  let time = 0,
    playing = false,
    visible = false,
    last = 0,
    pending,
    field;
  const moments = [...shell.querySelectorAll("[data-time]")];
  const labels = new Map();
  for (const el of shell.querySelectorAll("[id]")) labels.set(el.id, el);
  function text(el, value) {
    if (el.textContent !== String(value)) el.textContent = value;
  }
  function draw() {
    const count = pointsAt(time);
    text(labels.get("auto-count"), Math.min(count, 2));
    text(labels.get("tele-count"), Math.max(0, count - 2));
    text(labels.get("tip-score"), count * 20);
    text(notice, count && time - tips[count - 1] < 2 ? "Hive tip " + count + "  +20" : "");
    const [title, caption] = commentary(time);
    text(labels.get("moment"), title);
    text(labels.get("comment"), caption);
    const [name, end] =
      time < AUTO ? ["Auto", AUTO] : time < TELEOP ? ["Break", TELEOP] : ["Teleop", END];
    const left = Math.ceil(end - time);
    const remaining = name + " " + Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0");
    text(labels.get("phase"), time >= END ? "Final" : remaining);
    slider.value = time;
    slider.setAttribute("aria-valuetext", remaining + " remaining");
    text(run, playing ? "Pause" : time >= END ? "Replay" : "Play");
    if (!field) return;
    const tag = field.draw(time);
    badge.style.left = (1 + tag.x) * 50 + "%";
    badge.style.top = (1 - tag.y) * 50 + "%";
  }
  function tick(now) {
    time = Math.min(END, time + (Math.max(0, now - last) * Number(speed.value)) / 1000);
    last = now;
    if (time >= END) playing = false;
    draw();
    if (playing) pending = requestAnimationFrame(tick);
  }
  function refresh() {
    cancelAnimationFrame(pending);
    draw();
    last = performance.now();
    if (playing && visible && field && !document.hidden) pending = requestAnimationFrame(tick);
  }
  function play(at = time) {
    time = at >= END ? 0 : at;
    playing = true;
    refresh();
  }
  document.querySelector(".season-intro a[href='#play']").onclick = (event) => {
    if (shell.hidden) return;
    event.preventDefault();
    shell.scrollIntoView({ block: "start" });
    run.focus({ preventScroll: true });
    play();
  };
  run.onclick = () => {
    if (!playing) return play();
    playing = false;
    refresh();
  };
  shell.querySelector("#restart").onclick = () => play(0);
  for (const m of moments) m.onclick = () => play(+m.dataset.time);
  slider.oninput = () => {
    time = +slider.value;
    playing = false;
    refresh();
  };
  document.addEventListener("visibilitychange", refresh);
  document.addEventListener("calmchange", () => {
    playing = false;
    refresh();
  });
  shell.hidden = false;
  fallback.hidden = true;
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    refresh();
  }).observe(box);
  function unavailable() {
    playing = false;
    cancelAnimationFrame(pending);
    shell.hidden = true;
    fallback.hidden = false;
  }
  near(box, async () => {
    try {
      const { createField } = await import("./field.js");
      field = await createField(box, url);
      box.querySelector("canvas").addEventListener("webglcontextlost", unavailable, { once: true });
      badge.hidden = false;
      box.querySelector(".ph-wait").remove();
      new ResizeObserver(refresh).observe(box);
      refresh();
    } catch (err) {
      console.warn("3D replay unavailable", err);
      unavailable();
    }
  });
}
