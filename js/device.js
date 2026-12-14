// Computer or phone view. The home page asks once and the answer is remembered; a button in the
// footer switches it. The computer view is the site as it always was. The phone view adds
// css/phone.css rules (all under html[data-device="phone"]), a tab bar at the bottom, and
// lighter drawing: fewer pixels, no 3D shadows and the photo robot tour.
// Loaded in <head> before anything draws, so the page never flashes the other view.
(() => {
  const KEY = "rr-device";
  const read = () => {
    try {
      return localStorage.getItem(KEY);
    } catch {
      return null;
    }
  };
  const save = (mode) => {
    try {
      localStorage.setItem(KEY, mode);
    } catch {}
  };
  const mode = read();
  const phone = mode === "phone";
  window.RR_PHONE = phone;
  // Canvas size cap: phones draw at most 1.5 pixels per CSS pixel.
  window.rrPixels = (cap = 2) => Math.min(phone ? Math.min(cap, 1.5) : cap, devicePixelRatio || 1);
  if (phone) document.documentElement.dataset.device = "phone";

  const choose = (next) => {
    save(next);
    if ((next === "phone") !== phone) location.reload();
  };

  const icon = (d) =>
    `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICONS = {
    home: icon('<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h5v-6h4v6h5V9.5"/>'),
    season: icon(
      '<path d="M12 2.5 20.5 7.3v9.4L12 21.5l-8.5-4.8V7.3z"/><path d="m10 8.5 5 3.5-5 3.5z"/>',
    ),
    team: icon(
      '<circle cx="9" cy="8" r="3.2"/><path d="M2.8 20c.6-3.6 3-5.6 6.2-5.6s5.6 2 6.2 5.6"/><circle cx="17" cy="9" r="2.6"/><path d="M16.5 14.3c2.6.2 4.2 2 4.7 4.9"/>',
    ),
    record: icon(
      '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4v1.5A3.5 3.5 0 0 0 7.5 11M17 6h3v1.5a3.5 3.5 0 0 1-3.5 3.5"/><path d="M12 14v3.5M8 21h8M9.5 17.5h5"/>',
    ),
    more: icon(
      '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
    ),
    computer: icon(
      '<rect x="2.5" y="4" width="19" height="12.5" rx="1.8"/><path d="M8 20.5h8M12 16.5v4"/>',
    ),
    phone: icon('<rect x="6.5" y="2" width="11" height="20" rx="2.6"/><path d="M10.5 18.5h3"/>'),
  };

  // ---------- Phone: tab bar and the "More" sheet ----------
  function phoneShell(page) {
    const flat = MENU.flatMap((item) => (Array.isArray(item[1]) ? item[1] : [item]));
    const teamPages = ["team.html", "club.html", "alumni.html"];
    const tabs = [
      ["Home", "index.html", "home"],
      ["Season", "season.html", "season"],
      ["Team", "team.html", "team"],
      ["Record", "record.html", "record"],
    ];
    const inTabs = (url) => tabs.some(([, href]) => href === url) || url === "team.html";
    const extra = [...flat.filter(([, url]) => !inTabs(url)), ["Contact us", "contact.html"]];
    const isOn = (href) => href === page || (href === "team.html" && teamPages.includes(page));
    const moreOn = extra.some(([, url]) => url === page) && !teamPages.includes(page);

    const bar = document.createElement("nav");
    bar.className = "tabbar";
    bar.setAttribute("aria-label", "Main");
    bar.innerHTML =
      tabs
        .map(
          ([name, href, ic]) =>
            `<a href="${href}"${isOn(href) ? ' aria-current="page"' : ""}>${ICONS[ic]}<span>${name}</span></a>`,
        )
        .join("") +
      `<button type="button" aria-expanded="false" aria-controls="more-sheet"${moreOn ? ' class="on"' : ""}>${ICONS.more}<span>More</span></button>`;

    const sheet = document.createElement("div");
    sheet.className = "msheet";
    sheet.id = "more-sheet";
    sheet.hidden = true;
    sheet.innerHTML = `<div class="msheet-back" data-close></div>
      <div class="msheet-card" role="dialog" aria-modal="true" aria-label="More pages">
        <span class="msheet-grip" aria-hidden="true"></span>
        <div class="msheet-links">${extra
          .map(
            ([name, href]) =>
              `<a href="${href}"${href === page ? ' aria-current="page"' : ""}>${name}</a>`,
          )
          .join("")}</div>
        <button type="button" class="msheet-switch" data-switch>${ICONS.computer}Use the computer view</button>
        <button type="button" class="msheet-close" data-close>Close</button>
      </div>`;

    const more = bar.querySelector("button");
    const setOpen = (open) => {
      more.setAttribute("aria-expanded", open);
      if (open) {
        sheet.hidden = false;
        requestAnimationFrame(() => sheet.classList.add("open"));
        sheet.querySelector("a, button").focus({ preventScroll: true });
      } else {
        sheet.classList.remove("open");
        setTimeout(() => {
          if (!sheet.classList.contains("open")) sheet.hidden = true;
        }, 220);
      }
    };
    more.onclick = () => setOpen(more.getAttribute("aria-expanded") !== "true");
    sheet.addEventListener("click", (e) => {
      if (e.target.closest("[data-close]")) setOpen(false);
      if (e.target.closest("[data-switch]")) choose("computer");
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !sheet.hidden) {
        setOpen(false);
        more.focus();
      }
    });
    document.body.append(bar, sheet);
  }

  // ---------- Home page, first visit: which view? ----------
  function ask() {
    const dlg = document.createElement("dialog");
    dlg.className = "device-ask";
    dlg.setAttribute("aria-labelledby", "device-ask-title");
    const guess = matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 600;
    dlg.innerHTML = `<form method="dialog">
        <img src="images/mark.svg" width="54" height="54" alt="">
        <h2 id="device-ask-title">How are you visiting?</h2>
        <p>We’ll set the site up for your screen. You can switch any time at the bottom of the page.</p>
        <div class="device-pick">
          <button value="computer"${guess ? "" : " autofocus"}>${ICONS.computer}<b>Computer</b><small>The full site with the 3D robot and match</small></button>
          <button value="phone"${guess ? " autofocus" : ""}>${ICONS.phone}<b>Phone</b><small>Made for touch, lighter and quicker</small></button>
        </div>
      </form>`;
    dlg.addEventListener("close", () => {
      if (dlg.returnValue) choose(dlg.returnValue);
      dlg.remove();
    });
    document.body.append(dlg);
    dlg.showModal();
  }

  // ---------- Footer: switch views ----------
  function footerSwitch() {
    const spot = document.querySelector(".foot-do");
    if (!spot) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "view-btn";
    btn.innerHTML = phone
      ? `${ICONS.computer}Use the computer view`
      : `${ICONS.phone}Use the phone view`;
    btn.onclick = () => choose(phone ? "computer" : "phone");
    spot.append(btn);
  }

  document.addEventListener("DOMContentLoaded", () => {
    const page = location.pathname.split("/").pop() || "index.html";
    footerSwitch();
    if (phone) phoneShell(page);
    if (!mode && page === "index.html" && typeof HTMLDialogElement === "function") ask();
  });
})();
