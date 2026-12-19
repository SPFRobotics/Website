// Respect the browser's requested site mode on each page load, including
// Safari's desktop (Mac) and mobile (iPhone/iPad) user agents.
(() => {
  const phone =
    navigator.userAgentData?.mobile ?? /iPhone|iPod|iPad|Mobi/i.test(navigator.userAgent);
  // Older browsers can use the compact header menu if dialogs are unavailable.
  const useTabs = phone && !!window.HTMLDialogElement?.prototype.showModal;
  if (useTabs) document.documentElement.dataset.device = "phone";

  // Keep touch hardware inexpensive to render even in desktop view.
  window.RR_LIGHT = phone || matchMedia("(pointer: coarse)").matches;
  window.rrPixels = (cap = 2) => Math.min(cap, window.RR_LIGHT ? 1.5 : 2, devicePixelRatio || 1);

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
  };

  // Keep the Team group together, just as it is in the desktop menu.
  function phoneShell(page) {
    const team = MENU.find(
      ([, to]) => Array.isArray(to) && to.some(([, href]) => href === "team.html"),
    )?.[1];
    const tabs = [
      ["Home", "index.html", "home"],
      ["Season", "season.html", "season"],
      ["Team", team ?? "team.html", "team"],
      ["Record", "record.html", "record"],
    ];
    const extra = MENU.filter(([, to]) => !tabs.some(([, href]) => href === to)).flatMap((item) =>
      Array.isArray(item[1]) ? item[1] : [item],
    );
    extra.push(["Contact us", "contact.html"]);
    tabs.push(["More", extra, "more"]);

    const bar = document.createElement("nav");
    bar.className = "tabbar";
    bar.setAttribute("aria-label", "Main");
    for (const [name, to, key] of tabs) {
      const group = Array.isArray(to);
      const tab = document.createElement(group ? "button" : "a");
      tab.innerHTML = `${ICONS[key]}<span>${name}</span>`;
      bar.append(tab);
      if (group) {
        tab.type = "button";
        if (to.some(([, href]) => href === page)) tab.setAttribute("aria-current", "true");
        const triggers = [tab];
        if (key === "team") triggers.push(...document.querySelectorAll("[data-team-menu]"));
        addSheet(key, key === "team" ? "Meet the team" : "More pages", to, triggers);
      } else {
        tab.href = to;
        if (to === page) tab.setAttribute("aria-current", "page");
      }
    }
    document.body.append(bar);

    function addSheet(key, title, links, triggers) {
      const sheet = document.createElement("dialog");
      sheet.className = "msheet";
      sheet.id = key + "-sheet";
      sheet.setAttribute("aria-labelledby", sheet.id + "-title");
      sheet.innerHTML = `<div class="msheet-card">
        <div class="msheet-title">
          <h2 id="${sheet.id}-title">${title}</h2>
          <button type="button" class="msheet-close">Close</button>
        </div>
        <div class="msheet-links">${links
          .map(([name, href], i) => {
            const current = href === page ? ' aria-current="page"' : "";
            return `<a href="${esc(href)}"${current}${i === 0 ? " autofocus" : ""}>${esc(name)}</a>`;
          })
          .join("")}</div>
      </div>`;
      document.body.append(sheet);
      const expanded = (open) => {
        for (const trigger of triggers) trigger.setAttribute("aria-expanded", open);
      };
      for (const trigger of triggers) {
        trigger.setAttribute("aria-controls", sheet.id);
        trigger.setAttribute("aria-haspopup", "dialog");
        trigger.addEventListener("click", (e) => {
          if (trigger.href && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) return;
          e.preventDefault();
          // Safari doesn't always focus a tapped button. Give the native
          // dialog a return point, including when opened from the home page.
          trigger.focus({ preventScroll: true });
          sheet.showModal();
          expanded(true);
        });
      }
      expanded(false);
      sheet.onclick = (e) => {
        if (e.target === sheet || e.target.closest(".msheet-close, a")) sheet.close();
      };
      sheet.onclose = () => expanded(false);
    }
  }

  if (useTabs) {
    document.addEventListener("DOMContentLoaded", () => {
      phoneShell(location.pathname.split("/").pop() || "index.html");
    });
  }
})();
