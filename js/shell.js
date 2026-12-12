// Header and footer for every page, plus small helpers the other scripts share.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
// Anything that comes from outside (team names, event names) goes through esc() before it becomes HTML.
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// "Calm" turns off all motion: for people whose device asks for it, or who press the footer button.
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
const root = document.documentElement;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const syncCalm = () => root.classList.toggle("calm", store.get("bees") ? store.get("bees") === "off" : reduced.matches);
const isCalm = () => root.classList.contains("calm");
syncCalm();
reduced.addEventListener?.("change", syncCalm);

const BEE_SVG = `<svg class="bee-svg" viewBox="0 0 40 32" aria-hidden="true">
  <g class="wing"><ellipse cx="17" cy="8" rx="5.5" ry="8" transform="rotate(-18 17 8)"/><ellipse cx="24" cy="8" rx="5" ry="7.5" transform="rotate(14 24 8)"/></g>
  <path d="M5 20 1 21" stroke="#12144f" stroke-width="2" stroke-linecap="round"/>
  <ellipse cx="18" cy="20" rx="13" ry="9" fill="#ffc629" stroke="#12144f" stroke-width="2"/>
  <path d="M12 12.5q-3 7.5 0 15M19 11.5q-3 8.5 0 17" stroke="#12144f" stroke-width="3.6" fill="none"/>
  <circle cx="30" cy="18" r="7" fill="#ffc629" stroke="#12144f" stroke-width="2"/>
  <path d="M31 11q1-5 5-6M34 13q2-4 5-4" stroke="#12144f" stroke-width="1.6" fill="none" stroke-linecap="round"/>
  <circle cx="32" cy="17.5" r="3.6" fill="#fff" stroke="#12144f" stroke-width="1.8"/><circle cx="33" cy="17.7" r="1.5" fill="#12144f"/></svg>`;

// ---------- Writing to us ----------
// <a data-mail="join">: on a computer it opens a ready-made Gmail message in a new tab, on a phone
// it opens the mail app. "join" goes to the address in js/join-emails.js, the rest to the team.
const touchy = matchMedia("(hover: none), (pointer: coarse)").matches;
const MAIL = {
  join: { subject: "Joining the robotics club", body: "Hi,\n\nI’d like to join the Raider Robotics club team.\n\nName:\nGrade:\nWhat I’d like to try (building, coding, business):\n" },
  visit: { subject: "Robotics outreach visit", body: "Hi Raider Robotics,\n\nWe’d love to have you at our school or event.\n\nEvent:\nDate and place:\nWho will be there:\n" },
  partner: { subject: "Working with Raider Robotics", body: "Hi Raider Robotics,\n\n" },
  alumni: { subject: "Raider Robotics alumni", body: "Hi Raider Robotics,\n\nName:\nYears on the team:\nMajor and university:\nFavorite FTC game:\nFunniest moment:\n\n(Attach a photo if you like!)\n" },
  hello: { subject: "Hello from your website", body: "Hi Raider Robotics,\n\n" },
};
const mailTo = topic => { const t = topic === "join" && typeof JOIN_EMAILS !== "undefined" ? JOIN_EMAILS.map(e => e.trim()).filter(Boolean) : []; return t.length ? t : [TEAM.email]; };
const mailLink = (topic, { subject, body } = MAIL[topic]) => {
  const to = mailTo(topic).map(encodeURIComponent).join(","), s = encodeURIComponent(subject), b = encodeURIComponent(body);
  return touchy ? `mailto:${to}?subject=${s}&body=${b}` : `https://mail.google.com/mail/?view=cm&fs=1&to=${to}&su=${s}&body=${b}`;
};
const wireMail = (scope = document) => $$("a[data-mail]", scope).forEach(a => { a.href = mailLink(a.dataset.mail); if (!touchy) { a.target = "_blank"; a.rel = "noopener"; } });

const here = location.pathname.split("/").pop() || "index.html";
const link = ([name, href]) => `<a href="${href}"${href === here ? ' aria-current="page"' : ""}>${name}</a>`;

