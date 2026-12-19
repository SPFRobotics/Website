// Header and footer for every page, plus small helpers the other scripts share.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
// "Calm" turns off all motion: for people whose device asks for it, or who press the footer button.
const store = {
  get(k) {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, v);
    } catch {}
  },
};
const root = document.documentElement;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const syncCalm = () =>
  root.classList.toggle("calm", store.get("bees") ? store.get("bees") === "off" : reduced.matches);
const isCalm = () => root.classList.contains("calm");
syncCalm();
reduced.addEventListener?.("change", () => {
  const was = isCalm();
  syncCalm();
  if (was !== isCalm()) document.dispatchEvent(new Event("calmchange"));
});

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
  join: {
    subject: "Joining the robotics club",
    body: "Hi,\n\nI’d like to join the Raider Robotics club team.\n\nName:\nGrade:\nWhat I’d like to try (building, coding, business):\n",
  },
  visit: {
    subject: "Robotics outreach visit",
    body: "Hi Raider Robotics,\n\nWe’d love to have you at our school or event.\n\nEvent:\nDate and place:\nWho will be there:\n",
  },
  partner: { subject: "Working with Raider Robotics", body: "Hi Raider Robotics,\n\n" },
  alumni: {
    subject: "Raider Robotics alumni",
    body: "Hi Raider Robotics,\n\nName:\nYears on the team:\nMajor and university:\nFavorite FTC game:\nFunniest moment:\n\n(Attach a photo if you like!)\n",
  },
  hello: { subject: "Hello from your website", body: "Hi Raider Robotics,\n\n" },
};
const mailTo = (topic) => {
  const t =
    topic === "join" && typeof JOIN_EMAILS !== "undefined"
      ? JOIN_EMAILS.map((e) => e.trim()).filter(Boolean)
      : [];
  return t.length ? t : [TEAM.email];
};
const mailLink = (topic, { subject, body } = MAIL[topic]) => {
  const to = mailTo(topic).map(encodeURIComponent).join(","),
    s = encodeURIComponent(subject),
    b = encodeURIComponent(body);
  return touchy
    ? `mailto:${to}?subject=${s}&body=${b}`
    : `https://mail.google.com/mail/?view=cm&fs=1&to=${to}&su=${s}&body=${b}`;
};
const wireMail = (scope = document) =>
  $$("a[data-mail]", scope).forEach((a) => {
    a.href = mailLink(a.dataset.mail);
    if (!touchy) {
      a.target = "_blank";
      a.rel = "noopener";
    }
  });

// Use the HTML on disk. If someone edited content.js since the last
// snapshot, refresh only the affected sections.
{
  const page = location.pathname.split("/").pop() || "index.html";
  const templates = siteMarkup(page, { TEAM, MENU, ROSTER, SPONSORS });
  for (const [selector, render] of Object.entries(templates)) {
    const el = $(selector);
    if (!el) continue;
    const next = el.cloneNode(false);
    next.innerHTML = render();
    if (!el.isEqualNode(next)) el.replaceChildren(...next.childNodes);
  }
  $$(".brand img.mark, .foot-id img.mark").forEach((img) => (img.outerHTML = markSVG()));
  $(".trail b").innerHTML = BEE_SVG;
  $(".top").classList.add("ready");
}

// ---------- Menu ----------
const nav = $("#nav"),
  menuBtn = $(".menu-btn");
const compactNav = matchMedia("(max-width: 1140px)");
const setMenu = (open) => {
  nav.classList.toggle("open", open);
  menuBtn.setAttribute("aria-expanded", open);
};
menuBtn.onclick = () => setMenu(!nav.classList.contains("open"));
const drop = $(".drop", nav);
if (drop) {
  const button = $(".drop-btn", drop);
  const menu = $(".drop-menu", drop);
  menu.id = "team-menu";
  button.setAttribute("aria-controls", menu.id);
  let pinned = false;
  function expand(open, pin = false) {
    pinned = pin;
    drop.classList.toggle("open", open);
    button.setAttribute("aria-expanded", open);
  }
  drop.onpointerenter = (e) => {
    if (!compactNav.matches && e.pointerType === "mouse" && !pinned) expand(true);
  };
  drop.onpointerleave = () => {
    if (!pinned && !menu.contains(document.activeElement)) expand(false);
  };
  button.onclick = () => expand(!pinned, !pinned);
  button.onkeydown = (e) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    expand(true, true);
    $("a:" + (e.key === "ArrowDown" ? "first-child" : "last-child"), menu).focus();
  };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && drop.classList.contains("open")) {
      expand(false);
      button.focus();
    }
  });
  for (const event of ["focusin", "pointerdown"]) {
    document.addEventListener(event, (e) => {
      if (!drop.contains(e.target)) expand(false);
    });
  }
  compactNav.addEventListener("change", () => expand(false));
}
compactNav.addEventListener("change", () => setMenu(false));
for (const event of ["focusin", "pointerdown"]) {
  document.addEventListener(event, (e) => {
    if (!e.target.closest(".top")) setMenu(false);
  });
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && nav.classList.contains("open")) {
    setMenu(false);
    menuBtn.focus();
  }
});

// ---------- Honey trail: a bee flies along the header as you scroll ----------
(() => {
  const bar = $(".trail i"),
    bee = $(".trail b");
  let queued = false;
  const draw = () => {
    queued = false;
    const max = root.scrollHeight - innerHeight,
      p = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
    bar.style.transform = `scaleX(${p})`;
    bee.style.transform = `translateX(${p * (root.clientWidth - 30)}px)`;
    $(".top").classList.toggle("moved", scrollY > 8);
  };
  const ask = () => {
    if (!queued) {
      queued = true;
      requestAnimationFrame(draw);
    }
  };
  addEventListener("scroll", ask, { passive: true });
  addEventListener("resize", ask);
  addEventListener("load", ask);
})();

// Footer controls
document.addEventListener("DOMContentLoaded", () => {
  $(".calm-btn").hidden = false;
  wireMail();
  const btn = $(".calm-btn"),
    label = () => {
      btn.innerHTML = `${BEE_SVG}${isCalm() ? "Wake the bees" : "Calm the bees"}`;
      btn.setAttribute(
        "aria-label",
        isCalm() ? "Wake the bees: turn animations on" : "Calm the bees: turn animations off",
      );
    };
  btn.onclick = () => {
    store.set("bees", isCalm() ? "on" : "off");
    syncCalm();
    document.dispatchEvent(new Event("calmchange"));
  };
  document.addEventListener("calmchange", label);
  label();
});