document.body.insertAdjacentHTML("afterbegin", `
<a class="skip" href="#main">Skip to content</a>
<header class="top">
  <div class="bar">
    <a class="brand" href="index.html" aria-label="${TEAM.name}, home">${markSVG()}<span>${TEAM.name}</span><small>${TEAM.number}</small></a>
    <button class="menu-btn" aria-expanded="false" aria-controls="nav"><span class="menu-bars" aria-hidden="true"></span>Menu</button>
    <nav id="nav" aria-label="Main">
      ${MENU.map(([name, to]) => {
        if (!Array.isArray(to)) return link([name, to]);
        return `<div class="drop${to.some(p => p[1] === here) ? " on" : ""}">
          <button class="drop-btn" aria-expanded="false">${name}<svg viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4"/></svg></button>
          <div class="drop-menu">${to.map(link).join("")}</div></div>`;
      }).join("")}
      <a class="btn small" href="contact.html"${here === "contact.html" ? ' aria-current="page"' : ""}>Contact us</a>
    </nav>
  </div>
  <div class="trail" aria-hidden="true"><i></i><b>${BEE_SVG}</b></div>
</header>`);

// ---------- Menu ----------
const nav = $("#nav"), menuBtn = $(".menu-btn");
const closeDrops = except => $$(".drop.open").forEach(d => { if (d !== except) { d.classList.remove("open"); $("button", d).setAttribute("aria-expanded", "false"); } });
const setMenu = open => { nav.classList.toggle("open", open); menuBtn.setAttribute("aria-expanded", open); };
menuBtn.onclick = () => setMenu(!nav.classList.contains("open"));
$$(".drop-btn").forEach(btn => btn.onclick = e => {
  e.stopPropagation();
  const drop = btn.parentNode;
  closeDrops(drop);
  btn.setAttribute("aria-expanded", drop.classList.toggle("open"));
});
document.addEventListener("click", e => { closeDrops(); if (!e.target.closest(".top")) setMenu(false); });
document.addEventListener("keydown", e => {
  if (e.key !== "Escape") return;
  const open = $(".drop.open .drop-btn") || (nav.classList.contains("open") && menuBtn);
  closeDrops(); setMenu(false);
  if (open) open.focus();
});

// ---------- Honey trail: a bee flies along the header as you scroll ----------
(() => {
  const bar = $(".trail i"), bee = $(".trail b");
  let queued = false;
  const draw = () => {
    queued = false;
    const max = root.scrollHeight - innerHeight, p = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
    bar.style.transform = `scaleX(${p})`;
    bee.style.transform = `translateX(${p * (root.clientWidth - 30)}px)`;
    $(".top").classList.toggle("moved", scrollY > 8);
  };
  const ask = () => { if (!queued) { queued = true; requestAnimationFrame(draw); } };
  addEventListener("scroll", ask, { passive: true });
  addEventListener("resize", ask);
  addEventListener("load", ask);
})();

// ---------- Footer (added once the page below has been read) ----------
document.addEventListener("DOMContentLoaded", () => {
  document.body.insertAdjacentHTML("beforeend", `
  <footer>
    <div class="foot">
      <div class="foot-id">${markSVG()}<p><b>${TEAM.name}</b>FTC Team ${TEAM.number}<br>${TEAM.school}<br>${TEAM.town}</p></div>
      <nav aria-label="Footer">${MENU.flatMap(([n, to]) => Array.isArray(to) ? to : [[n, to]]).concat([["Contact us", "contact.html"]]).map(link).join("")}</nav>
      <div class="foot-do">
        <a href="mailto:${TEAM.email}">${TEAM.email}</a>
        ${TEAM.instagram ? `<a href="${TEAM.instagram}" target="_blank" rel="noopener">Instagram</a>` : ""}
        <a href="https://ftcscout.org/teams/${TEAM.number}" target="_blank" rel="noopener">Our stats on FTC Scout</a>
        <button class="calm-btn" type="button"></button>
      </div>
    </div>
  </footer>`);
  wireMail();
  const btn = $(".calm-btn"), label = () => { btn.innerHTML = `${BEE_SVG}${isCalm() ? "Wake the bees" : "Calm the bees"}`; btn.setAttribute("aria-label", isCalm() ? "Turn animations on" : "Turn animations off"); };
  btn.onclick = () => { store.set("bees", isCalm() ? "on" : "off"); syncCalm(); label(); document.dispatchEvent(new Event("calmchange")); };
  label();
});
